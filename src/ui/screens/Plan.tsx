// Weekly Plan: Covey's big rocks. One or two per role, chosen before the
// week fills up, so the important work goes in the jar first.
import { useState } from 'react';
import { addDays, formatDay, weekStart } from '../../core/dates';
import { newItem } from '../../core/factory';
import { isOpen } from '../../core/rules';
import type { Role } from '../../core/types';
import { create, update } from '../../client/store';
import { Empty, Header, Tip } from '../components';
import { go, useSettings, useSnap, useToday } from '../hooks';

const SAW = ['Physical', 'Mental', 'Social and emotional', 'Spiritual'];

export function Plan() {
  const t = useToday();
  const wk = weekStart(t);
  return (
    <div className="screen">
      <Header title="Weekly plan" sub={`Week of ${formatDay(wk, { month: 'long', day: 'numeric' })} to ${formatDay(addDays(wk, 6), { month: 'long', day: 'numeric' })}`} />
      <Tip id="plan" term="Big rocks">
        Covey's jar: put the big rocks in first, then the gravel and sand fill around them. Pick one or two per role, and they lead your Today list all week.
      </Tip>
      <RocksPlanner />
    </div>
  );
}

export function RocksPlanner({ onePerRole = false }: { onePerRole?: boolean }) {
  const snap = useSnap();
  const s = useSettings();
  const roles = snap.roles.filter((r) => s.sphere === 'all' || r.sphere === s.sphere).sort((a, b) => a.order - b.order);
  if (!roles.length)
    return (
      <Empty title="No roles yet">
        Big rocks are chosen per role. <button className="link" onClick={() => go('compass')}>Add your roles</button> first.
      </Empty>
    );
  return (
    <div className="rocks-plan">
      {roles.map((r) => (
        <RoleRocks key={r.id} role={r} max={onePerRole ? 1 : 2} />
      ))}
    </div>
  );
}

function RoleRocks({ role, max }: { role: Role; max: number }) {
  const snap = useSnap();
  const t = useToday();
  const wk = weekStart(t);
  const [draft, setDraft] = useState('');
  const projects = snap.projects.filter((p) => p.roleId === role.id && p.status === 'active');
  const actions = snap.items.filter((i) => isOpen(i) && i.status !== 'inbox' && (i.roleId === role.id || projects.some((p) => p.id === i.projectId)));
  const rocks = [...projects.filter((p) => p.bigRockWeek === wk).map((p) => ({ id: p.id, title: p.title, kind: 'projects' as const })), ...actions.filter((i) => i.bigRockWeek === wk).map((i) => ({ id: i.id, title: i.title, kind: 'items' as const }))];
  const full = rocks.length >= max;
  const candidates = [
    ...projects.filter((p) => p.bigRockWeek !== wk).map((p) => ({ id: p.id, title: p.title, kind: 'projects' as const, label: 'Project' })),
    ...actions.filter((i) => i.bigRockWeek !== wk && i.status !== 'someday').map((i) => ({ id: i.id, title: i.title, kind: 'items' as const, label: 'Action' })),
  ].slice(0, 8);
  return (
    <section className="role-rocks">
      <header>
        <h3>{role.title}</h3>
        <p>{role.purpose || (role.sphere === 'work' ? 'Work' : 'Personal')}</p>
      </header>
      <div>
        {rocks.length ? (
          <ul className="rock-list">
            {rocks.map((r) => (
              <li key={r.id} className="rock">
                <span className="rock-dot" aria-hidden />
                <span>{r.title}</span>
                <button className="ghost tiny" aria-label={`Remove ${r.title} as a big rock`} onClick={() => update(r.kind, r.id, { bigRockWeek: null })}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">What one thing would make this week a win as {role.title.toLowerCase().startsWith('self') ? 'yourself' : `a ${role.title.toLowerCase()}`}?</p>
        )}
        {role.sharpenTheSaw && !rocks.length && <p className="hint">Sharpen the saw: pick one renewal rock. {SAW.join(', ')}.</p>}
        {!full && (
          <>
            {candidates.length > 0 && (
              <div className="pills">
                {candidates.map((c) => (
                  <button key={c.id} type="button" onClick={() => update(c.kind, c.id, { bigRockWeek: wk })} title={c.label}>
                    + {c.title}
                  </button>
                ))}
              </div>
            )}
            <form
              className="inline-add"
              onSubmit={(e) => {
                e.preventDefault();
                if (!draft.trim()) return;
                create('items', newItem({ title: draft.trim(), status: 'next', roleId: role.id, bigRockWeek: wk }));
                setDraft('');
              }}
            >
              <input id={`rock-${role.id}`} placeholder="Or write a new big rock" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label={`New big rock for ${role.title}`} />
              <button className="primary small">Add</button>
            </form>
          </>
        )}
      </div>
    </section>
  );
}
