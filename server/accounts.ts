// Accounts and sessions. A person is identified by their Google account id,
// so the same sign-in on any device opens the same profile.
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Env } from './env';
import { randomToken, sha256 } from './crypto';

export interface User {
  id: string;
  email: string;
  name: string;
  picture: string | null;
  store: 'account' | 'notion';
  notion_token: string | null;
  notion_workspace: string | null;
  notion_root: string | null;
  notion_sources: string | null;
}

export type Ctx = Context<{ Bindings: Env }>;

const COOKIE = 'eos_session';
const DAYS = 180;
const cookieOpts = { path: '/', secure: true, httpOnly: true, sameSite: 'Lax', prefix: 'host' } as const;

export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
}

/** Find or create the account for a Google profile, and sign this device in. */
export async function signIn(c: Ctx, p: GoogleProfile) {
  const now = new Date();
  const user = await c.env.DB.prepare(
    `INSERT INTO users (id, google_sub, email, name, picture, created_at, last_seen_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
     ON CONFLICT (google_sub) DO UPDATE SET email = ?3, name = ?4, picture = ?5, last_seen_at = ?6
     RETURNING id`,
  )
    .bind(crypto.randomUUID(), p.sub, p.email, p.name, p.picture, now.toISOString())
    .first<{ id: string }>();
  const token = randomToken();
  const expires = new Date(now.getTime() + DAYS * 86_400_000);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now.toISOString()),
    c.env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), user!.id, expires.toISOString()),
  ]);
  setCookie(c, COOKIE, token, { ...cookieOpts, maxAge: DAYS * 86_400 });
}

export async function currentUser(c: Ctx): Promise<User | null> {
  const token = getCookie(c, COOKIE, 'host');
  if (!token) return null;
  return c.env.DB.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?')
    .bind(await sha256(token), new Date().toISOString())
    .first<User>();
}

export async function signOut(c: Ctx) {
  const token = getCookie(c, COOKIE, 'host');
  if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  deleteCookie(c, COOKIE, cookieOpts);
}

// ---- OAuth round trip: state (CSRF) and PKCE, kept in short-lived cookies --

export function rememberFlow(c: Ctx, name: string, value: string) {
  setCookie(c, `eos_${name}`, value, { ...cookieOpts, maxAge: 600 });
}

export function takeFlow(c: Ctx, name: string): string | undefined {
  const value = getCookie(c, `eos_${name}`, 'host');
  deleteCookie(c, `eos_${name}`, cookieOpts);
  return value;
}
