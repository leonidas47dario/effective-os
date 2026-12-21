// The client store: a fast local copy of everything (instant UI, offline
// capture), plus a sync engine that talks to the API.
//
//  - Writes apply locally at once, then go out through a queue with retries.
//  - New records get a temporary id; when Notion assigns the real one, the
//    id is swapped everywhere (records, relations and queued writes).
//  - Changes made in Notion are pulled every minute (and on focus), merged by
//    last-edited time. Local records with unsent writes are never overwritten.
//  - A full pull every 10 minutes catches rows deleted in Notion.
import { useSyncExternalStore } from 'react';
import { isTempId } from '../core/factory';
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

export type Mode = 'local' | 'notion';
export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

type Op =
  | { kind: 'create'; c: CollectionName; id: string; data: Record<string, unknown> }
  | { kind: 'update'; c: CollectionName; id: string; patch: Record<string, unknown> }
  | { kind: 'remove'; c: CollectionName; id: string };

interface State {
  snap: Snapshot;
  mode: Mode | null;
  queue: Op[];
  lastSync: string | null;
  lastFull: string | null;
  status: SyncStatus;
  error: string | null;
}

const KEY = 'effective-os:v1';
const PULL_MS = 60_000;
const FULL_MS = 10 * 60_000;

function load(): State {
  const base: State = { snap: emptySnapshot(), mode: null, queue: [], lastSync: null, lastFull: null, status: 'idle', error: null };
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
    const { snap, mode, queue, lastSync, lastFull } = state;
    localStorage.setItem(KEY, JSON.stringify({ snap, mode, queue, lastSync, lastFull }));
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

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error ?? res.statusText), { status: res.status, code: json.code });
  return json as T;
}

// ---- Local mutations ----------------------------------------------------

const now = () => new Date().toISOString();

function mutate<C extends CollectionName>(c: C, fn: (list: Collections[C][]) => Collections[C][]) {
  set({ snap: { ...state.snap, [c]: fn(state.snap[c] as Collections[C][]) } });
}

function enqueue(op: Op) {
  if (state.mode !== 'notion') return;
  const q = [...state.queue];
  // Coalesce: fold updates into a pending create or a pending update.
  if (op.kind === 'update') {
    const prev = q.findLast((o) => o.id === op.id && o.c === op.c && o.kind !== 'remove');
    if (prev?.kind === 'create') {
      prev.data = { ...prev.data, ...op.patch };
      return set({ queue: q }), flushSoon();
    }
    if (prev?.kind === 'update' && q.indexOf(prev) > 0) {
      prev.patch = { ...prev.patch, ...op.patch };
      return set({ queue: q }), flushSoon();
    }
  }
  if (op.kind === 'remove' && isTempId(op.id)) {
    // Never reached Notion: just drop its queued writes (unless one is in flight).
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

function swapId(c: CollectionName, from: string, to: string, remote: Entity) {
  const relKeys = ['projectId', 'roleId', 'goalId'];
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

export async function flush() {
  if (flushing || state.mode !== 'notion') return;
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
      if (op.kind === 'create') {
        const remote = await api<Entity>('POST', `/${op.c}`, op.data);
        set({ queue: state.queue.slice(1) });
        swapId(op.c, op.id, remote.id, remote);
      } else if (op.kind === 'update') {
        if (isTempId(op.id)) {
          set({ queue: state.queue.slice(1) });
          continue;
        }
        await api('PATCH', `/${op.c}/${op.id}`, op.patch);
        set({ queue: state.queue.slice(1) });
      } else {
        if (!isTempId(op.id)) await api('DELETE', `/${op.c}/${op.id}`);
        set({ queue: state.queue.slice(1) });
      }
    }
    backoff = 1000;
    set({ status: 'idle', error: null });
  } catch (err: any) {
    const offline = !navigator.onLine || err instanceof TypeError;
    if (err.status === 404 && !offline) {
      // Row was deleted in Notion: drop the write.
      set({ queue: state.queue.slice(1) });
      flushing = false;
      return flushSoon();
    }
    set({ status: offline ? 'offline' : 'error', error: offline ? null : String(err.message ?? err) });
    backoff = Math.min(backoff * 2, 60_000);
    flushSoon(backoff);
  } finally {
    flushing = false;
  }
}

export async function pull(full = false) {
  if (state.mode !== 'notion') return;
  const isFull = full || !state.lastSync || !state.lastFull || Date.now() - Date.parse(state.lastFull) > FULL_MS;
  try {
    set({ status: 'syncing' });
    const r = await api<{ snapshot: Snapshot; serverTime: string }>('GET', `/sync${isFull ? '' : `?since=${encodeURIComponent(state.lastSync!)}`}`);
    const pending = new Set(state.queue.map((o) => o.id));
    const snap: any = { ...state.snap };
    for (const c of COLLECTIONS) {
      const incoming = r.snapshot[c] as Entity[];
      const local = new Map((snap[c] as Entity[]).map((e) => [e.id, e]));
      for (const e of incoming) {
        const mine = local.get(e.id);
        if (pending.has(e.id)) continue;
        if (!mine || mine.updatedAt <= e.updatedAt || isFull) local.set(e.id, e);
      }
      if (isFull) {
        const seen = new Set(incoming.map((e) => e.id));
        for (const id of [...local.keys()]) if (!seen.has(id) && !pending.has(id) && !isTempId(id)) local.delete(id);
      }
      snap[c] = [...local.values()];
    }
    set({ snap, lastSync: r.serverTime, lastFull: isFull ? r.serverTime : state.lastFull, status: state.queue.length ? 'syncing' : 'idle', error: null });
  } catch (err: any) {
    const offline = !navigator.onLine || err instanceof TypeError;
    set({ status: offline ? 'offline' : 'error', error: offline ? null : String(err.message ?? err) });
  }
}

let started = false;
export function startSync() {
  if (started || state.mode !== 'notion') return;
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
  if (mode === 'notion') startSync();
}

export function replaceSnapshot(snap: Snapshot) {
  set({ snap, queue: [] });
}

export function resetAll() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  state = load();
  listeners.forEach((l) => l());
}
