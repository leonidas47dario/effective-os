// GTD's fixed lists: Inbox, Next Actions by context, Waiting For, Someday/Maybe.
import { useState } from 'react';
import { daysWaiting, inSphere, isDeferred, isNextAction, roleOfItem } from '../../core/rules';
import { CONTEXTS, type Energy } from '../../core/types';
import { newProject } from '../../core/factory';
import { create, update } from '../../client/store';
import { Empty, Header, ItemRow, Seg, Tip } from '../components';
import { focusCapture, go, toast, useSettings, useSnap, useToday } from '../hooks';
import { Clarify } from './Clarify';

export function Inbox() {
  const snap = useSnap();
  const inbox = snap.items.filter((i) => i.status === 'inbox').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="screen">
      <Header title="Inbox" sub={inbox.length ? `${inbox.length} to clarify. Aim for zero once a day.` : 'Inbox zero.'}>
        {inbox.length > 0 && (
          <button className="primary" onClick={() => go('clarify')}>
            Clarify all
          </button>
        )}
      </Header>
      <Tip id="inbox" term="Capture">
        Get everything out of your head and into one inbox, without deciding anything yet. Press N anywhere to capture; rows you add in Notion with no status land here too.
      </Tip>
      {inbox.length ? (
        <ul className="list">
          {inbox.map((i) => (
            <ItemRow key={i.id} item={i} showCheck={false} />
          ))}
        </ul>
      ) : (
        <Empty title="Nothing to clarify">
          Your head is clear. <button className="link" onClick={focusCapture}>Capture something</button> when it comes up.
        </Empty>
      )}
    </div>
  );
}

export function ClarifyScreen() {
  return (
    <div className="screen narrow">
      <Header title="Clarify" sub="One item at a time. What is it, and what is the next action?" />
      <Tip id="clarify" term="Clarify">
        Each item gets a decision, not a delay. Answer a few questions and the app puts it in the right list.
      </Tip>
      <Clarify />
    </div>
  );
}

export function NextActions() {
  const snap = useSnap();
  const s = useSettings();
  const t = useToday();
  const [energy, setEnergy] = useState<Energy | 'any'>('any');
  const [role, setRole] = useState('');
  const items = snap.items
    .filter((i) => isNextAction(i, t) && inSphere(i, snap, s.sphere))
    .filter((i) => energy === 'any' || !i.energy || i.energy === energy)
    .filter((i) => !role || roleOfItem(i, snap)?.id === role);
  const groups = [...CONTEXTS, null].map((c) => ({ c, items: items.filter((i) => i.context === c) })).filter((g) => g.items.length);
  const deferred = snap.items.filter((i) => i.status === 'next' && isDeferred(i, t)).length;
  return (
    <div className="screen">
      <Header title="Next actions" sub={`${items.length} actions, grouped by where you can do them.${deferred ? ` ${deferred} hidden until their date.` : ''}`} />
      <Tip id="next" term="Contexts">
        GTD groups actions by where or with what you can do them, not by project. At your desk, you only see what you can do at your desk.
      </Tip>
      <div className="toolbar">
        <Seg<Energy | 'any'>
          label="Energy"
          value={energy}
          onChange={setEnergy}
          options={[
            { value: 'any', label: 'Any energy' },
            { value: 'low', label: 'Low' },
            { value: 'medium', label: 'Medium' },
            { value: 'high', label: 'High' },
          ]}
        />
        <select aria-label="Role" id="na-role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option>
          {snap.roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.title}
            </option>
          ))}
        </select>
      </div>
      {groups.length ? (
        groups.map((g) => (
          <section key={g.c ?? 'none'}>
            <h2 className="sec">
              {g.c ?? 'No context'} <span className="count">{g.items.length}</span>
            </h2>
            <ul className="list">
              {g.items.map((i) => (
                <ItemRow key={i.id} item={i} />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <Empty title="No next actions">Clarify your inbox to fill this list.</Empty>
      )}
    </div>
  );
}

export function Waiting() {
  const snap = useSnap();
  const s = useSettings();
  const t = useToday();
  const items = snap.items
    .filter((i) => i.status === 'waiting' && inSphere(i, snap, s.sphere))
    .sort((a, b) => daysWaiting(b, t) - daysWaiting(a, t));
  return (
    <div className="screen">
      <Header title="Waiting for" sub="Things you handed to someone else. Follow up on anything over a week." />
      <Tip id="waiting" term="Waiting For">
        Delegated is not done. Keep a list of what others owe you, with the date, so you can let go without losing track.
      </Tip>
      {items.length ? (
        <ul className="list">
          {items.map((i) => (
            <ItemRow
              key={i.id}
              item={i}
              extra={
                <button
                  className="ghost small"
                  onClick={() => {
                    update('items', i.id, { status: 'next', title: `Follow up with ${i.waitingOn || 'them'}: ${i.title}`, context: '@phone' });
                    toast('Follow-up added to next actions');
                  }}
                >
                  Follow up
                </button>
              }
            />
          ))}
        </ul>
      ) : (
        <Empty title="Not waiting on anyone">When you delegate during Clarify, it shows here.</Empty>
      )}
    </div>
  );
}

export function Someday() {
  const snap = useSnap();
  const s = useSettings();
  const items = snap.items.filter((i) => i.status === 'someday' && inSphere(i, snap, s.sphere));
  return (
    <div className="screen">
      <Header title="Someday / Maybe" sub="Ideas parked for later. They come back every weekly review." />
      <Tip id="someday" term="Someday/Maybe">
        Saying "not now" is how you say yes to what matters this week. These ideas are safe here, and the weekly review gives them a chance.
      </Tip>
      {items.length ? (
        <ul className="list">
          {items.map((i) => (
            <ItemRow
              key={i.id}
              item={i}
              showCheck={false}
              extra={
                <div className="row-actions">
                  <button className="ghost small" onClick={() => (update('items', i.id, { status: 'next' }), toast('Moved to next actions'))}>
                    Do it
                  </button>
                  <button
                    className="ghost small"
                    onClick={() => {
                      const p = create('projects', newProject({ title: i.title, roleId: i.roleId }));
                      update('items', i.id, { status: 'trash' });
                      toast(`Project created: ${p.title}. Add its first next action.`);
                      go('projects');
                    }}
                  >
                    Make project
                  </button>
                </div>
              }
            />
          ))}
        </ul>
      ) : (
        <Empty title="No someday ideas">Park ideas here during Clarify.</Empty>
      )}
    </div>
  );
}
