// Per-user Notion connection, kept in an encrypted, httpOnly cookie. The API
// stays stateless, so it runs on any serverless host and scales out freely.
import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { SourceIds } from './notion/store';

export interface Session {
  token: string;
  workspace?: string;
  rootPageId?: string;
  ds?: SourceIds;
}

const COOKIE = 'eos_session';
const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

let keyPromise: Promise<CryptoKey> | null = null;
function key(): Promise<CryptoKey> {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('SESSION_SECRET is not set');
  keyPromise ??= crypto.subtle
    .digest('SHA-256', enc.encode(secret))
    .then((raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']));
  return keyPromise;
}

export async function seal(data: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), enc.encode(JSON.stringify(data))));
  return b64(iv) + '.' + b64(ct);
}

export async function unseal<T>(s: string): Promise<T | null> {
  try {
    const [iv, ct] = s.split('.');
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await key(), unb64(ct));
    return JSON.parse(dec.decode(pt)) as T;
  } catch {
    return null;
  }
}

/** Personal mode: one token from the environment. Its setup is cached in memory. */
let personalDs: SourceIds | undefined;
let personalRoot: string | undefined = process.env.NOTION_ROOT_PAGE_ID || undefined;

export const mode = (): 'personal' | 'oauth' | 'unconfigured' =>
  process.env.NOTION_TOKEN ? 'personal' : process.env.NOTION_CLIENT_ID ? 'oauth' : 'unconfigured';

export async function readSession(c: Context): Promise<Session | null> {
  if (mode() === 'personal') {
    const cookie = process.env.SESSION_SECRET ? getCookie(c, COOKIE) : undefined;
    const saved = cookie ? await unseal<Session>(cookie) : null;
    return {
      token: process.env.NOTION_TOKEN!,
      rootPageId: personalRoot ?? saved?.rootPageId,
      ds: personalDs ?? saved?.ds,
    };
  }
  const cookie = getCookie(c, COOKIE);
  return cookie ? unseal<Session>(cookie) : null;
}

export async function writeSession(c: Context, s: Session) {
  if (mode() === 'personal') {
    personalDs = s.ds;
    personalRoot = s.rootPageId;
    if (!process.env.SESSION_SECRET) return;
    s = { ...s, token: '' }; // never put the env token in a cookie
  }
  setCookie(c, COOKIE, await seal(s), {
    httpOnly: true,
    secure: (process.env.APP_URL ?? '').startsWith('https'),
    sameSite: 'Lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
}

export function clearSession(c: Context) {
  deleteCookie(c, COOKIE, { path: '/' });
  if (mode() === 'personal') personalDs = undefined;
}
