// Compass: mission, values, roles and goals. The "why" above every action.
import { useState } from 'react';
import { newCompass, newGoal, newRole } from '../../core/factory';
import { goalProgress, goalStalled } from '../../core/rules';
import { currentVersion, identityVotes } from '../../core/habits';
import type { Goal, Role, Sphere } from '../../core/types';
import { checkpoint, create, remove, undo, update } from '../../client/store';
import { Chip, Header, Seg, Tip } from '../components';
import { toast, useSnap } from '../hooks';

export function Compass() {
  const snap = useSnap();
  const roles = snap.roles.slice().sort((a, b) => a.order - b.order);
  return (
    <div className="screen">
      <Header title="Compass" sub="Mission, roles and goals: the why behind every next action." />
      <Tip id="compass" term="Habit 2, Begin with the end in mind">
        Every project links to a goal, every goal to a role, every role to your mission. That chain is what turns a to-do list into a life plan.
      </Tip>
      <Mission />
      <h2 className="sec">Roles and goals</h2>
      <div className="role-cards">
        {roles.map((r) => (
          <RoleCard key={r.id} role={r} />
        ))}
      </div>
      <button className="ghost" onClick={() => create('roles', newRole({ title: 'New role', order: roles.length }))}>
        + Add a role
      </button>
      <Horizons />
    </div>
  );
}

export function Mission() {
  const snap = useSnap();
  const mission = snap.compass.find((c) => c.kind === 'mission');
  const values = snap.compass.filter((c) => c.kind === 'value').sort((a, b) => a.order - b.order);
  const [draft, setDraft] = useState('');
  return (
    <section className="mission">
      <label>
        <span className="mission-label">Personal mission</span>
        <textarea
          id="mission"
          rows={3}
          placeholder="What do you want to be, and to do? What do you stand for? Write a draft; you will revise it many times."
          value={mission?.text ?? ''}
          onChange={(e) => (mission ? update('compass', mission.id, { text: e.target.value }) : create('compass', newCompass({ kind: 'mission', title: 'Mission', text: e.target.value })))}
        />
      </label>
      <div className="values">
        <span className="mission-label">Values</span>
        <div className="pills">
          {values.map((v) => (
            <span key={v.id} className="pill-static">
              {v.title}
              <button className="ghost tiny" aria-label={`Remove ${v.title}`} onClick={() => remove('compass', v.id)}>
                ×
              </button>
            </span>
          ))}
          {values.length < 7 && (
            <form
              className="inline-add tight"
              onSubmit={(e) => {
                e.preventDefault();
                if (!draft.trim()) return;
                create('compass', newCompass({ kind: 'value', title: draft.trim(), order: values.length }));
                setDraft('');
              }}
            >
              <input id="value-add" placeholder="Add a value" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Add a value" />
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

function RoleCard({ role }: { role: Role }) {
  const snap = useSnap();
  const goals = snap.goals.filter((g) => g.roleId === role.id && g.status !== 'dropped');
  const [edit, setEdit] = useState(false);
  const set = (p: Partial<Role>) => update('roles', role.id, p);
  return (
    <article className={`role-card ${role.sphere}`}>
      {edit ? (
        <div className="form">
          <input id={`rt-${role.id}`} aria-label="Role name" value={role.title} onChange={(e) => set({ title: e.target.value })} />
          <input id={`rp-${role.id}`} aria-label="Purpose" placeholder="One-line purpose" value={role.purpose} onChange={(e) => set({ purpose: e.target.value })} />
          <input id={`ri-${role.id}`} aria-label="Identity" placeholder={`Identity: I am ${role.title ? `a ${role.title.toLowerCase()} who` : 'someone who'}…`} value={role.identity} onChange={(e) => set({ identity: e.target.value })} />
          <Seg<Sphere>
            label="Sphere"
            value={role.sphere}
            onChange={(v) => set({ sphere: v })}
            options={[
              { value: 'work', label: 'Work' },
              { value: 'personal', label: 'Personal' },
            ]}
          />
          <label className="toggle">
            <input id={`rs-${role.id}`} type="checkbox" checked={role.sharpenTheSaw} onChange={(e) => set({ sharpenTheSaw: e.target.checked })} />
            Sharpen the saw (renewal) role
          </label>
          <div className="row-actions">
            <button
              className="ghost small danger"
              onClick={() => {
                checkpoint();
                remove('roles', role.id);
                toast('Role deleted', undo);
              }}
            >
              Delete role
            </button>
            <button className="primary small" onClick={() => setEdit(false)}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <button className="role-head" onClick={() => setEdit(true)}>
          <h3>{role.title}</h3>
          <Chip tone={role.sphere === 'work' ? 'q2' : 'rock'}>{role.sphere === 'work' ? 'Work' : 'Personal'}</Chip>
          {role.purpose && <p>{role.purpose}</p>}
          {role.identity ? (
            <p className="identity">
              “{role.identity}” <span>{identityVotes(role, snap.habits)} votes in 30 days</span>
            </p>
          ) : (
            <p className="identity muted">Add an identity: who do you want to be in this role?</p>
          )}
        </button>
      )}
      <GoalsList roleId={role.id} goals={goals} />
    </article>
  );
}

export function GoalsList({ roleId, goals }: { roleId: string; goals: Goal[] }) {
  const snap = useSnap();
  const [draft, setDraft] = useState('');
  return (
    <div className="goals">
      <ul>
        {goals.map((g) => {
          const stalled = goalStalled(g, snap.projects, snap.habits);
          const habits = snap.habits.filter((h) => h.goalId === g.id && h.status === 'active');
          const pct = Math.round(goalProgress(g, snap) * 100);
          return (
            <li key={g.id} className="goal">
              <input
                id={`g-${g.id}`}
                aria-label="Goal"
                className="bare"
                value={g.title}
                onChange={(e) => update('goals', g.id, { title: e.target.value })}
              />
              <div className="goal-meta">
                <span className="mini-bar" aria-label={`${pct}% of linked projects done`}>
                  <span style={{ width: `${pct}%` }} />
                </span>
                {stalled ? (
                  <Chip tone="late">No project or habit</Chip>
                ) : (
                  <>
                    <Chip>{snap.projects.filter((p) => p.goalId === g.id && p.status === 'active').length} projects</Chip>
                    <Chip tone="q2">{habits.length} habits</Chip>
                  </>
                )}
                <select
                  aria-label="Goal status"
                  id={`gs-${g.id}`}
                  value={g.status}
                  onChange={(e) => update('goals', g.id, { status: e.target.value as Goal['status'] })}
                >
                  <option value="active">Active</option>
                  <option value="achieved">Achieved</option>
                  <option value="dropped">Dropped</option>
                </select>
              </div>
              {habits.length > 0 && <p className="goal-habits">Habits: {habits.map((h) => currentVersion(h)).join(' · ')}</p>}
            </li>
          );
        })}
      </ul>
      <form
        className="inline-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          create('goals', newGoal({ title: draft.trim(), roleId }));
          setDraft('');
        }}
      >
        <input id={`ga-${roleId}`} placeholder="Add a 1 to 3 year goal" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Add a goal" />
        <button className="small">Add</button>
      </form>
    </div>
  );
}

function Horizons() {
  const snap = useSnap();
  const rows = [
    ['50,000 ft', 'Purpose and principles', snap.compass.some((c) => c.kind === 'mission' && c.text) ? 'Mission written' : 'No mission yet'],
    ['40,000 ft', 'Vision', `${snap.compass.filter((c) => c.kind === 'value').length} values`],
    ['30,000 ft', 'Goals (1 to 3 years)', `${snap.goals.filter((g) => g.status === 'active').length} active goals`],
    ['20,000 ft', 'Areas of focus (roles)', `${snap.roles.length} roles`],
    ['10,000 ft', 'Projects and habits', `${snap.projects.filter((p) => p.status === 'active').length} active projects, ${snap.habits.filter((h) => h.status === 'active').length} habits`],
    ['Runway', 'Next actions', `${snap.items.filter((i) => i.status === 'next').length} next actions`],
  ];
  return (
    <section className="horizons">
      <h2 className="sec">Horizons of focus</h2>
      <ol>
        {rows.map(([alt, name, stat]) => (
          <li key={alt}>
            <span className="alt">{alt}</span>
            <strong>{name}</strong>
            <span>{stat}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export const ROLE_SUGGESTIONS: { title: string; sphere: Sphere; purpose: string; saw?: boolean }[] = [
  { title: 'Analyst', sphere: 'work', purpose: 'Turn data into decisions people trust' },
  { title: 'Team lead', sphere: 'work', purpose: 'Grow a team that does its best work' },
  { title: 'Innovator', sphere: 'work', purpose: 'Find better ways to work' },
  { title: 'Colleague', sphere: 'work', purpose: 'Be someone people want to work with' },
  { title: 'Partner', sphere: 'personal', purpose: 'Be present and build a life together' },
  { title: 'Parent', sphere: 'personal', purpose: 'Raise kind, curious people' },
  { title: 'Friend', sphere: 'personal', purpose: 'Keep in touch with the people who matter' },
  { title: 'Family member', sphere: 'personal', purpose: 'Show up for family' },
  { title: 'Home and money', sphere: 'personal', purpose: 'Keep life running smoothly' },
  { title: 'Self', sphere: 'personal', purpose: 'Body, mind, heart and spirit', saw: true },
];
