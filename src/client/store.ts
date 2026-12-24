// The client store: a fast local copy of everything (instant UI, offline
// capture), plus a sync engine that talks to the API.
//
//  - Writes apply locally at once, then go out through a queue with retries.
//  - New records get a temporary id; when the server assigns the real one, the
//    id is swapped everywhere (records, relations and queued writes).
//  - Changes made on other devices or in Notion are pulled every minute (and on focus), merged by
//    last-edited time. Local records with unsent writes are never overwritten.
//  - A full pull every 10 minutes catches rows deleted elsewhere.
import { useSyncExternalStore } from 'react';
import { isTempId, tempId } from '../core/factory';
import { newCompass } from '../core/factory';
import {
  COLLECTIONS,
  DEFAULT_SETTINGS,
  type CollectionName,
  type Collections,
  type Entity,
  type Settings,
  type Snapshot,
  emptySnapshot,
} from '../core/types';

/** Where the data lives: this browser only, the signed-in account, or the account's Notion. */
export type Mode = 'local' | 'account' | 'notion';
export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

type Op =
  | { kind: 'create'; c: CollectionName; id: string; data: Record<string, unknown> }
  | { kind: 'update'; c: CollectionName; id: string; patch: Record<string, unknown> }
  | { kind: 'remove'; c: CollectionName; id: string };

interface State {
  snap: Snapshot;
  mode: Mode | null;
  /** The account this device's copy belongs to. */
  userId: string | null;
  queue: Op[];
  lastSync: string | null;
  lastFull: string | null;
  status: SyncStatus;
  error: string | null;
}

const KEY = 'effective-os:v1';
export const STEP_KEY = 'effective-os:onboarding-step';
const PULL_MS = 60_000;
const FULL_MS = 10 * 60_000;

function load(): State {
  const base: State = { snap: emptySnapshot(), mode: null, userId: null, queue: [], lastSync: null, lastFull: null, status: 'idle', error: null };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      // Older saves lack newer collections and fields: fill them in.
      const snap = { ...emptySnapshot(), ...saved.snap };
      snap.roles = snap.roles.map((r: any) => ({ identity: '', ...r }));
      return { ...base, ...saved, snap, status: 'idle', error: null };
    }
  } catch {
    /* storage may be unavailable */
  }
  return base;
}

let state = load();
const listeners = new Set<() => void>();

function save() {
  try {
    const { snap, mode, userId, queue, lastSync, lastFull } = state;
    localStorage.setItem(KEY, JSON.stringify({ snap, mode, userId, queue, lastSync, lastFull }));
  } catch {
    /* ignore quota or privacy-mode errors */
  }
}

function set(next: Partial<State>) {
  state = { ...state, ...next };
  save();
  listeners.forEach((l) => l());
}

export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => sel(state),
  );
}
export const getState = () => state;

// ---- API ----------------------------------------------------------------

export async function api<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error ?? res.statusText), { status: res.status, code: json.code });
  return json as T;
}

const synced = () => state.mode === 'account' || state.mode === 'notion';

// ---- Local mutations ----------------------------------------------------

const now = () => new Date().toISOString();

function mutate<C extends CollectionName>(c: C, fn: (list: Collections[C][]) => Collections[C][]) {
  set({ snap: { ...state.snap, [c]: fn(state.snap[c] as Collections[C][]) } });
}

function enqueue(op: Op) {
  if (!synced()) return;
  const q = [...state.queue];
  // Coalesce: fold updates into a pending create or a pending update.
  if (op.kind === 'update') {
    const prev = q.findLast((o) => o.id === op.id && o.c === op.c && o.kind !== 'remove');
    const inFlight = flushing && prev === q[0];
    if (prev?.kind === 'create' && !inFlight) {
      prev.data = { ...prev.data, ...op.patch };
      return set({ queue: q }), flushSoon();
    }
    if (prev?.kind === 'update' && !inFlight) {
      prev.patch = { ...prev.patch, ...op.patch };
      return set({ queue: q }), flushSoon();
    }
  }
  if (op.kind === 'remove' && isTempId(op.id)) {
    // Never reached the server: just drop its queued writes (unless one is in flight).
    const inflightCreate = flushing && q[0]?.id === op.id;
    if (!inflightCreate) return set({ queue: q.filter((o) => o.id !== op.id) });
  }
  q.push(op);
  set({ queue: q });
  flushSoon();
}

function strip(e: Entity): Record<string, unknown> {
  const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = e as any;
  return rest;
}

export function create<C extends CollectionName>(c: C, e: Collections[C]): Collections[C] {
  mutate(c, (l) => [...l, e]);
  enqueue({ kind: 'create', c, id: e.id, data: strip(e) });
  return e;
}

export function update<C extends CollectionName>(c: C, id: string, patch: Partial<Collections[C]>) {
  mutate(c, (l) => l.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: now() } : x)));
  enqueue({ kind: 'update', c, id, patch: patch as Record<string, unknown> });
}

export function remove(c: CollectionName, id: string) {
  mutate(c, (l) => l.filter((x) => x.id !== id));
  enqueue({ kind: 'remove', c, id });
}

// ---- Undo (one level, for the toast) -------------------------------------

let undoSnap: Snapshot | null = null;
export function checkpoint() {
  undoSnap = structuredClone(state.snap);
}
export function undo() {
  if (!undoSnap) return;
  const before = undoSnap;
  undoSnap = null;
  // Re-apply the old values as updates so they sync too.
  for (const c of COLLECTIONS) {
    const cur = new Map((state.snap[c] as Entity[]).map((e) => [e.id, e]));
    for (const old of before[c] as Entity[]) {
      const now = cur.get(old.id);
      if (!now) create(c, old as any);
      else if (JSON.stringify(now) !== JSON.stringify(old)) update(c, old.id, strip(old) as any);
    }
    for (const e of state.snap[c] as Entity[]) if (!before[c].some((o: Entity) => o.id === e.id)) remove(c, e.id);
  }
}

// ---- Settings (Compass "setting" rows, so they sync too) ----------------

export function readSettings(snap: Snapshot): Settings {
  const out: any = { ...DEFAULT_SETTINGS };
  for (const r of snap.compass)
    if (r.kind === 'setting' && r.title in DEFAULT_SETTINGS) {
      try {
        out[r.title] = JSON.parse(r.text);
      } catch {
        /* keep default */
      }
    }
  return out;
}

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  const row = state.snap.compass.find((r) => r.kind === 'setting' && r.title === key);
  const text = JSON.stringify(value);
  if (row) update('compass', row.id, { text });
  else create('compass', newCompass({ kind: 'setting', title: key, text }));
}

// ---- Sync engine --------------------------------------------------------

let flushing = false;
let flushTimer: ReturnType<typeof setTimeout> | undefined;
let backoff = 1000;

function flushSoon(ms = 600) {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, ms);
}

const relKeys = ['projectId', 'roleId', 'goalId', 'routineId'];

function swapId(c: CollectionName, from: string, to: string, remote: Entity) {
    const snap: any = { ...state.snap };
  for (const k of COLLECTIONS) {
    snap[k] = (snap[k] as any[]).map((e) => {
      let out = e;
      if (k === c && e.id === from) out = { ...e, id: to, createdAt: remote.createdAt };
      for (const r of relKeys) if (out[r] === from) out = { ...out, [r]: to };
      return out;
    });
  }
  const queue = state.queue.map((o) => {
    let n: any = o.id === from ? { ...o, id: to } : o;
    const fix = (obj?: Record<string, unknown>) => {
      if (!obj) return obj;
      const x = { ...obj };
      for (const r of relKeys) if (x[r] === from) x[r] = to;
      return x;
    };
    if (n.kind === 'create') n = { ...n, data: fix(n.data) };
    if (n.kind === 'update') n = { ...n, patch: fix(n.patch) };
    return n;
  });
  set({ snap, queue });
}

/** Take the server's edit time, so merging never depends on this device's clock. */
function stampFromServer(c: CollectionName, id: string, remote: Entity) {
  if (state.queue.some((o) => o.id === id)) return;
  mutate(c, (l) => l.map((x) => (x.id === id ? { ...x, updatedAt: remote.updatedAt } : x)));
}

export async function flush() {
  if (flushing || !synced()) return;
  flushing = true;
  try {
    while (state.queue.length) {
      const op = state.queue[0];
      // Wait until a related record created offline has its real id.
      const rel = op.kind === 'create' ? op.data : op.kind === 'update' ? op.patch : {};
      if (Object.values(rel).some((v) => typeof v === 'string' && isTempId(v) && v !== op.id)) {
        const blocker = state.queue.findIndex((o) => o.kind === 'create' && Object.values(rel).includes(o.id));
        if (blocker > 0) {
          const q = [...state.queue];
          q.unshift(...q.splice(blocker, 1));
          set({ queue: q });
          continue;
        }
      }
      set({ status: 'syncing' });
      const headers = { 'X-Store': state.mode!, 'X-Client-Id': op.id };
      if (op.kind === 'create') {
        const remote = await api<Entity>('POST', `/${op.c}`, op.data, headers);
        set({ queue: state.queue.slice(1) });
        swapId(op.c, op.id, remote.id, remote);
        stampFromServer(op.c, remote.id, remote);
      } else if (op.kind === 'update') {
        if (isTempId(op.id)) {
          set({ queue: state.queue.slice(1) });
          continue;
        }
        const remote = await api<Entity>('PATCH', `/${op.c}/${op.id}`, op.patch, headers);
        set({ queue: state.queue.slice(1) });
        stampFromServer(op.c, op.id, remote);
      } else {
        if (!isTempId(op.id)) await api('DELETE', `/${op.c}/${op.id}`, undefined, headers);
        set({ queue: state.queue.slice(1) });
      }
    }
    backoff = 1000;
    set({ status: 'idle', error: null });
  } catch (err: any) {
    const offline = !navigator.onLine || err instanceof TypeError;
    if (err.status === 404 && !offline) {
      // Row was deleted elsewhere: drop the write.
      set({ queue: state.queue.slice(1) });
      flushing = false;
      return flushSoon();
    }
    if (err.code === 'store_changed') {
      flushing = false;
      await pull(true);
      return flushSoon(state.error || !navigator.onLine ? 30_000 : undefined);
    }
    set({ status: offline ? 'offline' : 'error', error: offline ? null : String(err.message ?? err) });
    backoff = Math.min(backoff * 2, 60_000);
    flushSoon(backoff);
  } finally {
    flushing = false;
  }
}

export async function pull(full = false) {
  if (!synced()) return;
  const isFull = full || !state.lastSync || !state.lastFull || Date.now() - Date.parse(state.lastFull) > FULL_MS;
  try {
    set({ status: 'syncing' });
    const r = await api<{ snapshot: Snapshot; serverTime: string; store: Mode; full: boolean }>(
      'GET',
      `/sync${isFull ? '' : `?since=${encodeURIComponent(state.lastSync!)}&store=${state.mode}`}`,
    );
    if (r.store !== state.mode) {
      // Another device moved the account to or from Notion, so every id is new.
      // Keep only what was captured here and never sent.
      const queue = state.queue.filter((o) => isTempId(o.id));
      const unsent = new Set(queue.map((o) => o.id));
      const keep: any = emptySnapshot();
      for (const c of COLLECTIONS) keep[c] = (state.snap[c] as Entity[]).filter((e) => unsent.has(e.id));
      set({ mode: r.store, queue, snap: keep });
    }
    const pending = new Set(state.queue.map((o) => o.id));
    const snap: any = { ...state.snap };
    for (const c of COLLECTIONS) {
      const incoming = r.snapshot[c] as Entity[];
      const local = new Map((snap[c] as Entity[]).map((e) => [e.id, e]));
      for (const e of incoming) {
        const mine = local.get(e.id);
        if (pending.has(e.id)) continue;
        if (!mine || mine.updatedAt <= e.updatedAt || r.full) local.set(e.id, e);
      }
      if (r.full) {
        const seen = new Set(incoming.map((e) => e.id));
        // Records created while this pull was running are newer than its answer.
        for (const [id, e] of local) if (!seen.has(id) && !pending.has(id) && !isTempId(id) && e.createdAt < r.serverTime) local.delete(id);
      }
      snap[c] = [...local.values()];
    }
    set({ snap, lastSync: r.serverTime, lastFull: r.full ? r.serverTime : state.lastFull, status: state.queue.length ? 'syncing' : 'idle', error: null });
  } catch (err: any) {
    const offline = !navigator.onLine || err instanceof TypeError;
    set({ status: offline ? 'offline' : 'error', error: offline ? null : String(err.message ?? err) });
  }
}

let started = false;
export function startSync() {
  if (started || !synced()) return;
  started = true;
  pull();
  flush();
  setInterval(() => document.visibilityState === 'visible' && pull(), PULL_MS);
  addEventListener('focus', () => pull());
  addEventListener('online', () => {
    flush();
    pull();
  });
}

export function setMode(mode: Mode) {
  set({ mode });
  startSync();
}

export function replaceSnapshot(snap: Snapshot) {
  set({ snap, queue: [] });
}

/**
 * Add records from somewhere else (this device before sign-in, sample data, or
 * the store being moved away from) to whatever is here, and queue them to sync.
 * Roles, projects, settings and so on that already exist by name are reused.
 */
export function importSnapshot(from: Snapshot) {
  const ids = new Map<string, string>();
  const fresh: [CollectionName, any][] = [];
  for (const c of COLLECTIONS) {
    const here = new Map((state.snap[c] as any[]).map((e) => [`${e.kind ?? ''}:${e.title}`, e.id]));
    for (const e of from[c] as any[]) {
      const match = c === 'items' || c === 'reviews' ? undefined : here.get(`${e.kind ?? ''}:${e.title}`);
      ids.set(e.id, match ?? tempId());
      if (!match) fresh.push([c, e]);
    }
  }
  for (const [c, e] of fresh) {
    const copy = { ...e, id: ids.get(e.id)! };
    for (const r of relKeys) if (copy[r]) copy[r] = ids.get(copy[r]) ?? null;
    create(c, copy);
  }
}

/** Make this device a copy of the account's data, optionally adding what it already holds. */
export async function joinAccount(userId: string, mode: Mode, keepLocal: boolean) {
  const before = state;
  set({ snap: emptySnapshot(), queue: [], lastSync: null, lastFull: null, userId, mode, error: null });
  await pull(true);
  if (!state.lastSync) {
    const message = state.error ?? 'You seem to be offline. Try again when you are connected.';
    set({ ...before });
    throw new Error(message);
  }
  if (keepLocal) importSnapshot(before.snap);
  startSync();
}

export function resetAll() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(STEP_KEY);
  } catch {
    /* ignore */
  }
  state = load();
  listeners.forEach((l) => l());
}
