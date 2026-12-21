// Habits: Atomic Habits' four laws. Routines are stacks of habits with a cue
// (obvious), an optional pairing (attractive), a two-minute version (easy)
// and a dot tracker with never-miss-twice streaks (satisfying).
import { useState } from 'react';
import { addDays, formatDay, toISODate } from '../../core/dates';
import {
  activeHabits,
  completionRate,
  currentVersion,
  doneOn,
  habitStreak,
  intention,
  isDueOn,
  overallTrend,
  routineHabits,
  shouldStepUp,
  toggleLog,
} from '../../core/habits';
import { newHabit, newRoutine } from '../../core/factory';
import type { Habit, HabitFrequency, HabitLevel, Routine } from '../../core/types';
import { checkpoint, create, remove, undo, update } from '../../client/store';
import { Chip, Empty, Header, Seg, Sheet, Tip } from '../components';
import { toast, useSnap, useToday } from '../hooks';

// ---- Shared pieces --------------------------------------------------------

export function checkIn(h: Habit, roleIdentity?: string) {
  const t = toISODate();
  const was = doneOn(h, t);
  update('habits', h.id, { log: toggleLog(h, t) });
  if (!was) {
    try {
      navigator.vibrate?.(8);
    } catch {
      /* not supported */
    }
    toast(roleIdentity ? `+1 vote: ${roleIdentity}` : `Done: ${currentVersion(h)}`);
  }
}

export function HabitCheck({ h, label }: { h: Habit; label?: string }) {
  const snap = useSnap();
  const t = useToday();
  const done = doneOn(h, t);
  const [pop, setPop] = useState(false);
  const role = snap.roles.find((r) => r.id === h.roleId);
  return (
    <button
      className={`hcheck ${done ? 'done' : ''} ${pop ? 'pop' : ''}`}
      aria-pressed={done}
      onClick={() => {
        setPop(true);
        setTimeout(() => setPop(false), 300);
        checkIn(h, role?.identity);
      }}
    >
      <span className="hcheck-box" aria-hidden>
        <svg viewBox="0 0 20 20">
          <path d="M5 10.5l3.2 3L15 7" />
        </svg>
      </span>
      <span>{label ?? currentVersion(h)}</span>
    </button>
  );
}

/** Last 28 days: filled = done, ring = missed due day, faint = not due. */
export function Dots({ h, days = 28 }: { h: Habit; days?: number }) {
  const t = useToday();
  const start = h.createdAt.slice(0, 10);
  const cells = Array.from({ length: days }, (_, i) => addDays(t, i - days + 1));
  return (
    <div className="dots" role="img" aria-label={`${cells.filter((d) => doneOn(h, d)).length} of the last ${days} days done`}>
      {cells.map((d) => {
        const before = d < start && !doneOn(h, d);
        const cls = doneOn(h, d) ? 'on' : before || !isDueOn(h, d) ? 'off' : d === t ? 'today' : 'miss';
        return <span key={d} className={`dot-c ${cls}`} title={`${formatDay(d)}${doneOn(h, d) ? ': done' : ''}`} />;
      })}
    </div>
  );
}

/** 12-week completion trend as small bars. */
export function Trend({ values, label }: { values: (number | null)[]; label: string }) {
  return (
    <div className="trend" role="img" aria-label={`${label}: ${values.map((v) => (v === null ? 'none' : Math.round(v * 100) + '%')).join(', ')}`}>
      {values.map((v, i) => (
        <span key={i} className={v === null ? 'none' : ''} style={{ height: `${v === null ? 4 : Math.max(6, v * 100)}%` }} />
      ))}
    </div>
  );
}

// ---- Screen ---------------------------------------------------------------

export function Habits() {
  const snap = useSnap();
  const t = useToday();
  const [editing, setEditing] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [routineEdit, setRoutineEdit] = useState<string | null>(null);
  const routines = snap.routines.slice().sort((a, b) => (a.start || '99').localeCompare(b.start || '99') || a.order - b.order);
  const active = activeHabits(snap.habits);
  const trend = overallTrend(active, t);
  const groups: (Routine | null)[] = [...routines, null];
  const retired = snap.habits.filter((h) => h.status === 'retired');

  return (
    <div className="screen">
      <Header title="Habits" sub="Small routines that run on their own. Every check-off is a vote for who you want to be.">
        <button className="ghost" onClick={() => setRoutineEdit(create('routines', newRoutine({ title: 'New routine', order: routines.length })).id)}>
          New routine
        </button>
        <button className="primary" onClick={() => setNewOpen(true)}>
          New habit
        </button>
      </Header>
      <Tip id="habits" term="Atomic Habits: the four laws">
        Make it obvious (a cue), attractive (pair it with something you enjoy), easy (start with a two-minute version) and satisfying (a dot for every day). Missing once is an accident; never miss twice.
      </Tip>

      {active.length > 0 && (
        <section className="trend-card">
          <div>
            <h2 className="sec">Last 12 weeks</h2>
            <p className="hint">Habits compound slowly: results lag effort for weeks before they show. Keep the dots coming.</p>
          </div>
          <Trend values={trend} label="Average completion by week" />
        </section>
      )}

      {active.length === 0 && !routines.length ? (
        <Empty title="No habits yet">Start with one tiny habit stacked onto something you already do every day.</Empty>
      ) : (
        groups.map((r) => {
          const hs = routineHabits(r, snap.habits);
          if (!r && !hs.length) return null;
          return (
            <section key={r?.id ?? 'none'} className="routine">
              <header className="routine-head">
                <div>
                  <h2>{r ? r.title : 'Not in a routine'}</h2>
                  {r && (
                    <p className="hint">
                      {[r.start && `Around ${r.start}`, r.anchor].filter(Boolean).join(' · ') || 'Add an anchor cue to start this stack'}
                    </p>
                  )}
                </div>
                {r && (
                  <button className="ghost small" onClick={() => setRoutineEdit(r.id)}>
                    Edit
                  </button>
                )}
              </header>
              <ol className="stack">
                {hs.map((h, i) => (
                  <HabitCard key={h.id} h={h} prev={i > 0 ? hs[i - 1] : null} routine={r} onEdit={() => setEditing(h.id)} />
                ))}
                {!hs.length && <li className="hint">No habits in this routine yet.</li>}
              </ol>
            </section>
          );
        })
      )}

      {retired.length > 0 && (
        <details className="retired">
          <summary>Retired habits ({retired.length})</summary>
          <ul>
            {retired.map((h) => (
              <li key={h.id}>
                {h.title}{' '}
                <button className="ghost tiny" onClick={() => update('habits', h.id, { status: 'active' })}>
                  Bring back
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <HabitEditor id={editing} onClose={() => setEditing(null)} />
      <NewHabit open={newOpen} onClose={() => setNewOpen(false)} />
      <RoutineEditor id={routineEdit} onClose={() => setRoutineEdit(null)} />
    </div>
  );
}

function HabitCard({ h, prev, routine, onEdit }: { h: Habit; prev: Habit | null; routine: Routine | null; onEdit: () => void }) {
  const t = useToday();
  const snap = useSnap();
  const s = habitStreak(h, t);
  const rate = completionRate(h, addDays(t, -28), addDays(t, -1));
  const role = snap.roles.find((r) => r.id === h.roleId);
  const goal = snap.goals.find((g) => g.id === h.goalId);
  return (
    <li className="hcard">
      <div className="hcard-top">
        <HabitCheck h={h} />
        <button className="ghost small" onClick={onEdit} aria-label={`Edit ${h.title}`}>
          Edit
        </button>
      </div>
      <p className="intention">{intention(h, routine, prev)}</p>
      <div className="row-meta">
        <Chip tone={s.streak ? 'q2' : ''}>{s.streak} day streak</Chip>
        {s.missedLast && <Chip tone="rock">Missed once. Get back on track today</Chip>}
        {rate !== null && <Chip>{Math.round(rate * 100)}% in 4 weeks</Chip>}
        <Chip>{h.level === 'full' ? 'Full version' : 'Two-minute version'}</Chip>
        {h.pairWith && <Chip tone="rock">Pair with: {h.pairWith}</Chip>}
        {role && <span className="row-proj">{role.title}</span>}
        {goal && <span className="row-proj">· {goal.title}</span>}
      </div>
      <Dots h={h} />
      {shouldStepUp(h, t) && (
        <div className="stepup">
          <span>Two weeks at 80% or better. Ready to step up to "{h.full}"?</span>
          <button className="small primary" onClick={() => (update('habits', h.id, { level: 'full' }), toast('Stepped up to the full version'))}>
            Step up
          </button>
        </div>
      )}
    </li>
  );
}

// ---- Editors --------------------------------------------------------------

export function HabitEditor({ id, onClose }: { id: string | null; onClose: () => void }) {
  const snap = useSnap();
  const h = snap.habits.find((x) => x.id === id);
  if (!h) return null;
  const set = (p: Partial<Habit>) => update('habits', h.id, p);
  const siblings = routineHabits(snap.routines.find((r) => r.id === h.routineId) ?? null, snap.habits).filter((x) => x.id !== h.id);
  return (
    <Sheet open onClose={onClose} title="Edit habit">
      <div className="form">
        <label>
          Name
          <input id="he-title" value={h.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
        <div className="grid2">
          <label>
            Two-minute version
            <input id="he-two" value={h.twoMinute} onChange={(e) => set({ twoMinute: e.target.value })} />
          </label>
          <label>
            Full version
            <input id="he-full" value={h.full} onChange={(e) => set({ full: e.target.value })} />
          </label>
        </div>
        <div className="field">
          <span>Doing now</span>
          <Seg<HabitLevel>
            label="Level"
            value={h.level}
            onChange={(v) => set({ level: v })}
            options={[
              { value: 'two_minute', label: 'Two-minute version' },
              { value: 'full', label: 'Full version' },
            ]}
          />
        </div>
        <RoutineFields h={h} set={set} siblings={siblings} />
        <div className="sheet-foot">
          <div className="row-actions">
            <button className="ghost danger" onClick={() => (set({ status: 'retired' }), onClose(), toast('Habit retired'))}>
              Retire
            </button>
            <button
              className="ghost danger"
              onClick={() => {
                checkpoint();
                remove('habits', h.id);
                onClose();
                toast('Habit deleted', undo);
              }}
            >
              Delete
            </button>
          </div>
          <button className="primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Sheet>
  );
}

function RoutineFields({ h, set, siblings }: { h: Habit; set: (p: Partial<Habit>) => void; siblings: Habit[] }) {
  const snap = useSnap();
  return (
    <>
      <div className="grid2">
        <label>
          Routine
          <select
            id="hf-routine"
            value={h.routineId ?? ''}
            onChange={(e) => {
              const rid = e.target.value || null;
              const count = snap.habits.filter((x) => x.routineId === rid && x.id !== h.id && x.status === 'active').length;
              set({ routineId: rid, order: count });
            }}
          >
            <option value="">None</option>
            {snap.routines.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        </label>
        {h.routineId && (
          <label>
            Stack it
            <select id="hf-after" value={h.order} onChange={(e) => {
              const pos = Number(e.target.value);
              const ordered = [...siblings];
              ordered.splice(pos, 0, h);
              ordered.forEach((x, i) => x.order !== i && update('habits', x.id, { order: i }));
            }}>
              <option value={0}>First in the routine</option>
              {siblings.map((x, i) => (
                <option key={x.id} value={i + 1}>
                  After: {currentVersion(x)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Cue time
          <input id="hf-time" type="time" value={h.cueTime} onChange={(e) => set({ cueTime: e.target.value })} />
        </label>
        <label>
          Cue place
          <input id="hf-place" placeholder="e.g. at my desk" value={h.cuePlace} onChange={(e) => set({ cuePlace: e.target.value })} />
        </label>
        <label>
          Pair it with (optional)
          <input id="hf-pair" placeholder="e.g. my favourite podcast" value={h.pairWith} onChange={(e) => set({ pairWith: e.target.value })} />
        </label>
        <label>
          How often
          <select id="hf-freq" value={h.frequency} onChange={(e) => set({ frequency: e.target.value as HabitFrequency })}>
            <option value="daily">Every day</option>
            <option value="weekdays">Weekdays</option>
          </select>
        </label>
        <label>
          Role
          <select id="hf-role" value={h.roleId ?? ''} onChange={(e) => set({ roleId: e.target.value || null })}>
            <option value="">None</option>
            {snap.roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Goal it serves
          <select id="hf-goal" value={h.goalId ?? ''} onChange={(e) => set({ goalId: e.target.value || null })}>
            <option value="">None</option>
            {snap.goals
              .filter((g) => g.status === 'active' && (!h.roleId || g.roleId === h.roleId))
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
          </select>
        </label>
      </div>
    </>
  );
}

/**
 * New habit, guided by the four laws: identity first, then the cue, the
 * stack, the two-minute version, and an optional pairing.
 */
export function NewHabit({ open, onClose, first = false }: { open: boolean; onClose: () => void; first?: boolean }) {
  const snap = useSnap();
  const [d, setD] = useState({ title: '', roleId: '', identity: '', routineId: '', after: '', cueTime: '', cuePlace: '', twoMinute: '', full: '', pairWith: '' });
  const role = snap.roles.find((r) => r.id === d.roleId);
  const routineList = d.routineId ? routineHabits(snap.routines.find((r) => r.id === d.routineId) ?? null, snap.habits) : [];
  const set = (p: Partial<typeof d>) => setD({ ...d, ...p });
  const save = () => {
    if (!d.title.trim() && !d.twoMinute.trim()) return;
    if (role && d.identity && d.identity !== role.identity) update('roles', role.id, { identity: d.identity });
    const afterIdx = routineList.findIndex((x) => x.id === d.after);
    const order = d.after ? afterIdx + 1 : routineList.length;
    routineList.forEach((x, i) => i >= order && update('habits', x.id, { order: i + 1 }));
    create(
      'habits',
      newHabit({
        title: d.title.trim() || d.twoMinute.trim(),
        roleId: d.roleId || null,
        routineId: d.routineId || null,
        order,
        cueTime: d.cueTime,
        cuePlace: d.cuePlace,
        twoMinute: d.twoMinute.trim() || d.title.trim(),
        full: d.full.trim(),
        pairWith: d.pairWith.trim(),
      }),
    );
    toast('Habit added. Start with the two-minute version.');
    setD({ title: '', roleId: '', identity: '', routineId: '', after: '', cueTime: '', cuePlace: '', twoMinute: '', full: '', pairWith: '' });
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={first ? 'Your first habit' : 'New habit'}>
      <form className="form" onSubmit={(e) => (e.preventDefault(), save())}>
        {first && <p className="coach">One small habit, stacked onto something you already do. Atomic Habits says: decide who you want to be, then prove it with small wins.</p>}
        <div className="grid2">
          <label>
            Which role is it for?
            <select id="nh-role" value={d.roleId} onChange={(e) => set({ roleId: e.target.value, identity: snap.roles.find((r) => r.id === e.target.value)?.identity ?? '' })}>
              <option value="">None</option>
              {snap.roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Who do you want to be?
            <input id="nh-id" placeholder={`I am ${role ? `a ${role.title.toLowerCase()} who` : 'someone who'}…`} value={d.identity} onChange={(e) => set({ identity: e.target.value })} />
          </label>
        </div>
        <label>
          The habit
          <input id="nh-title" placeholder="e.g. Read every day" value={d.title} onChange={(e) => set({ title: e.target.value })} required />
        </label>
        <div className="grid2">
          <label>
            Two-minute version (start here)
            <input id="nh-two" placeholder="e.g. Read one page" value={d.twoMinute} onChange={(e) => set({ twoMinute: e.target.value })} />
          </label>
          <label>
            Full version (step up later)
            <input id="nh-full" placeholder="e.g. Read for 20 minutes" value={d.full} onChange={(e) => set({ full: e.target.value })} />
          </label>
        </div>
        <fieldset>
          <legend>Make it obvious: when and where?</legend>
          <div className="grid2">
            <label>
              Stack it onto a routine
              <select id="nh-routine" value={d.routineId} onChange={(e) => set({ routineId: e.target.value, after: '' })}>
                <option value="">No routine</option>
                {snap.routines.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>
            {routineList.length > 0 && (
              <label>
                After which habit?
                <select id="nh-after" value={d.after} onChange={(e) => set({ after: e.target.value })}>
                  <option value="">At the end</option>
                  {routineList.map((x) => (
                    <option key={x.id} value={x.id}>
                      After I {currentVersion(x).replace(/^\w/, (c) => c.toLowerCase())}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Time
              <input id="nh-time" type="time" value={d.cueTime} onChange={(e) => set({ cueTime: e.target.value })} />
            </label>
            <label>
              Place
              <input id="nh-place" placeholder="e.g. at the kitchen table" value={d.cuePlace} onChange={(e) => set({ cuePlace: e.target.value })} />
            </label>
          </div>
        </fieldset>
        <label>
          Make it attractive: pair it with (optional)
          <input id="nh-pair" placeholder="e.g. my morning coffee" value={d.pairWith} onChange={(e) => set({ pairWith: e.target.value })} />
        </label>
        <div className="sheet-foot">
          <button type="button" className="ghost" onClick={onClose}>
            {first ? 'Not now' : 'Cancel'}
          </button>
          <button className="primary">Add habit</button>
        </div>
      </form>
    </Sheet>
  );
}

function RoutineEditor({ id, onClose }: { id: string | null; onClose: () => void }) {
  const snap = useSnap();
  const r = snap.routines.find((x) => x.id === id);
  if (!r) return null;
  const set = (p: Partial<Routine>) => update('routines', r.id, p);
  return (
    <Sheet open onClose={onClose} title="Edit routine">
      <div className="form">
        <label>
          Name
          <input id="re-title" value={r.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
        <label>
          Anchor cue: what starts it?
          <input id="re-anchor" placeholder="e.g. After I pour my morning coffee" value={r.anchor} onChange={(e) => set({ anchor: e.target.value })} />
        </label>
        <label>
          Around what time?
          <input id="re-start" type="time" value={r.start} onChange={(e) => set({ start: e.target.value })} />
        </label>
        <div className="sheet-foot">
          <button
            className="ghost danger"
            onClick={() => {
              checkpoint();
              snap.habits.filter((h) => h.routineId === r.id).forEach((h) => update('habits', h.id, { routineId: null }));
              remove('routines', r.id);
              onClose();
              toast('Routine deleted; its habits were kept', undo);
            }}
          >
            Delete routine
          </button>
          <button className="primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Sheet>
  );
}

