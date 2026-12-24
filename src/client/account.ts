// Who is signed in, and what happens to this device's data when that changes.
import { useSyncExternalStore } from 'react';
import { emptySnapshot, type Snapshot } from '../core/types';
import { api, flush, getState, joinAccount, pull, replaceSnapshot, resetAll, type Mode } from './store';

export interface AccountUser {
  id: string;
  email: string;
  name: string;
  picture: string | null;
}

interface Account {
  /** 'choose': signed in on a device that already holds its own data. */
  phase: 'loading' | 'signed-out' | 'choose' | 'signed-in' | 'offline';
  tier: 'uat' | 'production' | null;
  google: boolean;
  notionOAuth: boolean;
  user: AccountUser | null;
  store: Mode | null;
  notion: { workspace: string | null } | null;
  notice: string;
}

const NOTICES: Record<string, string> = {
  failed: 'Google sign-in did not finish. Please try again.',
  cancelled: 'Sign-in was cancelled.',
  unavailable: 'Google sign-in is not switched on for this site yet.',
};

let account: Account = { phase: __DEMO__ ? 'signed-out' : 'loading', tier: null, google: false, notionOAuth: false, user: null, store: null, notion: null, notice: '' };
const listeners = new Set<() => void>();
function set(next: Partial<Account>) {
  account = { ...account, ...next };
  listeners.forEach((l) => l());
}

export const useAccount = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => account,
  );

/** What this device holds that the person might miss: real records, not settings. */
export const deviceRecords = (snap: Snapshot = getState().snap) =>
  Object.entries(snap).reduce((n, [c, list]) => n + (c === 'compass' ? list.filter((e: any) => e.kind !== 'setting').length : list.length), 0);

async function refresh() {
  const s = await api<Omit<Account, 'phase' | 'notice'>>('GET', '/session');
  set(s);
  document.title = s.tier === 'uat' ? 'UAT · Effective OS' : 'Effective OS';
  return s;
}

let booted = false;
export async function boot() {
  if (booted || __DEMO__) return;
  booted = true;
  const flag = new URLSearchParams(location.search).get('signin');
  if (flag) {
    set({ notice: NOTICES[flag] ?? NOTICES.failed });
    history.replaceState(null, '', location.pathname + location.hash);
  }
  try {
    const s = await refresh();
    if (!s.user) return set({ phase: 'signed-out' });
    const { userId, mode } = getState();
    if (userId === s.user.id) return set({ phase: 'signed-in' });
    // Data left by another account is that account's, and is safe there.
    if (!userId && mode === 'local' && deviceRecords()) return set({ phase: 'choose' });
    await join(false);
  } catch (err: any) {
    set({ phase: 'offline', notice: account.user ? err.message : '' });
  }
}

export async function join(keepLocal: boolean) {
  await joinAccount(account.user!.id, account.store!, keepLocal);
  set({ phase: 'signed-in' });
}

export function signIn() {
  location.href = '/api/auth/google/start';
}

/** Changes this device has not managed to send yet. */
export async function unsent(): Promise<number> {
  await flush();
  return getState().queue.length;
}

export async function signOut() {
  await api('POST', '/auth/logout');
  resetAll();
  location.hash = '';
  location.reload();
}

export async function eraseAccount() {
  await api('DELETE', '/account/data');
  replaceSnapshot(emptySnapshot());
  await pull(true);
  location.hash = '';
}

// ---- Moving between the account store and Notion -------------------------

export const connectNotion = async (token: string) => {
  await api('POST', '/notion/connect', { token });
  await refresh();
};

/** Everything must be sent and freshly pulled before the data changes home. */
async function settle() {
  if (await unsent()) throw new Error('Some changes have not synced yet. Try again in a moment.');
  await pull(true);
  if (getState().status !== 'idle') throw new Error(getState().error ?? 'You seem to be offline. Try again when you are connected.');
}

async function move(path: string, body?: unknown) {
  await settle();
  await api('POST', path, body);
  const s = await refresh();
  await joinAccount(s.user!.id, s.store!, true);
}

export const moveToNotion = (rootPageId: string) => move('/notion/setup', { rootPageId });
export const disconnectNotion = () => (account.store === 'notion' ? move('/notion/disconnect') : api('POST', '/notion/disconnect').then(refresh));
