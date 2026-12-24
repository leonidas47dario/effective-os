import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import { app } from '../server/app';
import type { Env } from '../server/env';

// The real D1 engine, running locally and in memory.
let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env & Record<string, unknown>>>>;
let env: Env;
const ORIGIN = 'https://os.test';

beforeAll(async () => {
  proxy = await getPlatformProxy({ environment: 'uat', persist: false });
  env = { DB: proxy.env.DB, TIER: 'uat', GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'secret', TOKEN_KEY: 'key' };
  const sql = readFileSync('migrations/0001_accounts.sql', 'utf8').replace(/--.*$/gm, '');
  for (const stmt of sql.split(';')) if (stmt.trim()) await env.DB.prepare(stmt).run();
}, 60_000);
afterAll(() => proxy?.dispose());
afterEach(() => vi.unstubAllGlobals());

/** A browser: keeps cookies between requests. */
function browser() {
  const jar = new Map<string, string>();
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.request(
      ORIGIN + path,
      {
        method,
        headers: { Origin: ORIGIN, Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), 'X-Store': 'account', ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
        body: body ? JSON.stringify(body) : undefined,
      },
      env,
    );
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      if (/max-age=0/i.test(c)) jar.delete(pair.slice(0, i));
      else jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    return res;
  };
}

function stubGoogle(claims: Record<string, unknown>) {
  const id = ['h', Buffer.from(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'client', exp: Date.now() / 1000 + 60, email_verified: true, ...claims })).toString('base64url'), 's'].join('.');
  vi.stubGlobal('fetch', async (url: string) => {
    expect(url).toBe('https://oauth2.googleapis.com/token');
    return new Response(JSON.stringify({ id_token: id }));
  });
}

async function signIn(b: ReturnType<typeof browser>, sub: string, extra = {}) {
  const start = await b('GET', '/api/auth/google/start');
  const to = new URL(start.headers.get('location')!);
  expect(to.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/api/auth/google/callback`);
  stubGoogle({ sub, email: `${sub}@example.com`, name: sub, ...extra });
  return b('GET', `/api/auth/google/callback?code=x&state=${to.searchParams.get('state')}`);
}

const session = async (b: ReturnType<typeof browser>) => (await b('GET', '/api/session')).json() as Promise<any>;
const sync = async (b: ReturnType<typeof browser>, q = '') => (await b('GET', `/api/sync${q}`)).json() as Promise<any>;

describe('sign in with Google', () => {
  it('opens the same profile on every device, and keeps people apart', async () => {
    const [laptop, phone, other] = [browser(), browser(), browser()];
    expect((await signIn(laptop, 'ana')).headers.get('location')).toBe('/');
    await signIn(phone, 'ana');
    await signIn(other, 'ben');
    expect((await session(phone)).user).toEqual((await session(laptop)).user);

    const item: any = await (await laptop('POST', '/api/items', { title: 'Buy milk', due: null })).json();
    expect((await sync(phone)).snapshot.items).toMatchObject([{ id: item.id, title: 'Buy milk', due: null }]);
    expect((await sync(other)).snapshot.items).toEqual([]);
    expect((await other('PATCH', `/api/items/${item.id}`, { title: 'x' })).status).toBe(404);
    await other('DELETE', `/api/items/${item.id}`);
    expect((await sync(laptop)).snapshot.items).toHaveLength(1);
  });

  it('refuses a forged state, a token for another app and an unverified email', async () => {
    const b = browser();
    await b('GET', '/api/auth/google/start');
    expect((await b('GET', '/api/auth/google/callback?code=x&state=forged')).headers.get('location')).toBe('/?signin=failed');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await signIn(b, 'eve', { aud: 'someone-else' })).headers.get('location')).toBe('/?signin=failed');
    expect((await signIn(b, 'eve', { email_verified: false })).headers.get('location')).toBe('/?signin=failed');
    expect((await session(b)).user).toBeNull();
  });

  it('ends the session on the server when signing out', async () => {
    const b = browser();
    await signIn(b, 'cat');
    const before = await env.DB.prepare("SELECT count(*) n FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.google_sub = 'cat'").first('n');
    expect(before).toBe(1);
    await b('POST', '/api/auth/logout');
    expect((await b('GET', '/api/sync')).status).toBe(401);
    expect(await env.DB.prepare("SELECT count(*) n FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.google_sub = 'cat'").first('n')).toBe(0);
  });
});

describe('account store', () => {
  it('merges edits to different fields, and never duplicates a retried create', async () => {
    const b = browser();
    await signIn(b, 'dee');
    const h = { 'X-Client-Id': 'tmp_abcdefgh123' };
    const a: any = await (await b('POST', '/api/items', { title: 'One', minutes: 5 }, h)).json();
    const again: any = await (await b('POST', '/api/items', { title: 'One', minutes: 5 }, h)).json();
    expect(again.id).toBe(a.id);
    await b('PATCH', `/api/items/${a.id}`, { title: 'Two' });
    await b('PATCH', `/api/items/${a.id}`, { minutes: null, today: '2026-12-24' });
    await b('POST', '/api/habits', { title: 'Read', log: ['2026-12-23'] });
    const { snapshot, serverTime } = await sync(b);
    expect(snapshot.items).toMatchObject([{ title: 'Two', minutes: null, today: '2026-12-24' }]);
    expect(snapshot.habits[0].log).toEqual(['2026-12-23']);
    await new Promise((r) => setTimeout(r, 5));
    const later = await sync(b, `?store=account&since=${new Date(Date.parse(serverTime) + 3).toISOString()}`);
    expect(later).toMatchObject({ full: false, snapshot: { items: [] } });
  });

  it('refuses writes from a device that still thinks the data lives elsewhere', async () => {
    const b = browser();
    await signIn(b, 'fay');
    const res = await b('POST', '/api/items', { title: 'x' }, { 'X-Store': 'notion' });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'store_changed' });
  });

  it('stores the Notion secret encrypted', async () => {
    const b = browser();
    await signIn(b, 'gus');
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ bot: { workspace_name: 'Home' } })));
    expect((await b('POST', '/api/notion/connect', { token: 'ntn_plain' })).status).toBe(200);
    expect(await env.DB.prepare("SELECT notion_token FROM users WHERE google_sub = 'gus'").first('notion_token')).not.toContain('ntn_plain');
    expect((await session(b)).notion).toEqual({ workspace: 'Home' });
  });
});
