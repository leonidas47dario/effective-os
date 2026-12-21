// Projects: every outcome that needs more than one action, grouped by role,
// with GTD's health check (every active project needs a next action).
import { useState } from 'react';
import { toISODate, weekStart } from '../../core/dates';
import { newItem, newProject } from '../../core/factory';
import { projectHealth } from '../../core/rules';
import type { Project, ProjectStatus } from '../../core/types';
import { checkpoint, create, remove, undo, update } from '../../client/store';
import { Chip, Empty, Header, ItemRow, Seg, Sheet, Tip } from '../components';
import { toast, useSettings, useSnap, useToday } from '../hooks';

export function Projects() {
  const snap = useSnap();
  const s = useSettings();
  const t = useToday();
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const roles = snap.roles.filter((r) => s.sphere === 'all' || r.sphere === s.sphere).sort((a, b) => a.order - b.order);
  const projects = snap.projects.filter((p) => p.status === status);
  const groups = [
    ...roles.map((r) => ({ key: r.id, title: r.title, list: projects.filter((p) => p.roleId === r.id) })),
    { key: 'none', title: 'No role yet', list: s.sphere === 'all' ? projects.filter((p) => !p.roleId || !snap.roles.some((r) => r.id === p.roleId)) : [] },
  ].filter((g) => g.list.length);
  const stuck = snap.projects.filter((p) => projectHealth(p, snap.items, t).noNextAction).length;

  return (
    <div className="screen">
      <Header title="Projects" sub={stuck ? `${stuck} active project${stuck > 1 ? 's need' : ' needs'} a next action.` : 'Every active project has a next action.'}>
        <button
          className="primary"
          onClick={() => {
            const p = create('projects', newProject({ title: 'New project' }));
            setEditing(p.id);
          }}
        >
          New project
        </button>
      </Header>
      <Tip id="projects" term="Projects and next actions">
        In GTD any outcome that takes more than one step is a project. A project with no next action is just a worry, so it is flagged until it has one.
      </Tip>
      <div className="toolbar">
        <Seg<ProjectStatus>
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'active', label: 'Active' },
            { value: 'on_hold', label: 'On hold' },
            { value: 'someday', label: 'Someday' },
            { value: 'done', label: 'Done' },
          ]}
        />
      </div>
      {groups.length ? (
        groups.map((g) => (
          <section key={g.key}>
            <h2 className="sec">{g.title}</h2>
            <div className="cards">
              {g.list.map((p) => (
                <ProjectCard key={p.id} p={p} open={open === p.id} onToggle={() => setOpen(open === p.id ? null : p.id)} onEdit={() => setEditing(p.id)} />
              ))}
            </div>
          </section>
        ))
      ) : (
        <Empty title="No projects here">Projects come from Clarify, or press New project.</Empty>
      )}
      <ProjectEditor id={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function ProjectCard({ p, open, onToggle, onEdit }: { p: Project; open: boolean; onToggle: () => void; onEdit: () => void }) {
  const snap = useSnap();
  const t = useToday();
  const h = projectHealth(p, snap.items, t);
  const goal = snap.goals.find((g) => g.id === p.goalId);
  const actions = snap.items.filter((i) => i.projectId === p.id && i.status !== 'trash' && i.status !== 'done');
  const [draft, setDraft] = useState('');
  const pct = h.done + h.open ? Math.round((h.done / (h.done + h.open)) * 100) : 0;
  return (
    <article className={`pcard ${h.noNextAction ? 'warn' : ''}`}>
      <button className="pcard-main" onClick={onToggle} aria-expanded={open}>
        <span className="pcard-title">{p.title}</span>
        {p.outcome && <span className="pcard-outcome">{p.outcome}</span>}
        <span className="row-meta">
          {p.bigRockWeek === weekStart(t) && <Chip tone="rock">Big rock</Chip>}
          {goal && <Chip tone="q2">Goal: {goal.title}</Chip>}
          {h.noNextAction && <Chip tone="late">No next action</Chip>}
          {!h.noNextAction && p.status === 'active' && <Chip>{h.nextActions} next</Chip>}
          {h.reviewOverdue && <Chip>Review due</Chip>}
        </span>
        <span className="mini-bar" aria-label={`${pct}% of actions done`}>
          <span style={{ width: `${pct}%` }} />
        </span>
      </button>
      {open && (
        <div className="pcard-body">
          <ul className="list">
            {actions.map((i) => (
              <ItemRow key={i.id} item={i} showProject={false} />
            ))}
          </ul>
          <form
            className="inline-add"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              create('items', newItem({ title: draft.trim(), status: 'next', projectId: p.id }));
              setDraft('');
            }}
          >
            <input id={`add-${p.id}`} placeholder="Add a next action" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Add a next action" />
            <button className="primary small">Add</button>
          </form>
          <div className="row-actions">
            <button className="ghost small" onClick={() => (update('projects', p.id, { reviewDate: toISODate() }), toast('Marked as reviewed'))}>
              Mark reviewed
            </button>
            <button className="ghost small" onClick={onEdit}>
              Edit project
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

export function ProjectEditor({ id, onClose }: { id: string | null; onClose: () => void }) {
  const snap = useSnap();
  const p = snap.projects.find((x) => x.id === id);
  if (!p) return null;
  const set = (patch: Partial<Project>) => update('projects', p.id, patch);
  const wk = weekStart();
  return (
    <Sheet open onClose={onClose} title="Edit project">
      <div className="form">
        <label>
          Name
          <input id="pe-title" value={p.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
        <label>
          What does done look like?
          <input id="pe-outcome" value={p.outcome} onChange={(e) => set({ outcome: e.target.value })} />
        </label>
        <div className="grid2">
          <label>
            Status
            <select id="pe-status" value={p.status} onChange={(e) => set({ status: e.target.value as ProjectStatus })}>
              <option value="active">Active</option>
              <option value="on_hold">On hold</option>
              <option value="someday">Someday</option>
              <option value="done">Done</option>
            </select>
          </label>
          <label>
            Role
            <select id="pe-role" value={p.roleId ?? ''} onChange={(e) => set({ roleId: e.target.value || null })}>
              <option value="">None</option>
              {snap.roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Goal
            <select id="pe-goal" value={p.goalId ?? ''} onChange={(e) => set({ goalId: e.target.value || null })}>
              <option value="">None</option>
              {snap.goals
                .filter((g) => !p.roleId || g.roleId === p.roleId)
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <label className="toggle">
          <input id="pe-rock" type="checkbox" checked={p.bigRockWeek === wk} onChange={(e) => set({ bigRockWeek: e.target.checked ? wk : null })} />
          Big rock this week
        </label>
        <div className="sheet-foot">
          <button
            className="ghost danger"
            onClick={() => {
              checkpoint();
              remove('projects', p.id);
              onClose();
              toast('Project deleted', undo);
            }}
          >
            Delete
          </button>
          <button className="primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Sheet>
  );
}
