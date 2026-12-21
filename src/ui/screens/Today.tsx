// Today (Engage): the daily ritual. A 2-minute morning setup, a shortlist
// that respects big rocks first, and a 1-minute evening shutdown.
import { useState } from 'react';
import { formatDay, weekStart } from '../../core/dates';
import { dayStreak, isNextAction, nudges, q2Share, reviewStreak, shortlist } from '../../core/rules';
import { CONTEXTS, type Context, type Energy } from '../../core/types';
import { setSetting, update } from '../../client/store';
import { Chip, Empty, ItemRow, Meter, Seg, Sheet, Tip } from '../components';
import { celebrate, go, useSettings, useSnap, useToday, type Route } from '../hooks';

export function Today() {
  const snap = useSnap();
  const s = useSettings();
  const t = useToday();
  const wk = weekStart(t);
  const [shutdown, setShutdown] = useState(false);
  const filter = { context: s.todayContext, energy: s.todayEnergy, minutes: s.todayMinutes, sphere: s.sphere };
  const list = shortlist(snap, filter, t);
  const picked = snap.items.filter((i) => i.today === t && i.status !== 'trash');
  const rockItems = snap.items.filter((i) => i.bigRockWeek === wk && i.status !== 'trash');
  const rockProjects = snap.projects.filter((p) => p.bigRockWeek === wk);
  const q2 = q2Share(snap, wk);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const morningDone = s.morningDone === t;
  const doneToday = snap.items.filter((i) => i.completedAt === t && i.status === 'done');
  const inbox = snap.items.filter((i) => i.status === 'inbox').length;
  const ns = nudges(snap, s, t);
  const streak = dayStreak(s.shutdowns, t);
  const rStreak = reviewStreak(snap.reviews, t);

  return (
    <div className="screen today">
      <header className="today-head">
        <div>
          <p className="date">{formatDay(t, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1>{greet}</h1>
        </div>
        <div className="streaks">
          <div title="Evening shutdowns in a row">
            <strong>{streak}</strong>
            <span>day streak</span>
          </div>
          <div title="Weekly reviews in a row">
            <strong>{rStreak}</strong>
            <span>review streak</span>
          </div>
          <div title="Items completed today">
            <strong>{doneToday.length}</strong>
            <span>done today</span>
          </div>
        </div>
      </header>

      {ns.length > 0 && (
        <ul className="nudges">
          {ns.map((n) => (
            <li key={n.id}>
              <button onClick={() => go(n.to as Route)}>{n.text}</button>
            </li>
          ))}
        </ul>
      )}

      {!morningDone ? (
        <Morning />
      ) : (
        <>
          <section className="filters" aria-label="What fits right now">
            <label>
              Where are you?
              <select id="t-ctx" value={s.todayContext} onChange={(e) => setSetting('todayContext', e.target.value as Context | 'any')}>
                <option value="any">Anywhere</option>
                {CONTEXTS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Time available
              <select id="t-min" value={s.todayMinutes} onChange={(e) => setSetting('todayMinutes', Number(e.target.value))}>
                {[5, 15, 30, 60, 120, 480].map((m) => (
                  <option key={m} value={m}>
                    {m < 60 ? `${m} min` : `${m / 60} h`}
                  </option>
                ))}
              </select>
            </label>
            <div className="field">
              <span>Energy</span>
              <Seg<Energy>
                label="Energy"
                value={s.todayEnergy}
                onChange={(v) => setSetting('todayEnergy', v)}
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                ]}
              />
            </div>
          </section>

          <div className="today-grid">
            <section>
              {(rockItems.length > 0 || rockProjects.length > 0) && (
                <>
                  <h2 className="sec">This week's big rocks</h2>
                  <ul className="rocks">
                    {rockProjects.map((p) => (
                      <li key={p.id} className="rock">
                        <span className="rock-dot" aria-hidden />
                        <button className="link" onClick={() => go('projects')}>
                          {p.title}
                        </button>
                        <Chip>{snap.roles.find((r) => r.id === p.roleId)?.title ?? 'No role'}</Chip>
                      </li>
                    ))}
                  </ul>
                  {rockItems.length > 0 && (
                    <ul className="list">
                      {rockItems.map((i) => (
                        <ItemRow key={i.id} item={i} />
                      ))}
                    </ul>
                  )}
                </>
              )}
              {picked.length > 0 && (
                <>
                  <h2 className="sec">Picked for today</h2>
                  <ul className="list">
                    {picked.map((i) => (
                      <ItemRow key={i.id} item={i} />
                    ))}
                  </ul>
                </>
              )}
              <h2 className="sec">What fits right now</h2>
              {list.filter((i) => i.today !== t && i.bigRockWeek !== wk).length ? (
                <ul className="list">
                  {list
                    .filter((i) => i.today !== t && i.bigRockWeek !== wk)
                    .slice(0, 12)
                    .map((i) => (
                      <ItemRow key={i.id} item={i} />
                    ))}
                </ul>
              ) : (
                <Empty title="Nothing fits these filters">Try more time, more energy, or anywhere.</Empty>
              )}
            </section>
            <aside className="today-side">
              <Meter label="Quadrant II this week" value={q2.share} target={s.q2Target} />
              <p className="hint">
                {q2.total ? `${q2.q2} of ${q2.total} things you finished this week were important but not urgent.` : 'Finish a few things and your Quadrant II share shows here.'}
              </p>
              {inbox > 0 && (
                <button className="card-btn" onClick={() => go('clarify')}>
                  <strong>{inbox}</strong> in your inbox. Clarify them
                </button>
              )}
              <button className="card-btn" onClick={() => setShutdown(true)}>
                {s.shutdownDone === t ? 'Shutdown done for today' : 'Evening shutdown (1 min)'}
              </button>
            </aside>
          </div>
        </>
      )}
      <Shutdown open={shutdown} onClose={() => setShutdown(false)} />
      <Tip id="today" term="Engage, the four criteria">
        GTD picks what to do by context, time available, energy, then priority. Big rocks and today's picks come first, so the important work is never buried.
      </Tip>
    </div>
  );
}

/** Morning setup: where am I, how much energy, which three things matter today. */
function Morning() {
  const snap = useSnap();
  const s = useSettings();
  const t = useToday();
  const candidates = shortlist(snap, { context: 'any', energy: 'high', minutes: 9999, sphere: s.sphere }, t).slice(0, 10);
  const picked = snap.items.filter((i) => i.today === t);
  return (
    <section className="morning">
      <h2>Set up your day</h2>
      <p className="sub">Two minutes. Pick up to three things that would make today a win. Big rocks are marked.</p>
      <ul className="pick-list">
        {candidates.map((i) => {
          const on = i.today === t;
          return (
            <li key={i.id}>
              <button
                className={`pick ${on ? 'on' : ''}`}
                aria-pressed={on}
                disabled={!on && picked.length >= 3}
                onClick={() => update('items', i.id, { today: on ? null : t })}
              >
                <span className="pick-box" aria-hidden />
                <span>{i.title}</span>
                {i.bigRockWeek === weekStart(t) && <Chip tone="rock">Big rock</Chip>}
                {i.due && <Chip>Due {formatDay(i.due)}</Chip>}
              </button>
            </li>
          );
        })}
        {!candidates.length && <Empty title="No next actions yet">Capture and clarify a few things first.</Empty>}
      </ul>
      <div className="morning-foot">
        <span>{picked.length} of 3 picked</span>
        <button className="primary" onClick={() => setSetting('morningDone', t)}>
          Start the day
        </button>
      </div>
    </section>
  );
}

/** Evening shutdown: close the loops, so tonight is actually off. */
function Shutdown({ open, onClose }: { open: boolean; onClose: () => void }) {
  const snap = useSnap();
  const s = useSettings();
  const t = useToday();
  const done = snap.items.filter((i) => i.completedAt === t && i.status === 'done');
  const leftover = snap.items.filter((i) => i.today === t && i.status !== 'done' && i.status !== 'trash');
  const inbox = snap.items.filter((i) => i.status === 'inbox').length;
  const nextCount = snap.items.filter((i) => isNextAction(i, t)).length;
  return (
    <Sheet open={open} onClose={onClose} title="Evening shutdown">
      <ol className="shutdown">
        <li>
          <strong>You finished {done.length} thing{done.length === 1 ? '' : 's'} today.</strong>
          {done.length > 0 && <p>{done.map((i) => i.title).join(' · ')}</p>}
        </li>
        <li>
          <strong>{leftover.length ? `${leftover.length} of today's picks are still open.` : 'All of today\'s picks are done.'}</strong>
          {leftover.length > 0 && (
            <p>
              They stay on your next actions list.{' '}
              <button className="link" onClick={() => leftover.forEach((i) => update('items', i.id, { today: null }))}>
                Clear them from today
              </button>
            </p>
          )}
        </li>
        <li>
          <strong>{inbox ? `${inbox} item${inbox === 1 ? '' : 's'} in your inbox.` : 'Inbox is empty.'}</strong>
          <p>{inbox ? 'They are safe there. Clarify them tomorrow or now.' : 'Nothing is waiting to be decided.'}</p>
        </li>
        <li>
          <strong>Anything still on your mind?</strong>
          <p>Press N to capture it. Then it is in the system, not in your head.</p>
        </li>
      </ol>
      <p className="hint">{nextCount} next actions are ready for tomorrow.</p>
      <div className="sheet-foot">
        <button
          className="primary"
          onClick={() => {
            if (!s.shutdowns.includes(t)) setSetting('shutdowns', [...s.shutdowns.slice(-60), t]);
            setSetting('shutdownDone', t);
            onClose();
            celebrate('Shutdown complete', `${dayStreak([...s.shutdowns, t], t)} day streak. Everything is captured. Enjoy your evening.`);
          }}
        >
          Shut down for today
        </button>
      </div>
    </Sheet>
  );
}
