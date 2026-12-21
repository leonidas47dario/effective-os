// Clarify: GTD's decision tree, one item at a time. Fields appear only when
// a decision needs them. In coach mode (onboarding) each step explains itself.
import { useEffect, useState } from 'react';
import { addDays, toISODate } from '../../core/dates';
import { newProject } from '../../core/factory';
import { CONTEXTS, type Context, type Energy, type Item } from '../../core/types';
import { checkpoint, create, undo, update } from '../../client/store';
import { celebrate, toast, useSnap } from '../hooks';

type Step = 'actionable' | 'nonaction' | 'multi' | 'project' | 'twomin' | 'timer' | 'who' | 'delegate' | 'when' | 'details';

const COACH: Record<Step, string> = {
  actionable: 'GTD starts with one question: is there something you need to do about this? Not everything you capture is a task.',
  nonaction: 'Not actionable? Then it is trash, an idea for later, or reference. Reference lives as plain Notion pages.',
  multi: 'Anything that takes more than one step is a project. Projects are outcomes; next actions are what you physically do.',
  project: 'Describe what done looks like. A clear outcome makes the next action obvious.',
  twomin: 'The two-minute rule: if it takes less than two minutes, do it now. Tracking it would take longer than doing it.',
  timer: 'Go. If it is not done when the timer ends, it becomes a next action.',
  who: 'Delegating is fine. It moves to Waiting For, so you can let go without losing track.',
  delegate: 'Who did you hand it to? You will see how many days it has been waiting.',
  when: 'Next actions are things you can do as soon as you can. Only put it on a date if it truly must happen then.',
  details: 'Context means where or with what you can do it. On the Today screen you filter by where you are and how much energy you have.',
};

export function Clarify({ coach = false, limit, onFinish }: { coach?: boolean; limit?: number; onFinish?: () => void }) {
  const snap = useSnap();
  const inbox = snap.items.filter((i) => i.status === 'inbox').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const [doneCount, setDoneCount] = useState(0);
  const [skipped, setSkipped] = useState<string[]>([]);
  const queue = inbox.filter((i) => !skipped.includes(i.id));
  const item = queue[0];
  const finished = !item || (limit !== undefined && doneCount >= limit);

  useEffect(() => {
    if (finished && onFinish) onFinish();
  }, [finished, onFinish]);

  if (finished) {
    return (
      <div className="clarify-done">
        <h2>{inbox.length ? `${doneCount} clarified` : 'Inbox zero'}</h2>
        <p>{inbox.length ? `${inbox.length} left for later.` : 'Everything you captured has a place. Your head can let go.'}</p>
      </div>
    );
  }
  return (
    <ClarifyItem
      key={item.id}
      item={item}
      coach={coach}
      position={doneCount + 1}
      total={limit ?? doneCount + queue.length}
      onSkip={() => setSkipped((s) => [...s, item.id])}
      onDone={() => {
        setDoneCount((n) => n + 1);
        if (queue.length === 1 && !coach) celebrate('Mind clear', 'Inbox zero. Everything has a place, so your head can let go.');
      }}
    />
  );
}

function ClarifyItem({ item, coach, position, total, onDone, onSkip }: { item: Item; coach: boolean; position: number; total: number; onDone: () => void; onSkip: () => void }) {
  const snap = useSnap();
  const [step, setStep] = useState<Step>('actionable');
  const [title, setTitle] = useState(item.title);
  const [projectId, setProjectId] = useState<string | null>(item.projectId);
  const [proj, setProj] = useState({ title: item.title, outcome: '', roleId: '' });
  const [person, setPerson] = useState('');
  const [date, setDate] = useState(addDays(toISODate(), 1));
  const [when, setWhen] = useState<'asap' | 'date' | 'defer'>('asap');
  const [ctx, setCtx] = useState<Context | ''>(item.context ?? '');
  const [energy, setEnergy] = useState<Energy | ''>(item.energy ?? '');
  const [minutes, setMinutes] = useState<string>(item.minutes ? String(item.minutes) : '');
  const [roleId, setRoleId] = useState(item.roleId ?? '');
  const [secs, setSecs] = useState(120);

  const save = (p: Partial<Item>, msg: string) => {
    checkpoint();
    update('items', item.id, { title, ...p });
    toast(msg, undo);
    onDone();
  };

  useEffect(() => {
    if (step !== 'timer') return;
    const t = setInterval(() => setSecs((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [step]);

  // Keyboard: y / n answer yes-no questions.
  useEffect(() => {
    const yn: Partial<Record<Step, [() => void, () => void]>> = {
      actionable: [() => setStep('multi'), () => setStep('nonaction')],
      multi: [() => setStep('project'), () => setStep('twomin')],
      twomin: [() => setStep('timer'), () => setStep('who')],
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select')) return;
      const pair = yn[step];
      if (!pair) return;
      if (e.key === 'y') pair[0]();
      if (e.key === 'n') pair[1]();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [step]);

  const roles = snap.roles.slice().sort((a, b) => a.order - b.order);
  const Q = ({ q, yes, no }: { q: string; yes: () => void; no: () => void }) => (
    <div className="decide">
      <h3>{q}</h3>
      <div className="decide-btns">
        <button className="primary big" onClick={yes}>
          Yes <kbd>Y</kbd>
        </button>
        <button className="big" onClick={no}>
          No <kbd>N</kbd>
        </button>
      </div>
    </div>
  );

  return (
    <div className="clarify">
      <div className="clarify-progress">
        <span>
          Item {position} of {total}
        </span>
        <button className="ghost small" onClick={onSkip}>
          Skip for now
        </button>
      </div>
      <div className="clarify-card">
        <input className="clarify-title" aria-label="Item" value={title} onChange={(e) => setTitle(e.target.value)} />
        {coach && <p className="coach">{COACH[step]}</p>}

        {step === 'actionable' && <Q q="Is it actionable?" yes={() => setStep('multi')} no={() => setStep('nonaction')} />}

        {step === 'nonaction' && (
          <div className="decide">
            <h3>Then where does it go?</h3>
            <div className="choices">
              <button onClick={() => save({ status: 'trash' }, 'Moved to trash')}>
                <strong>Trash</strong>
                <span>No longer needed</span>
              </button>
              <button onClick={() => save({ status: 'someday' }, 'Parked in Someday/Maybe')}>
                <strong>Someday/Maybe</strong>
                <span>Not now, maybe later</span>
              </button>
              <button onClick={() => save({ status: 'reference' }, 'Kept as reference')}>
                <strong>Reference</strong>
                <span>Info to keep; it stays in Notion</span>
              </button>
            </div>
          </div>
        )}

        {step === 'multi' && <Q q="Will it take more than one action to finish?" yes={() => setStep('project')} no={() => setStep('twomin')} />}

        {step === 'project' && (
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const p = create('projects', newProject({ title: proj.title, outcome: proj.outcome, roleId: proj.roleId || null }));
              setProjectId(p.id);
              setTitle('');
              setStep('twomin');
              toast(`Project created: ${p.title}`);
            }}
          >
            <h3>Make it a project</h3>
            <label>
              Project name
              <input id="cl-pt" value={proj.title} onChange={(e) => setProj({ ...proj, title: e.target.value })} required />
            </label>
            <label>
              What does done look like?
              <input id="cl-po" placeholder="e.g. Recon runs daily with no manual matching" value={proj.outcome} onChange={(e) => setProj({ ...proj, outcome: e.target.value })} />
            </label>
            <label>
              Role it serves
              <select id="cl-pr" value={proj.roleId} onChange={(e) => setProj({ ...proj, roleId: e.target.value })}>
                <option value="">Choose later</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>
            <p className="hint">Next, you will write the very first action for it.</p>
            <button className="primary">Create project</button>
          </form>
        )}

        {step === 'twomin' && (
          <>
            {projectId && !title && (
              <label className="form">
                What is the very next physical action?
                <input id="cl-na" autoFocus placeholder="e.g. Email Priya for the entity list" value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
            )}
            <Q q="Can you do it in under 2 minutes?" yes={() => setStep('timer')} no={() => setStep('who')} />
          </>
        )}

        {step === 'timer' && (
          <div className="decide">
            <div className={`timer ${secs === 0 ? 'over' : ''}`} role="timer" aria-live="off">
              {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
            </div>
            <div className="decide-btns">
              <button className="primary big" onClick={() => save({ status: 'done', completedAt: toISODate(), projectId }, 'Done in under two minutes')}>
                Done
              </button>
              <button className="big" onClick={() => setStep('who')}>
                Not finished
              </button>
            </div>
          </div>
        )}

        {step === 'who' && (
          <div className="decide">
            <h3>Who should do it?</h3>
            <div className="decide-btns">
              <button className="primary big" onClick={() => setStep('when')}>
                Me
              </button>
              <button className="big" onClick={() => setStep('delegate')}>
                Someone else
              </button>
            </div>
          </div>
        )}

        {step === 'delegate' && (
          <form className="form" onSubmit={(e) => (e.preventDefault(), save({ status: 'waiting', waitingOn: person, projectId }, `Waiting on ${person || 'someone'}`))}>
            <label>
              Who did you hand it to?
              <input id="cl-who" autoFocus value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Name" />
            </label>
            <button className="primary">Move to Waiting For</button>
          </form>
        )}

        {step === 'when' && (
          <div className="decide">
            <h3>When can you do it?</h3>
            <div className="choices">
              <button className={when === 'asap' ? 'on' : ''} onClick={() => (setWhen('asap'), setStep('details'))}>
                <strong>As soon as I can</strong>
                <span>Next actions list</span>
              </button>
              <button className={when === 'date' ? 'on' : ''} onClick={() => (setWhen('date'), setStep('details'))}>
                <strong>On a specific day</strong>
                <span>Scheduled, with a due date</span>
              </button>
              <button className={when === 'defer' ? 'on' : ''} onClick={() => (setWhen('defer'), setStep('details'))}>
                <strong>Not before a date</strong>
                <span>Hidden until then (tickler)</span>
              </button>
            </div>
          </div>
        )}

        {step === 'details' && (
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              save(
                {
                  status: when === 'date' ? 'scheduled' : 'next',
                  due: when === 'date' ? date : item.due,
                  deferUntil: when === 'defer' ? date : null,
                  context: (ctx || null) as Context | null,
                  energy: (energy || null) as Energy | null,
                  minutes: minutes ? Number(minutes) : null,
                  projectId,
                  roleId: projectId ? null : roleId || null,
                },
                when === 'date' ? 'Scheduled' : 'Added to next actions',
              );
            }}
          >
            {when !== 'asap' && (
              <label>
                {when === 'date' ? 'Date' : 'Show it again on'}
                <input id="cl-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
              </label>
            )}
            <fieldset>
              <legend>Context</legend>
              <div className="pills">
                {CONTEXTS.map((c) => (
                  <button type="button" key={c} className={ctx === c ? 'on' : ''} onClick={() => setCtx(ctx === c ? '' : c)}>
                    {c}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="grid2">
              <label>
                Energy
                <select id="cl-en" value={energy} onChange={(e) => setEnergy(e.target.value as Energy)}>
                  <option value="">Any</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </label>
              <label>
                Minutes
                <input id="cl-min" type="number" min={1} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
              </label>
              {!projectId && (
                <label>
                  Role
                  <select id="cl-role" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                    <option value="">None</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <button className="primary">Save</button>
          </form>
        )}
      </div>
      {step !== 'actionable' && (
        <button className="ghost small back" onClick={() => setStep('actionable')}>
          Start over
        </button>
      )}
    </div>
  );
}
