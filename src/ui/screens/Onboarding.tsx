// Onboarding: learn the method by doing it on your own stuff, in about 15
// minutes. Ends with an empty head and a planned week. Every step skippable.
import { useEffect, useState } from 'react';
import { newRole } from '../../core/factory';
import { shortlist } from '../../core/rules';
import { CONTEXTS, type Context, type Energy } from '../../core/types';
import { api, create, getState, pull, remove, replaceSnapshot, setMode, setSetting, useStore } from '../../client/store';
import { sampleSnapshot } from '../../client/sample';
import { Chip, ItemRow, Seg } from '../components';
import { celebrate, go, useSettings, useSnap, useToday } from '../hooks';
import { CaptureField } from '../Capture';
import { Clarify } from './Clarify';
import { GoalsList, ROLE_SUGGESTIONS } from './Compass';
import { RocksPlanner } from './Plan';

const STEPS = [
  { key: 'welcome', title: 'Welcome', min: 1, teaches: '' },
  { key: 'sweep', title: 'Mind sweep', min: 3, teaches: 'Capture' },
  { key: 'clarify', title: 'Clarify three', min: 3, teaches: 'Clarify, the 2-minute rule, Organize' },
  { key: 'roles', title: 'Your roles', min: 2, teaches: 'Roles' },
  { key: 'goals', title: 'A goal per role', min: 3, teaches: 'Begin with the end in mind' },
  { key: 'rocks', title: 'Big rocks', min: 2, teaches: 'Put first things first' },
  { key: 'today', title: 'Your first Today', min: 1, teaches: 'Engage' },
] as const;

const SWEEP = [
  { area: 'Work', prompts: 'Deadlines, reports, emails to answer, meetings to prepare, things you promised someone.' },
  { area: 'Projects', prompts: 'Things you have started, or keep meaning to start. Improvements you want to make.' },
  { area: 'People', prompts: 'Calls to return, people to thank, birthdays, things to discuss with your manager or partner.' },
  { area: 'Home and money', prompts: 'Bills, repairs, admin, shopping, subscriptions, taxes.' },
  { area: 'Health and self', prompts: 'Appointments, exercise, sleep, things you want to learn.' },
  { area: 'Someday', prompts: 'Trips, hobbies, big ideas. Anything that pulls at you, even if not now.' },
];

const STEP_KEY = 'effective-os:onboarding-step';

export function Onboarding() {
  const [step, setStepRaw] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(STEP_KEY)) || 0;
    } catch {
      return 0;
    }
  });
  const setStep = (n: number) => {
    setStepRaw(n);
    try {
      localStorage.setItem(STEP_KEY, String(n));
    } catch {
      /* ignore */
    }
    window.scrollTo({ top: 0 });
  };
  const mode = useStore((s) => s.mode);
  const next = () => setStep(step + 1);
  const finish = () => {
    setSetting('onboarded', true);
    try {
      localStorage.removeItem(STEP_KEY);
    } catch {
      /* ignore */
    }
    go('today');
    celebrate('You are set up', 'Your head is clearer and your week has its big rocks. Tomorrow starts with a 2-minute morning setup.');
  };
  const cur = STEPS[step];
  const left = STEPS.slice(step).reduce((n, s) => n + s.min, 0);

  return (
    <div className="onboarding">
      <header className="ob-head">
        <div className="brand">
          <Logo /> Effective OS
        </div>
        {step > 0 && (
          <>
            <ol className="ob-steps" aria-label="Onboarding progress">
              {STEPS.slice(1).map((s, i) => (
                <li key={s.key} className={i + 1 < step ? 'past' : i + 1 === step ? 'now' : ''}>
                  <span>{s.title}</span>
                </li>
              ))}
            </ol>
            <span className="ob-time">About {left} min left</span>
          </>
        )}
      </header>
      <main className="ob-body">
        {cur.teaches && <p className="ob-teaches">You will learn: {cur.teaches}</p>}
        {cur.key === 'welcome' && <Welcome onStart={next} hasMode={!!mode} />}
        {cur.key === 'sweep' && <Sweep />}
        {cur.key === 'clarify' && <ClarifyStep onDone={next} />}
        {cur.key === 'roles' && <Roles />}
        {cur.key === 'goals' && <Goals />}
        {cur.key === 'rocks' && <Rocks />}
        {cur.key === 'today' && <FirstToday />}
      </main>
      {step > 0 && (
        <footer className="ob-foot">
          <button className="ghost" onClick={() => setStep(step - 1)}>
            Back
          </button>
          <button className="ghost" onClick={step === STEPS.length - 1 ? finish : next}>
            Skip this step
          </button>
          {step === STEPS.length - 1 ? (
            <button className="primary" onClick={finish}>
              Finish and start
            </button>
          ) : (
            <button className="primary" onClick={next}>
              Continue
            </button>
          )}
        </footer>
      )}
    </div>
  );
}

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" aria-hidden>
      <circle cx="16" cy="16" r="14" />
      <path d="M16 5v4M16 23v4M5 16h4M23 16h4" />
      <path d="M20.5 11.5l-3 6-6 3 3-6z" />
    </svg>
  );
}

// ---- Step 0: welcome and where your data lives ---------------------------

function Welcome({ onStart, hasMode }: { onStart: () => void; hasMode: boolean }) {
  const [server, setServer] = useState<{ mode: string; connected: boolean; ready: boolean } | null>(null);
  const [pages, setPages] = useState<{ id: string; title: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (__DEMO__) return;
    api('GET', '/session')
      .then(setServer)
      .catch(() => setServer(null));
  }, []);

  const local = (sample: boolean) => {
    if (sample) replaceSnapshot(sampleSnapshot());
    setMode('local');
    onStart();
  };

  const finishSetup = async (rootPageId?: string) => {
    setBusy(true);
    setErr('');
    try {
      if (rootPageId) await api('POST', '/setup', { rootPageId });
      setMode('notion');
      await pull(true);
      onStart();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const connect = async () => {
    if (!server) return;
    if (!server.connected && server.mode === 'oauth') {
      location.href = '/api/auth/notion/start';
      return;
    }
    if (server.ready) return finishSetup();
    setBusy(true);
    try {
      setPages(await api('GET', '/notion/pages'));
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const notionAvailable = !!server && server.mode !== 'unconfigured';
  return (
    <section className="welcome">
      <h1>A calm place for everything you have to do.</h1>
      <p className="lead">GTD runs your day: capture everything, decide what each thing is, do the right next action. The 7 Habits steer your week: roles, goals and big rocks, so the important work comes first.</p>
      <p>In the next 15 minutes you will empty your head, clarify a few things, name your roles and plan this week. No theory first. You learn it by doing it.</p>
      {pages ? (
        <div className="card">
          <h3>Which Notion page should hold your data?</h3>
          <p className="hint">The app finds or creates its databases inside it. Pick "Effective OS" if you see it.</p>
          <ul className="page-pick">
            {pages.map((p) => (
              <li key={p.id}>
                <button disabled={busy} onClick={() => finishSetup(p.id)}>
                  {p.title}
                </button>
              </li>
            ))}
            {!pages.length && <li className="hint">No pages shared yet. In Notion, share a page with the integration, then try again.</li>}
          </ul>
        </div>
      ) : (
        <div className="start-options">
          {notionAvailable && (
            <button className="start primary-card" disabled={busy} onClick={connect}>
              <strong>{server!.connected ? 'Continue with Notion' : 'Connect Notion'}</strong>
              <span>Your data lives in Notion and syncs both ways. Add tasks in either place.</span>
            </button>
          )}
          <button className="start" onClick={() => local(true)}>
            <strong>Try with sample data</strong>
            <span>Explore a lived-in system first. Stays in this browser.</span>
          </button>
          <button className="start" onClick={() => local(false)}>
            <strong>{hasMode ? 'Continue with my data' : 'Start fresh on this device'}</strong>
            <span>{notionAvailable ? 'You can connect Notion later.' : 'Saved in this browser.'}</span>
          </button>
        </div>
      )}
      {err && <p className="error">{err}</p>}
      {__DEMO__ && <p className="hint">This is the try-it version: it runs fully in your browser. The deployed app adds Notion sync.</p>}
    </section>
  );
}

// ---- Step 1: mind sweep --------------------------------------------------

function Sweep() {
  const snap = useSnap();
  const [i, setI] = useState(0);
  const [count, setCount] = useState(0);
  const inbox = snap.items.filter((x) => x.status === 'inbox');
  const area = SWEEP[i];
  return (
    <section className="sweep">
      <h1>What has your attention?</h1>
      <p className="lead">Write one thing per line and press Enter. Do not organise, do not judge. Just get it out of your head.</p>
      <div className="sweep-area">
        <Chip tone="q2">
          {i + 1} of {SWEEP.length}
        </Chip>
        <h2>{area.area}</h2>
        <p>{area.prompts}</p>
      </div>
      <CaptureField id="sweep" autoFocus placeholder="e.g. Reply to the auditors about the walkthrough" onCapture={(n) => setCount(count + n)} />
      <div className="sweep-foot">
        <span className="counter" aria-live="polite">
          <strong>{count}</strong> captured · <strong>{inbox.length}</strong> in your inbox
        </span>
        {i < SWEEP.length - 1 ? (
          <button className="small" onClick={() => setI(i + 1)}>
            Next prompt
          </button>
        ) : (
          <span className="hint">That is the sweep. Continue when you are ready.</span>
        )}
      </div>
      {inbox.length > 0 && (
        <ul className="sweep-list">
          {inbox
            .slice()
            .reverse()
            .slice(0, 8)
            .map((x) => (
              <li key={x.id}>{x.title}</li>
            ))}
        </ul>
      )}
    </section>
  );
}

// ---- Step 2: clarify three together --------------------------------------

function ClarifyStep({ onDone }: { onDone: () => void }) {
  const [finished, setFinished] = useState(false);
  const empty = getState().snap.items.every((i) => i.status !== 'inbox');
  return (
    <section>
      <h1>Clarify three items together</h1>
      <p className="lead">For each one, a few questions decide where it goes. Tips explain each step. After three, you can finish the rest alone any time.</p>
      {empty ? (
        <p className="hint">Your inbox is empty. Capture a few things in the mind sweep first, or skip this step.</p>
      ) : (
        <Clarify coach limit={3} onFinish={() => setFinished(true)} />
      )}
      {finished && (
        <div className="card good">
          <p>
            <strong>That is the whole method for the inbox.</strong> The rest can wait in the inbox; clarify them whenever you like.
          </p>
          <button className="primary" onClick={onDone}>
            Continue
          </button>
        </div>
      )}
    </section>
  );
}

// ---- Step 3: roles ---------------------------------------------------------

function Roles() {
  const snap = useSnap();
  const [custom, setCustom] = useState('');
  const has = (t: string) => snap.roles.some((r) => r.title.toLowerCase() === t.toLowerCase());
  const add = (title: string, sphere: 'work' | 'personal', purpose = '', saw = false) =>
    create('roles', newRole({ title, sphere, purpose, sharpenTheSaw: saw, order: snap.roles.length }));
  return (
    <section>
      <h1>What roles do you play?</h1>
      <p className="lead">Covey plans life by roles: the parts of life you are responsible for. Pick 3 to 7. Each is Work or Personal, which keeps the two apart.</p>
      <div className="role-picks">
        {ROLE_SUGGESTIONS.map((r) => {
          const on = has(r.title);
          return (
            <button
              key={r.title}
              className={`role-pick ${on ? 'on' : ''}`}
              aria-pressed={on}
              onClick={() => {
                if (on) {
                  const role = snap.roles.find((x) => x.title.toLowerCase() === r.title.toLowerCase());
                  if (role) remove('roles', role.id);
                } else add(r.title, r.sphere, r.purpose, r.saw);
              }}
            >
              <strong>{r.title}</strong>
              <span>{r.purpose}</span>
              <Chip tone={r.sphere === 'work' ? 'q2' : 'rock'}>{r.sphere === 'work' ? 'Work' : 'Personal'}</Chip>
            </button>
          );
        })}
      </div>
      <form
        className="inline-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (!custom.trim()) return;
          add(custom.trim(), 'work');
          setCustom('');
        }}
      >
        <input id="ob-role" placeholder="Or name your own role" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Custom role" />
        <button className="small">Add</button>
      </form>
      <p className="hint">
        {snap.roles.length} chosen: {snap.roles.map((r) => r.title).join(', ') || 'none yet'}. Self is the sharpen-the-saw role: renewal for body, mind, heart and spirit.
      </p>
    </section>
  );
}

// ---- Step 4: goals -------------------------------------------------------

function Goals() {
  const snap = useSnap();
  return (
    <section>
      <h1>One goal per role</h1>
      <p className="lead">Begin with the end in mind. Where do you want each role to be in one to three years? One line each; skip any role you are not sure about.</p>
      <div className="goal-steps">
        {snap.roles.map((r) => (
          <div key={r.id} className="card">
            <h3>{r.title}</h3>
            <GoalsList roleId={r.id} goals={snap.goals.filter((g) => g.roleId === r.id && g.status === 'active')} />
          </div>
        ))}
      </div>
      <p className="hint">Later, link projects to goals. A goal with no active project is flagged, so goals turn into this week's work.</p>
    </section>
  );
}

// ---- Step 5: big rocks ---------------------------------------------------

function Rocks() {
  return (
    <section>
      <h1>Choose this week's big rocks</h1>
      <p className="lead">Put first things first. Pick one important thing per role for this week. They go in first and lead your Today list; everything else fits around them.</p>
      <RocksPlanner onePerRole />
    </section>
  );
}

// ---- Step 6: first Today -------------------------------------------------

function FirstToday() {
  const snap = useSnap();
  const s = useSettings();
  const t = useToday();
  const [ctx, setCtx] = useState<Context | 'any'>(s.todayContext);
  const [energy, setEnergy] = useState<Energy>(s.todayEnergy);
  const list = shortlist(snap, { context: ctx, energy, minutes: 9999, sphere: 'all' }, t).slice(0, 6);
  return (
    <section>
      <h1>Your first Today</h1>
      <p className="lead">Engage: choose by where you are, how much energy you have, then priority. Big rocks rise to the top.</p>
      <div className="filters">
        <label>
          Where are you?
          <select
            id="ob-ctx"
            value={ctx}
            onChange={(e) => {
              setCtx(e.target.value as Context | 'any');
              setSetting('todayContext', e.target.value as Context | 'any');
            }}
          >
            <option value="any">Anywhere</option>
            {CONTEXTS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <div className="field">
          <span>Energy</span>
          <Seg<Energy>
            label="Energy"
            value={energy}
            onChange={(v) => {
              setEnergy(v);
              setSetting('todayEnergy', v);
            }}
            options={[
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Medium' },
              { value: 'high', label: 'High' },
            ]}
          />
        </div>
      </div>
      {list.length ? (
        <ul className="list">
          {list.map((i) => (
            <ItemRow key={i.id} item={i} />
          ))}
        </ul>
      ) : (
        <p className="hint">Nothing fits yet. Clarify a few inbox items into next actions and they show here.</p>
      )}
      <div className="card">
        <p>
          <strong>Your rhythm from here:</strong> a 2-minute morning setup, capture all day with N, a 1-minute evening shutdown, and a weekly review on {s.reviewDay === 0 ? 'Sunday' : 'Friday afternoon'}. Tips appear the first time you open each screen, and "How this works" explains every idea.
        </p>
      </div>
    </section>
  );
}
