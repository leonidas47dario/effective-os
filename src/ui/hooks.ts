import { useEffect, useState, useSyncExternalStore } from 'react';
import { toISODate } from '../core/dates';
import type { Settings, Snapshot } from '../core/types';
import { readSettings, setSetting, useStore } from '../client/store';

export const useSnap = (): Snapshot => useStore((s) => s.snap);

let cachedSnap: Snapshot | null = null;
let cachedSettings: Settings | null = null;
export function useSettings(): Settings {
  const snap = useSnap();
  if (snap !== cachedSnap) {
    cachedSnap = snap;
    cachedSettings = readSettings(snap);
  }
  return cachedSettings!;
}

/** Today's date, refreshed when the day rolls over. */
export function useToday(): string {
  const [d, setD] = useState(toISODate());
  useEffect(() => {
    const t = setInterval(() => setD(toISODate()), 60_000);
    return () => clearInterval(t);
  }, []);
  return d;
}

// ---- Hash routing (plain #name, so links and the back button work) ------

export const ROUTES = [
  'today',
  'inbox',
  'clarify',
  'next',
  'projects',
  'waiting',
  'someday',
  'matrix',
  'plan',
  'habits',
  'review',
  'compass',
  'guide',
  'preferences',
] as const;
export type Route = (typeof ROUTES)[number];

const readRoute = (): Route => {
  const h = location.hash.slice(1) as Route;
  return ROUTES.includes(h) ? h : 'today';
};

export function useRoute(): Route {
  return useSyncExternalStore(
    (l) => {
      addEventListener('hashchange', l);
      return () => removeEventListener('hashchange', l);
    },
    readRoute,
  );
}

export const go = (r: Route) => {
  if (location.hash.slice(1) !== r) location.hash = r;
  window.scrollTo({ top: 0 });
};

// ---- Toasts -------------------------------------------------------------

export interface Toast {
  id: number;
  text: string;
  undo?: () => void;
}
let toasts: Toast[] = [];
const toastListeners = new Set<() => void>();
const emit = () => toastListeners.forEach((l) => l());

export function toast(text: string, undo?: () => void) {
  const t = { id: Date.now() + Math.random(), text, undo };
  toasts = [...toasts.slice(-2), t];
  emit();
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    emit();
  }, 5000);
}
export const dismissToast = (id: number) => {
  toasts = toasts.filter((x) => x.id !== id);
  emit();
};
export function useToasts(): Toast[] {
  return useSyncExternalStore(
    (l) => {
      toastListeners.add(l);
      return () => toastListeners.delete(l);
    },
    () => toasts,
  );
}

// ---- Just-in-time tips ---------------------------------------------------

export function useTip(id: string): [boolean, () => void] {
  const s = useSettings();
  const show = s.onboarded && !s.seenTips.includes(id);
  return [show, () => setSetting('seenTips', [...s.seenTips, id])];
}

// ---- Celebration moments (inbox zero, shutdown, review done) ------------

let moment: { title: string; text: string } | null = null;
const momentListeners = new Set<() => void>();
export function celebrate(title: string, text: string) {
  moment = { title, text };
  momentListeners.forEach((l) => l());
}
export function clearMoment() {
  moment = null;
  momentListeners.forEach((l) => l());
}
export function useMoment() {
  return useSyncExternalStore(
    (l) => {
      momentListeners.add(l);
      return () => momentListeners.delete(l);
    },
    () => moment,
  );
}

// ---- Capture focus (global hotkey) --------------------------------------

export const focusCapture = () => document.getElementById('capture')?.focus();
