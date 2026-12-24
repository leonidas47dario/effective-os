import type React from 'react';
import { useEffect, useState } from 'react';
import { weekStart } from '../core/dates';
import { isNextAction, projectHealth, reviewDue } from '../core/rules';
import { boot, useAccount } from '../client/account';
import { setSetting, startSync, useStore } from '../client/store';
import { JoinChoice, TierBadge } from './Account';
import { ItemEditor, Seg, Sheet } from './components';
import { CaptureField } from './Capture';
import { clearMoment, dismissToast, focusCapture, go, useMoment, useRoute, useSettings, useSnap, useToasts, useToday, type Route } from './hooks';
import { Compass } from './screens/Compass';
import { Guide } from './screens/Guide';
import { ClarifyScreen, Inbox, NextActions, Someday, Waiting } from './screens/Lists';
import { Matrix } from './screens/Matrix';
import { Logo, Onboarding } from './screens/Onboarding';
import { Plan } from './screens/Plan';
import { Projects } from './screens/Projects';
import { Habits } from './screens/Habits';
import { Review } from './screens/Review';
import { Settings } from './screens/Settings';
import { Today } from './screens/Today';

const SCREENS: Record<Route, () => React.ReactElement> = {
  today: Today,
  inbox: Inbox,
  clarify: ClarifyScreen,
  next: NextActions,
  projects: Projects,
  waiting: Waiting,
  someday: Someday,
  matrix: Matrix,
  plan: Plan,
  habits: Habits,
  review: Review,
  compass: Compass,
  guide: Guide,
  preferences: Settings,
};

const NAV: { group: string; items: { route: Route; label: string }[] }[] = [
  {
    group: 'Do',
    items: [
      { route: 'today', label: 'Today' },
      { route: 'inbox', label: 'Inbox' },
      { route: 'next', label: 'Next actions' },
    ],
  },
  {
    group: 'Plan',
    items: [
      { route: 'projects', label: 'Projects' },
      { route: 'waiting', label: 'Waiting for' },
      { route: 'matrix', label: 'Matrix' },
      { route: 'plan', label: 'Weekly plan' },
      { route: 'habits', label: 'Habits' },
      { route: 'review', label: 'Weekly review' },
      { route: 'someday', label: 'Someday/Maybe' },
    ],
  },
  {
    group: 'Direction',
    items: [
      { route: 'compass', label: 'Compass' },
      { route: 'guide', label: 'How this works' },
      { route: 'preferences', label: 'Settings' },
    ],
  },
];

const G_KEYS: Record<string, Route> = { t: 'today', i: 'inbox', n: 'next', p: 'projects', w: 'waiting', m: 'matrix', r: 'review', c: 'compass', s: 'someday', l: 'plan', h: 'habits' };

export function App() {
  const s = useSettings();
  const mode = useStore((x) => x.mode);
  const { phase } = useAccount();
  useEffect(() => {
    startSync();
    boot();
  }, []);
  if (phase === 'loading' && !mode) return <p className="loading">Opening Effective OS…</p>;
  if (phase === 'choose') return <JoinChoice />;
  if (!s.onboarded || !mode) return <Onboarding />;
  return <Shell />;
}

function Shell() {
  const route = useRoute();
  const snap = useSnap();
  const s = useSettings();
  const t = useToday();
  const [more, setMore] = useState(false);
  const Screen = SCREENS[route];

  const counts: Partial<Record<Route, number>> = {
    inbox: snap.items.filter((i) => i.status === 'inbox').length,
    next: snap.items.filter((i) => isNextAction(i, t)).length,
    projects: snap.projects.filter((p) => projectHealth(p, snap.items, t).noNextAction).length,
    waiting: snap.items.filter((i) => i.status === 'waiting').length,
  };
  const due = reviewDue(snap.reviews, s, t);

  // Keyboard: N to capture, G then a letter to jump, ? for the guide.
  useEffect(() => {
    let g = false;
    let gt: ReturnType<typeof setTimeout>;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input,textarea,select,[contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('.scrim')) return;
      if (g) {
        g = false;
        const r = G_KEYS[e.key.toLowerCase()];
        if (r) (e.preventDefault(), go(r));
        return;
      }
      if (e.key === 'n' || e.key === 'N') (e.preventDefault(), focusCapture());
      else if (e.key === 'g') {
        g = true;
        clearTimeout(gt);
        gt = setTimeout(() => (g = false), 1200);
      } else if (e.key === '?') go('guide');
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="shell">
      <nav className="side" aria-label="Main">
        <div className="brand">
          <Logo /> Effective OS <TierBadge />
        </div>
        {NAV.map((grp) => (
          <div key={grp.group} className="nav-group">
            <span className="nav-label">{grp.group}</span>
            {grp.items.map((n) => (
              <a key={n.route} href={`#${n.route}`} className={route === n.route || (route === 'clarify' && n.route === 'inbox') ? 'on' : ''} aria-current={route === n.route ? 'page' : undefined}>
                <span>{n.label}</span>
                {n.route === 'review' && due ? <span className="badge dot-badge" title="Review due" /> : counts[n.route] ? <span className={`badge ${n.route === 'projects' ? 'warn' : ''}`}>{counts[n.route]}</span> : null}
              </a>
            ))}
          </div>
        ))}
        <SyncState />
      </nav>

      <div className="main">
        <div className="topbar">
          <CaptureField />
          <TierBadge />
          <Seg
            label="Show work, personal or both"
            value={s.sphere}
            onChange={(v) => setSetting('sphere', v)}
            options={[
              { value: 'all', label: 'All' },
              { value: 'work', label: 'Work' },
              { value: 'personal', label: 'Personal' },
            ]}
          />
        </div>
        <main id="content">
          <Screen />
        </main>
      </div>

      <nav className="tabs" aria-label="Main">
        {(
          [
            ['today', 'Today'],
            ['inbox', 'Inbox'],
            ['next', 'Next'],
            ['plan', 'Week'],
          ] as [Route, string][]
        ).map(([r, label]) => (
          <a key={r} href={`#${r}`} className={route === r ? 'on' : ''}>
            <TabIcon name={r} />
            <span>{label}</span>
            {r === 'inbox' && counts.inbox ? <span className="badge">{counts.inbox}</span> : null}
          </a>
        ))}
        <button onClick={() => setMore(true)} className={more ? 'on' : ''}>
          <TabIcon name="more" />
          <span>More</span>
        </button>
      </nav>
      <Sheet open={more} onClose={() => setMore(false)} title="Go to">
        <div className="more-grid">
          {NAV.flatMap((g) => g.items).map((n) => (
            <a key={n.route} href={`#${n.route}`} onClick={() => setMore(false)}>
              {n.label}
            </a>
          ))}
        </div>
      </Sheet>

      <ItemEditor />
      <Toasts />
      <Moment />
      <span hidden>{weekStart(t)}</span>
    </div>
  );
}

function SyncState() {
  const mode = useStore((x) => x.mode);
  const status = useStore((x) => x.status);
  const q = useStore((x) => x.queue.length);
  const { phase } = useAccount();
  const where = mode === 'notion' ? 'with Notion' : 'to your account';
  const label = mode === 'local' ? 'Saved on this device' : phase === 'signed-out' ? 'Sign in again to sync' : status === 'offline' ? 'Offline, will sync' : status === 'error' ? 'Sync problem' : q || status === 'syncing' ? `Syncing ${where}` : `Synced ${where}`;
  return (
    <a href="#preferences" className={`sync ${phase === 'signed-out' && mode !== 'local' ? 'error' : status}`} title={label}>
      <span className="sync-dot" aria-hidden />
      {label}
    </a>
  );
}

function Toasts() {
  const list = useToasts();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className="toast">
          <span>{t.text}</span>
          {t.undo && (
            <button
              className="link"
              onClick={() => {
                t.undo!();
                dismissToast(t.id);
              }}
            >
              Undo
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function Moment() {
  const m = useMoment();
  useEffect(() => {
    if (!m) return;
    const t = setTimeout(clearMoment, 4200);
    return () => clearTimeout(t);
  }, [m]);
  if (!m) return null;
  return (
    <div className="moment" role="status" onClick={clearMoment}>
      <div className="moment-card">
        <svg viewBox="0 0 120 120" className="moment-ring" aria-hidden>
          <circle cx="60" cy="60" r="52" />
          <path d="M40 62l14 13 27-30" />
        </svg>
        <h2>{m.title}</h2>
        <p>{m.text}</p>
      </div>
    </div>
  );
}

function TabIcon({ name }: { name: string }) {
  const d: Record<string, string> = {
    today: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 100 8 4 4 0 000-8z',
    inbox: 'M3 13l3-8h12l3 8M3 13v6h18v-6M3 13h5l1 3h6l1-3h5',
    next: 'M5 7h14M5 12h14M5 17h9',
    plan: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
  };
  return (
    <svg viewBox="0 0 24 24" className="tab-icon" aria-hidden>
      <path d={d[name]} />
    </svg>
  );
}
