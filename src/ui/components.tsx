import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { relativeDay, toISODate, weekStart } from '../core/dates';
import { CONTEXTS, type Energy, type Item, type ItemStatus, type Quadrant } from '../core/types';
import { QUADRANTS, daysWaiting, quadrantOf, roleOfItem } from '../core/rules';
import { checkpoint, remove, undo, update } from '../client/store';
import { toast, useSnap, useTip } from './hooks';

// ---- Small building blocks ----------------------------------------------

export function Header({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {children && <div className="head-actions">{children}</div>}
    </header>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-mark" aria-hidden />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Chip({ children, tone, title }: { children: ReactNode; tone?: string; title?: string }) {
  return (
    <span className={`chip ${tone ?? ''}`} title={title}>
      {children}
    </span>
  );
}

export function Seg<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} role="radio" aria-checked={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A just-in-time tip: two sentences, the book's term, shown once. */
export function Tip({ id, term, children }: { id: string; term: string; children: ReactNode }) {
  const [show, dismiss] = useTip(id);
  if (!show) return null;
  return (
    <aside className="tip" role="note">
      <div>
        <strong>{term}</strong>
        <p>{children}</p>
      </div>
      <button className="ghost" onClick={dismiss}>
        Got it
      </button>
    </aside>
  );
}

export function Meter({ value, target, label }: { value: number | null; target: number; label: string }) {
  const pct = Math.round((value ?? 0) * 100);
  return (
    <div className="meter" aria-label={`${label}: ${value === null ? 'no data yet' : pct + '%'}, target ${Math.round(target * 100)}%`}>
      <div className="meter-top">
        <span>{label}</span>
        <strong>{value === null ? '–' : pct + '%'}</strong>
      </div>
      <div className="bar">
        <div className="fill" style={{ width: `${pct}%` }} />
        <div className="target" style={{ left: `${target * 100}%` }} title={`Target ${Math.round(target * 100)}%`} />
      </div>
    </div>
  );
}

// ---- Completing an item ---------------------------------------------------

export function complete(item: Item) {
  checkpoint();
  const done = item.status !== 'done';
  update('items', item.id, done ? { status: 'done', completedAt: toISODate() } : { status: 'next', completedAt: null });
  if (done) {
    try {
      navigator.vibrate?.(8);
    } catch {
      /* not supported */
    }
    toast(`Done: ${item.title}`, undo);
  }
}

export function Check({ item }: { item: Item }) {
  const [pop, setPop] = useState(false);
  return (
    <button
      className={`check ${item.status === 'done' ? 'done' : ''} ${pop ? 'pop' : ''}`}
      aria-label={item.status === 'done' ? `Mark "${item.title}" not done` : `Complete "${item.title}"`}
      onClick={(e) => {
        e.stopPropagation();
        setPop(true);
        setTimeout(() => complete(item), 220);
      }}
    >
      <svg viewBox="0 0 20 20" aria-hidden>
        <path d="M5 10.5l3.2 3L15 7" />
      </svg>
    </button>
  );
}

// ---- Item row -----------------------------------------------------------

const QTONE: Record<Quadrant, string> = { 1: 'q1', 2: 'q2', 3: 'q3', 4: 'q4' };

export function ItemRow({ item, showProject = true, showCheck = true, extra }: { item: Item; showProject?: boolean; showCheck?: boolean; extra?: ReactNode }) {
  const snap = useSnap();
  const today = toISODate();
  const project = snap.projects.find((p) => p.id === item.projectId);
  const role = roleOfItem(item, snap);
  const q = quadrantOf(item, snap, today);
  const rock = item.bigRockWeek === weekStart(today) || project?.bigRockWeek === weekStart(today);
  return (
    <li className={`row ${item.status === 'done' ? 'is-done' : ''}`}>
      {showCheck && <Check item={item} />}
      <button className="row-main" onClick={() => openItem(item.id)}>
        <span className="row-title">{item.title || 'Untitled'}</span>
        <span className="row-meta">
          {rock && <Chip tone="rock">Big rock</Chip>}
          {item.status !== 'inbox' && item.status !== 'done' && (
            <Chip tone={QTONE[q]} title={QUADRANTS[q].hint}>
              Q{q}
            </Chip>
          )}
          {item.context && <Chip>{item.context}</Chip>}
          {item.minutes ? <Chip>{item.minutes} min</Chip> : null}
          {item.due && <Chip tone={item.due <= today ? 'late' : ''}>Due {relativeDay(item.due, today)}</Chip>}
          {item.status === 'waiting' && (
            <Chip tone={daysWaiting(item, today) >= 7 ? 'late' : ''}>
              {item.waitingOn || 'Someone'} · {daysWaiting(item, today)}d
            </Chip>
          )}
          {showProject && project && <span className="row-proj">{project.title}</span>}
          {!project && role && <span className="row-proj">{role.title}</span>}
        </span>
      </button>
      {extra}
    </li>
  );
}

// ---- Sheet (modal) ------------------------------------------------------

export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input,textarea,select,button')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => {
      removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sheet ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="ghost icon" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---- Item editor (one global sheet) -------------------------------------

let openId: string | null = null;
const l = new Set<() => void>();
export const openItem = (id: string | null) => {
  openId = id;
  l.forEach((f) => f());
};
const useOpenId = () =>
  useSyncExternalStore(
    (f) => {
      l.add(f);
      return () => l.delete(f);
    },
    () => openId,
  );

const STATUS_LABEL: Record<ItemStatus, string> = {
  inbox: 'Inbox',
  next: 'Next action',
  waiting: 'Waiting for',
  scheduled: 'Scheduled',
  someday: 'Someday/Maybe',
  reference: 'Reference',
  done: 'Done',
  trash: 'Trash',
};

export function ItemEditor() {
  const id = useOpenId();
  const snap = useSnap();
  const item = snap.items.find((i) => i.id === id);
  const close = () => openItem(null);
  if (!item) return null;
  const set = (p: Partial<Item>) => update('items', item.id, p);
  const wk = weekStart();
  const roles = snap.roles.slice().sort((a, b) => a.order - b.order);
  return (
    <Sheet open onClose={close} title="Edit item">
      <div className="form">
        <label>
          Title
          <input id="ed-title" value={item.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
        <div className="grid2">
          <label>
            List
            <select id="ed-status" value={item.status} onChange={(e) => set({ status: e.target.value as ItemStatus, completedAt: e.target.value === 'done' ? toISODate() : null })}>
              {Object.entries(STATUS_LABEL).map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label>
            Context
            <select id="ed-context" value={item.context ?? ''} onChange={(e) => set({ context: (e.target.value || null) as Item['context'] })}>
              <option value="">None</option>
              {CONTEXTS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Project
            <select id="ed-project" value={item.projectId ?? ''} onChange={(e) => set({ projectId: e.target.value || null })}>
              <option value="">None</option>
              {snap.projects
                .filter((p) => p.status !== 'done' || p.id === item.projectId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Role
            <select id="ed-role" value={item.roleId ?? ''} onChange={(e) => set({ roleId: e.target.value || null })}>
              <option value="">{item.projectId ? 'From project' : 'None'}</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Energy
            <select id="ed-energy" value={item.energy ?? ''} onChange={(e) => set({ energy: (e.target.value || null) as Energy | null })}>
              <option value="">Any</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <label>
            Minutes
            <input id="ed-min" type="number" min={1} inputMode="numeric" value={item.minutes ?? ''} onChange={(e) => set({ minutes: e.target.value ? Number(e.target.value) : null })} />
          </label>
          <label>
            Due
            <input id="ed-due" type="date" value={item.due ?? ''} onChange={(e) => set({ due: e.target.value || null })} />
          </label>
          <label>
            Hide until
            <input id="ed-defer" type="date" value={item.deferUntil ?? ''} onChange={(e) => set({ deferUntil: e.target.value || null })} />
          </label>
          {item.status === 'waiting' && (
            <label>
              Waiting on
              <input id="ed-wait" value={item.waitingOn} onChange={(e) => set({ waitingOn: e.target.value })} />
            </label>
          )}
          <label>
            Quadrant
            <select id="ed-q" value={item.quadrant ?? ''} onChange={(e) => set({ quadrant: (Number(e.target.value) || null) as Quadrant | null })}>
              <option value="">Automatic (Q{quadrantOf({ ...item, quadrant: null }, snap)})</option>
              {([1, 2, 3, 4] as Quadrant[]).map((q) => (
                <option key={q} value={q}>
                  Q{q} · {QUADRANTS[q].name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="toggles">
          <label className="toggle">
            <input id="ed-rock" type="checkbox" checked={item.bigRockWeek === wk} onChange={(e) => set({ bigRockWeek: e.target.checked ? wk : null })} />
            Big rock this week
          </label>
          <label className="toggle">
            <input id="ed-today" type="checkbox" checked={item.today === toISODate()} onChange={(e) => set({ today: e.target.checked ? toISODate() : null })} />
            Do today
          </label>
        </div>
        <label>
          Notes
          <textarea id="ed-notes" rows={3} value={item.notes} onChange={(e) => set({ notes: e.target.value })} />
        </label>
        <div className="sheet-foot">
          <button
            className="ghost danger"
            onClick={() => {
              checkpoint();
              remove('items', item.id);
              close();
              toast('Item deleted', undo);
            }}
          >
            Delete
          </button>
          <button className="primary" onClick={close}>
            Done
          </button>
        </div>
      </div>
    </Sheet>
  );
}
