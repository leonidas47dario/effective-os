// The Effective OS API. A thin, typed REST layer over a StorageAdapter.
// The web app uses it today; the phase 2 MCP server will wrap the same calls.
import { Hono } from 'hono';
import { COLLECTIONS, type CollectionName } from '../src/core/types';
import { Notion, NotionError } from './notion/client';
import { NotionStore } from './notion/store';
import { clearSession, mode, readSession, writeSession, type Session } from './session';

export const app = new Hono().basePath('/api');

app.onError((err, c) => {
  const status = err instanceof NotionError ? (err.status === 401 ? 401 : err.status === 404 ? 404 : 502) : 500;
  console.error(err);
  return c.json({ error: err.message, code: (err as NotionError).code ?? 'error' }, status);
});

const appUrl = () => process.env.APP_URL ?? 'http://localhost:5173';
const redirectUri = () => `${appUrl()}/api/auth/notion/callback`;

app.get('/session', async (c) => {
  const s = await readSession(c);
  return c.json({
    mode: mode(),
    connected: !!s?.token,
    ready: !!s?.ds || !!s?.rootPageId,
    workspace: s?.workspace ?? null,
  });
});

// ---- Notion OAuth (multi-user mode) -------------------------------------

app.get('/auth/notion/start', (c) => {
  const id = process.env.NOTION_CLIENT_ID;
  if (!id) return c.json({ error: 'OAuth is not configured' }, 400);
  const url = new URL('https://api.notion.com/v1/oauth/authorize');
  url.searchParams.set('client_id', id);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('owner', 'user');
  url.searchParams.set('redirect_uri', redirectUri());
  return c.redirect(url.toString());
});

app.get('/auth/notion/callback', async (c) => {
  const code = c.req.query('code');
  if (!code) return c.redirect(`${appUrl()}/#connect-failed`);
  const basic = btoa(`${process.env.NOTION_CLIENT_ID}:${process.env.NOTION_CLIENT_SECRET}`);
  const res = await fetch('https://api.notion.com/v1/oauth/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ grant_type: 'authorization_code', code, redirect_uri: redirectUri() }),
  });
  const json: any = await res.json();
  if (!res.ok) return c.redirect(`${appUrl()}/#connect-failed`);
  // If the user shared exactly one page (or a duplicated template), use it as home.
  const session: Session = { token: json.access_token, workspace: json.workspace_name, rootPageId: json.duplicated_template_id ?? undefined };
  await writeSession(c, session);
  return c.redirect(`${appUrl()}/#connected`);
});

app.post('/auth/logout', (c) => {
  clearSession(c);
  return c.json({ ok: true });
});

// ---- Setup: choose the home page, create or repair databases ------------

async function requireSession(c: any): Promise<Session> {
  const s = await readSession(c);
  if (!s?.token) throw Object.assign(new NotionError(401, 'unauthorized', 'Connect Notion first'));
  return s;
}

app.get('/notion/pages', async (c) => {
  const s = await requireSession(c);
  return c.json(await new Notion(s.token).searchPages(c.req.query('q') ?? ''));
});

app.post('/setup', async (c) => {
  const s = await requireSession(c);
  const { rootPageId } = await c.req.json<{ rootPageId: string }>();
  const ds = await NotionStore.connect(new Notion(s.token), rootPageId);
  await writeSession(c, { ...s, rootPageId, ds });
  return c.json({ ok: true });
});

async function store(c: any): Promise<NotionStore> {
  const s = await requireSession(c);
  // Reconnect when the session predates a collection (e.g. Habits was added).
  if (!s.ds || COLLECTIONS.some((c) => !s.ds![c])) {
    if (!s.rootPageId) throw new NotionError(409, 'setup_required', 'Choose a Notion page for the app first');
    s.ds = await NotionStore.connect(new Notion(s.token), s.rootPageId);
    await writeSession(c, s);
  }
  return new NotionStore(new Notion(s.token), s.ds);
}

// ---- Sync ---------------------------------------------------------------

app.get('/sync', async (c) => {
  const since = c.req.query('since') || undefined;
  const serverTime = new Date().toISOString();
  const snapshot = await (await store(c)).pull(since);
  return c.json({ snapshot, serverTime, full: !since });
});

// ---- CRUD ---------------------------------------------------------------

const valid = (name: string): name is CollectionName => (COLLECTIONS as string[]).includes(name);

app.post('/:collection', async (c) => {
  const name = c.req.param('collection');
  if (!valid(name)) return c.json({ error: 'Unknown collection' }, 404);
  return c.json(await (await store(c)).create(name, await c.req.json()));
});

app.patch('/:collection/:id', async (c) => {
  const name = c.req.param('collection');
  if (!valid(name)) return c.json({ error: 'Unknown collection' }, 404);
  return c.json(await (await store(c)).update(name, c.req.param('id'), await c.req.json()));
});

app.delete('/:collection/:id', async (c) => {
  const name = c.req.param('collection');
  if (!valid(name)) return c.json({ error: 'Unknown collection' }, 404);
  await (await store(c)).remove(name, c.req.param('id'));
  return c.json({ ok: true });
});
