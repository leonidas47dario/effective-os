// The Effective OS API. A thin, typed REST layer over a StorageAdapter.
// The web app uses it today; the phase 2 MCP server will wrap the same calls.
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { csrf } from 'hono/csrf';
import { COLLECTIONS, type CollectionName } from '../src/core/types';
import { currentUser, rememberFlow, signIn, signOut, takeFlow, type Ctx, type User } from './accounts';
import { randomToken, seal, unseal } from './crypto';
import { AccountStore, NotFound } from './d1/store';
import type { Env } from './env';
import { authorizeUrl, exchangeCode } from './google';
import { Notion, NotionError } from './notion/client';
import { NotionStore, type SourceIds } from './notion/store';
import type { StorageAdapter } from './storage';

class ApiError extends Error {
  constructor(
    public status: 400 | 401 | 409,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export const app = new Hono<{ Bindings: Env }>().basePath('/api');

app.use(csrf());
app.use(bodyLimit({ maxSize: 256 * 1024 }));

app.onError((err, c) => {
  if (err instanceof ApiError) return c.json({ error: err.message, code: err.code }, err.status);
  if (err instanceof NotFound) return c.json({ error: err.message, code: 'not_found' }, 404);
  if (err instanceof NotionError) {
    // 401 from this API means "signed out of the app", so Notion's is renamed.
    if (err.status === 401) return c.json({ error: 'Notion refused the connection. Reconnect it in Settings.', code: 'notion_unauthorized' }, 502);
    return c.json({ error: err.message, code: err.code }, err.status === 404 ? 404 : 502);
  }
  if ('getResponse' in err) return (err as any).getResponse();
  console.error(err);
  return c.json({ error: 'Something went wrong on the server', code: 'error' }, 500);
});

const origin = (c: Ctx) => new URL(c.req.url).origin;
const googleReady = (c: Ctx) => !!c.env.GOOGLE_CLIENT_ID && !!c.env.GOOGLE_CLIENT_SECRET;

async function requireUser(c: Ctx): Promise<User> {
  const user = await currentUser(c);
  if (!user) throw new ApiError(401, 'signed_out', 'Sign in to sync your changes');
  return user;
}

app.get('/session', async (c) => {
  const u = await currentUser(c);
  return c.json({
    tier: c.env.TIER,
    google: googleReady(c),
    notionOAuth: !!c.env.NOTION_CLIENT_ID,
    user: u && { id: u.id, email: u.email, name: u.name, picture: u.picture },
    store: u?.store ?? null,
    notion: u?.notion_token ? { workspace: u.notion_workspace } : null,
  });
});

// ---- Sign in with Google -------------------------------------------------

app.get('/auth/google/start', async (c) => {
  if (!googleReady(c)) return c.redirect('/?signin=unavailable');
  const state = randomToken();
  const verifier = randomToken();
  rememberFlow(c, 'state', state);
  rememberFlow(c, 'verifier', verifier);
  return c.redirect(await authorizeUrl({ clientId: c.env.GOOGLE_CLIENT_ID!, redirectUri: `${origin(c)}/api/auth/google/callback`, state, verifier }));
});

app.get('/auth/google/callback', async (c) => {
  const state = takeFlow(c, 'state');
  const verifier = takeFlow(c, 'verifier');
  const code = c.req.query('code');
  if (c.req.query('error') === 'access_denied') return c.redirect('/?signin=cancelled');
  if (!code || !state || !verifier || state !== c.req.query('state')) return c.redirect('/?signin=failed');
  try {
    const profile = await exchangeCode({
      clientId: c.env.GOOGLE_CLIENT_ID!,
      clientSecret: c.env.GOOGLE_CLIENT_SECRET!,
      redirectUri: `${origin(c)}/api/auth/google/callback`,
      code,
      verifier,
    });
    await signIn(c, profile);
  } catch (err) {
    console.error('google sign-in failed', err);
    return c.redirect('/?signin=failed');
  }
  return c.redirect('/');
});

app.post('/auth/logout', async (c) => {
  await signOut(c);
  return c.json({ ok: true });
});

// ---- Connect Notion as the account's store -------------------------------

async function saveNotionToken(c: Ctx, user: User, token: string, workspace: string | null, root: string | null = null) {
  await c.env.DB.prepare('UPDATE users SET notion_token = ?, notion_workspace = ?, notion_root = ?, notion_sources = NULL WHERE id = ?')
    .bind(await seal(token, c.env.TOKEN_KEY), workspace, root, user.id)
    .run();
}

async function notionFor(c: Ctx, user: User): Promise<Notion> {
  if (!user.notion_token) throw new ApiError(409, 'notion_missing', 'Connect Notion first');
  return new Notion(await unseal(user.notion_token, c.env.TOKEN_KEY));
}

app.post('/notion/connect', async (c) => {
  const user = await requireUser(c);
  if (user.store === 'notion') throw new ApiError(409, 'already_connected', 'Disconnect Notion before connecting again');
  const { token } = await c.req.json<{ token?: string }>();
  if (!token?.trim()) throw new ApiError(400, 'no_token', 'Paste your Notion integration secret');
  const me = await new Notion(token.trim()).request('GET', '/users/me').catch((err) => {
    if (err instanceof NotionError && err.status === 401) throw new ApiError(400, 'bad_token', 'Notion did not accept that secret');
    throw err;
  });
  await saveNotionToken(c, user, token.trim(), me.bot?.workspace_name ?? null);
  return c.json({ ok: true });
});

app.get('/auth/notion/start', async (c) => {
  await requireUser(c);
  if (!c.env.NOTION_CLIENT_ID) throw new ApiError(400, 'not_configured', 'Notion sign-in is not set up here');
  const state = randomToken();
  rememberFlow(c, 'notion', state);
  const url = new URL('https://api.notion.com/v1/oauth/authorize');
  url.search = new URLSearchParams({
    client_id: c.env.NOTION_CLIENT_ID,
    response_type: 'code',
    owner: 'user',
    state,
    redirect_uri: `${origin(c)}/api/auth/notion/callback`,
  }).toString();
  return c.redirect(url.toString());
});

app.get('/auth/notion/callback', async (c) => {
  const user = await requireUser(c);
  const state = takeFlow(c, 'notion');
  const code = c.req.query('code');
  if (!code || !state || state !== c.req.query('state') || user.store === 'notion') return c.redirect('/?notion=failed#preferences');
  const res = await fetch('https://api.notion.com/v1/oauth/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(`${c.env.NOTION_CLIENT_ID}:${c.env.NOTION_CLIENT_SECRET}`)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'authorization_code', code, redirect_uri: `${origin(c)}/api/auth/notion/callback` }),
  });
  if (!res.ok) return c.redirect('/?notion=failed#preferences');
  const json = await res.json<any>();
  await saveNotionToken(c, user, json.access_token, json.workspace_name ?? null, json.duplicated_template_id ?? null);
  return c.redirect('/#preferences');
});

app.get('/notion/pages', async (c) => {
  const user = await requireUser(c);
  return c.json(await (await notionFor(c, user)).searchPages(c.req.query('q') ?? ''));
});

app.post('/notion/setup', async (c) => {
  const user = await requireUser(c);
  const { rootPageId } = await c.req.json<{ rootPageId: string }>();
  const ds = await NotionStore.connect(await notionFor(c, user), rootPageId);
  await c.env.DB.prepare("UPDATE users SET store = 'notion', notion_root = ?, notion_sources = ? WHERE id = ?")
    .bind(rootPageId, JSON.stringify(ds), user.id)
    .run();
  return c.json({ ok: true });
});

/** Back to the account store. The client re-uploads what it holds; Notion keeps its copy. */
app.post('/notion/disconnect', async (c) => {
  const user = await requireUser(c);
  if (user.store === 'notion') await new AccountStore(c.env.DB, user.id).clear();
  await c.env.DB.prepare(
    "UPDATE users SET store = 'account', notion_token = NULL, notion_workspace = NULL, notion_root = NULL, notion_sources = NULL WHERE id = ?",
  )
    .bind(user.id)
    .run();
  return c.json({ ok: true });
});

// ---- Sync ---------------------------------------------------------------

async function storeFor(c: Ctx, user: User): Promise<StorageAdapter> {
  if (user.store === 'account') return new AccountStore(c.env.DB, user.id);
  const notion = await notionFor(c, user);
  let ds: SourceIds | null = user.notion_sources ? JSON.parse(user.notion_sources) : null;
  // Reconnect when the account predates a collection (e.g. Habits was added).
  if (!ds || COLLECTIONS.some((name) => !ds![name])) {
    if (!user.notion_root) throw new ApiError(409, 'setup_required', 'Choose a Notion page for the app first');
    ds = await NotionStore.connect(notion, user.notion_root);
    await c.env.DB.prepare('UPDATE users SET notion_sources = ? WHERE id = ?').bind(JSON.stringify(ds), user.id).run();
  }
  return new NotionStore(notion, ds);
}

app.get('/sync', async (c) => {
  const user = await requireUser(c);
  const since = c.req.query('since') || undefined;
  const serverTime = new Date().toISOString();
  // A device that last synced with the other store needs everything afresh.
  const fresh = !since || c.req.query('store') !== user.store;
  const snapshot = await (await storeFor(c, user)).pull(fresh ? undefined : since);
  return c.json({ snapshot, serverTime, store: user.store, full: fresh });
});

app.delete('/account/data', async (c) => {
  const user = await requireUser(c);
  if (user.store !== 'account') throw new ApiError(409, 'store_changed', 'Your tasks live in Notion. Delete them there.');
  await new AccountStore(c.env.DB, user.id).clear();
  return c.json({ ok: true });
});

// ---- CRUD ---------------------------------------------------------------

const valid = (name: string): name is CollectionName => (COLLECTIONS as string[]).includes(name);

/** The store a write is meant for. Ids differ per store, so a stale device must resync first. */
async function writeStore(c: Ctx): Promise<StorageAdapter> {
  const user = await requireUser(c);
  if (c.req.header('X-Store') !== user.store) throw new ApiError(409, 'store_changed', 'Your data moved. Syncing again.');
  return storeFor(c, user);
}

app.post('/:collection', async (c) => {
  const name = c.req.param('collection');
  if (!valid(name)) return c.json({ error: 'Unknown collection' }, 404);
  return c.json(await (await writeStore(c)).create(name, await c.req.json(), c.req.header('X-Client-Id')));
});

app.patch('/:collection/:id', async (c) => {
  const name = c.req.param('collection');
  if (!valid(name)) return c.json({ error: 'Unknown collection' }, 404);
  return c.json(await (await writeStore(c)).update(name, c.req.param('id'), await c.req.json()));
});

app.delete('/:collection/:id', async (c) => {
  const name = c.req.param('collection');
  if (!valid(name)) return c.json({ error: 'Unknown collection' }, 404);
  await (await writeStore(c)).remove(name, c.req.param('id'));
  return c.json({ ok: true });
});
