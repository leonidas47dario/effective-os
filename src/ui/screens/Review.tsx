// Weekly Review: the heartbeat. A guided walk through GTD's review, then
// Covey's weekly planning, about an hour. Each step opens its list in place.
import { useEffect, useState } from 'react';
import { addDays, toISODate, weekStart } from '../../core/dates';
import { newReview } from '../../core/factory';
import { PHASES, REVIEW_STEPS, type ReviewPanel } from '../../core/review';
import { isNextAction, projectHealth, q2Share, reviewStreak } from '../../core/rules';
import { create } from '../../client/store';
import { Empty, Header, ItemRow, Meter, Tip } from '../components';
import { celebrate, go, toast, useSettings, useSnap, useToday } from '../hooks';
import { Clarify } from './Clarify';
import { GoalsList, Mission } from './Compass';
import { RocksPlanner } from './Plan';
import { CaptureField } from '../Capture';
import { activeHabits, completionRate, currentVersion, habitStreak, overallTrend, shouldStepUp } from '../../core/habits';
import { update } from '../../client/store';
import { Dots, Trend } from './Habits';

const SESSION_KEY = 'effective-os:review';

function loadSession(): { step: number; started: number; week: string } | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
    return s && s.week === weekStart() ? s : null;
  } catch {
    return null;
  }
}

export function Review() {
  const snap = useSnap();
  const t = useToday();
  const first = snap.reviews.length === 0;
  const [session, setSession] = useState(loadSession);
  const [explain, setExplain] = useState(first);
  const [skipBlock, setSkipBlock] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    const i = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(i);
  }, []);
  useEffect(() => {
    try {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
  }, [session]);

  const doneThisWeek = snap.reviews.find((r) => weekStart(r.date) === weekStart(t));

  if (!session) {
    return (
      <div className="screen narrow">
        <Header title="Weekly review" sub="About an hour. Get clear, get current, get creative, then plan the week." />
        <Tip id="review" term="The weekly review">
          David Allen calls it the critical success factor of GTD. It is also where Covey plans the week, so the plan sits on a clean, current system.
        </Tip>
        <ol className="phases">
          {PHASES.map((p, i) => (
            <li key={p.name}>
              <strong>{p.name}</strong>
              <span>
                {REVIEW_STEPS.filter((s) => s.phase === i).length} steps · about {p.minutes} min · {p.source}
              </span>
            </li>
          ))}
        </ol>
        {doneThisWeek && <p className="hint">You already reviewed this week. Running it again is fine.</p>}
        <button className="primary big" onClick={() => setSession({ step: 0, started: Date.now(), week: weekStart(t) })}>
          {first ? 'Start your first review (guided)' : 'Start the review'}
        </button>
      </div>
    );
  }

  const step = REVIEW_STEPS[session.step];
  const inbox = snap.items.filter((i) => i.status === 'inbox').length;
  const blocked = !!step.needsEmptyInbox && inbox > 0 && !skipBlock;
  const minutes = Math.round((Date.now() - session.started) / 60000);
  const pct = Math.round((session.step / REVIEW_STEPS.length) * 100);

  const finish = () => {
    const share = q2Share(snap, addDays(weekStart(t), -7)).share;
    create('reviews', newReview({ date: toISODate(), minutes, q2Share: share }));
    setSession(null);
    const streak = reviewStreak([...snap.reviews, newReview({ date: toISODate() })], t);
    const inviteMission = snap.reviews.length + 1 >= 2 && !snap.compass.some((c) => c.kind === 'mission' && c.text);
    const inviteHabit = !snap.habits.length;
    celebrate(
      'Review complete',
      `${streak} week streak, in ${minutes} minutes. Your system is current and your week is planned.${inviteMission ? ' Next: try drafting your mission statement in Compass.' : inviteHabit ? ' Next: your first habit is waiting on Today.' : ''}`,
    );
    go(inviteMission ? 'compass' : 'today');
  };

  return (
    <div className="screen review">
      <div className="review-top">
        <div className="review-phases" aria-label="Review progress">
          {PHASES.map((p, i) => (
            <span key={p.name} className={i < step.phase ? 'past' : i === step.phase ? 'now' : ''}>
              {p.name}
            </span>
          ))}
        </div>
        <div className="bar">
          <div className="fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="review-meta">
          <span>
            Step {session.step + 1} of {REVIEW_STEPS.length}
          </span>
          <span>{minutes} min</span>
          <label className="toggle small">
            <input id="rv-explain" type="checkbox" checked={explain} onChange={(e) => setExplain(e.target.checked)} />
            Explain each step
          </label>
        </div>
      </div>

      {step.phase === 3 && <MissionBanner />}

      <section className="review-step">
        <p className="phase-name">{PHASES[step.phase].name}</p>
        <h1>{step.title}</h1>
        <p className="how">{step.how}</p>
        {explain && <p className="why">{step.why}</p>}
        {blocked ? (
          <div className="block">
            <p>
              Your inbox still has {inbox} item{inbox > 1 ? 's' : ''}. Planning works best on a clean system.
            </p>
            <div className="row-actions">
              <button className="primary" onClick={() => setSession({ ...session, step: REVIEW_STEPS.findIndex((s) => s.id === 'inbox') })}>
                Go back and clarify
              </button>
              <button className="ghost" onClick={() => setSkipBlock(true)}>
                Skip anyway
              </button>
            </div>
          </div>
        ) : (
          <Panel panel={step.panel} />
        )}
      </section>

      <div className="review-nav">
        <button className="ghost" disabled={session.step === 0} onClick={() => setSession({ ...session, step: session.step - 1 })}>
          Back
        </button>
        <button className="ghost" onClick={() => setSession(null)}>
          Pause
        </button>
        {session.step < REVIEW_STEPS.length - 1 ? (
          <button className="primary" disabled={blocked} onClick={() => setSession({ ...session, step: session.step + 1 })}>
            Next step
          </button>
        ) : (
          <button className="primary" onClick={finish}>
            Finish review
          </button>
        )}
      </div>
    </div>
  );
}

function MissionBanner() {
  const snap = useSnap();
  const m = snap.compass.find((c) => c.kind === 'mission')?.text;
  if (!m) return null;
  return <blockquote className="mission-banner">{m}</blockquote>;
}

function Panel({ panel }: { panel: ReviewPanel }) {
  const snap = useSnap();
  const s = useSettings();
  const t = useToday();
  switch (panel) {
    case 'capture':
      return (
        <div className="panel">
          <CaptureField id="review-capture" placeholder="Capture anything, one line at a time" />
          <p className="hint">{snap.items.filter((i) => i.status === 'inbox').length} in the inbox. You will clarify them in the next steps.</p>
        </div>
      );
    case 'inbox':
      return (
        <div className="panel">
          <Clarify />
        </div>
      );
    case 'next': {
      const list = snap.items.filter((i) => isNextAction(i, t));
      return <PanelList items={list} empty="No next actions." />;
    }
    case 'waiting':
      return <PanelList items={snap.items.filter((i) => i.status === 'waiting')} empty="Not waiting on anyone." />;
    case 'someday':
      return <PanelList items={snap.items.filter((i) => i.status === 'someday')} empty="No someday ideas." check={false} />;
    case 'projects': {
      const ps = snap.projects.filter((p) => p.status === 'active');
      return (
        <div className="panel">
          <ul className="list">
            {ps.map((p) => {
              const h = projectHealth(p, snap.items, t);
              return (
                <li key={p.id} className="row">
                  <span className={`dot ${h.noNextAction ? 'bad' : 'ok'}`} aria-hidden />
                  <span className="row-main static">
                    <span className="row-title">{p.title}</span>
                    <span className="row-meta">{h.noNextAction ? 'Needs a next action' : `${h.nextActions} next action${h.nextActions > 1 ? 's' : ''}`}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <button className="ghost small" onClick={() => go('projects')}>
            Open Projects to add actions
          </button>
        </div>
      );
    }
    case 'compass':
      return (
        <div className="panel">
          <Mission />
          <ul className="role-mini">
            {snap.roles.map((r) => (
              <li key={r.id}>
                <strong>{r.title}</strong> {r.purpose}
              </li>
            ))}
          </ul>
        </div>
      );
    case 'goals':
      return (
        <div className="panel">
          {snap.roles.map((r) => (
            <div key={r.id}>
              <h3 className="sec">{r.title}</h3>
              <GoalsList roleId={r.id} goals={snap.goals.filter((g) => g.roleId === r.id && g.status === 'active')} />
            </div>
          ))}
        </div>
      );
    case 'plan':
      return (
        <div className="panel">
          <RocksPlanner />
        </div>
      );
    case 'q2': {
      const last = q2Share(snap, addDays(weekStart(t), -7));
      const now = q2Share(snap, weekStart(t));
      return (
        <div className="panel">
          <Meter label="Last week" value={last.share} target={s.q2Target} />
          <Meter label="This week so far" value={now.share} target={s.q2Target} />
          <p className="hint">Target {Math.round(s.q2Target * 100)}%. Big rocks and goal-linked projects count as Quadrant II.</p>
        </div>
      );
    }
    case 'habits':
      return <Scorecard />;
    default:
      return null;
  }
}

function Scorecard() {
  const snap = useSnap();
  const t = useToday();
  const hs = activeHabits(snap.habits);
  if (!hs.length) return <Empty title="No habits yet">Once the GTD basics feel easy, add one small habit from the Habits screen.</Empty>;
  return (
    <div className="panel">
      <div className="trend-card">
        <span className="hint">Average completion, last 12 weeks</span>
        <Trend values={overallTrend(hs, t)} label="Average completion by week" />
      </div>
      <ul className="scorecard">
        {hs.map((h) => {
          const rate = completionRate(h, addDays(t, -7), addDays(t, -1));
          const st = habitStreak(h, t);
          const verdict = rate === null ? '' : rate >= 0.8 ? 'On track' : rate >= 0.5 ? 'Wobbling' : 'Slipping';
          return (
            <li key={h.id}>
              <div className="sc-top">
                <strong>{currentVersion(h)}</strong>
                <span className="hint">
                  {rate === null ? 'New this week' : `${Math.round(rate * 100)}% in the last 7 days · ${verdict}`} · {st.streak} day streak
                </span>
              </div>
              <Dots h={h} days={14} />
              <div className="row-actions">
                <button className="small" onClick={() => toast(`Keeping: ${currentVersion(h)}`)}>
                  Keep
                </button>
                <button className="small" disabled={h.level === 'two_minute'} onClick={() => update('habits', h.id, { level: 'two_minute' })}>
                  Shrink to two minutes
                </button>
                <button className={`small ${shouldStepUp(h, t) ? 'primary' : ''}`} disabled={h.level === 'full' || !h.full} onClick={() => update('habits', h.id, { level: 'full' })}>
                  Step up
                </button>
                <button className="small ghost danger" onClick={() => update('habits', h.id, { status: 'retired' })}>
                  Retire
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PanelList({ items, empty, check = true }: { items: import('../../core/types').Item[]; empty: string; check?: boolean }) {
  if (!items.length) return <Empty title={empty} />;
  return (
    <div className="panel">
      <ul className="list">
        {items.map((i) => (
          <ItemRow key={i.id} item={i} showCheck={check} />
        ))}
      </ul>
    </div>
  );
}
