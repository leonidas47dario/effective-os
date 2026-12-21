// Covey's Time Management Matrix. Quadrants are computed from due dates and
// goal links; drag (or use the Q buttons on a phone) to override.
import { useState } from 'react';
import { addDays, weekStart } from '../../core/dates';
import { QUADRANTS, inSphere, isOpen, quadrantOf, quadrantSplit } from '../../core/rules';
import type { Quadrant } from '../../core/types';
import { update } from '../../client/store';
import { Header, Tip, openItem } from '../components';
import { useSettings, useSnap, useToday } from '../hooks';

const QS: Quadrant[] = [1, 2, 3, 4];

export function Matrix() {
  const snap = useSnap();
  const s = useSettings();
  const t = useToday();
  const [over, setOver] = useState<Quadrant | null>(null);
  const items = snap.items.filter((i) => isOpen(i) && i.status !== 'inbox' && i.status !== 'someday' && inSphere(i, snap, s.sphere));
  const last = quadrantSplit(snap, addDays(weekStart(t), -7));
  const lastTotal = QS.reduce((n, q) => n + last[q], 0);

  return (
    <div className="screen">
      <Header title="Matrix" sub="Urgent across the top, important down the side. Live in Quadrant II." />
      <Tip id="matrix" term="Habit 3, Put first things first">
        Covey's matrix sorts work by urgency and importance. Effective people protect Quadrant II, the important but not urgent work that prevents tomorrow's crises.
      </Tip>
      <div className="matrix" role="grid">
        {QS.map((q) => {
          const list = items.filter((i) => quadrantOf(i, snap, t) === q);
          return (
            <section
              key={q}
              className={`quad q${q} ${over === q ? 'over' : ''}`}
              onDragOver={(e) => (e.preventDefault(), setOver(q))}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = e.dataTransfer.getData('text/plain');
                if (id) update('items', id, { quadrant: q });
              }}
              aria-label={`Quadrant ${q}, ${QUADRANTS[q].name}`}
            >
              <header>
                <h2>
                  Q{q} · {QUADRANTS[q].name}
                </h2>
                <p>{QUADRANTS[q].hint}</p>
              </header>
              <ul>
                {list.map((i) => (
                  <li key={i.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', i.id)} className="qitem">
                    <button className="qitem-title" onClick={() => openItem(i.id)}>
                      {i.title}
                    </button>
                    <span className="qmove" aria-label="Move to quadrant">
                      {QS.filter((x) => x !== q).map((x) => (
                        <button key={x} className="ghost tiny" onClick={() => update('items', i.id, { quadrant: x })} aria-label={`Move to Q${x}`}>
                          Q{x}
                        </button>
                      ))}
                    </span>
                  </li>
                ))}
                {!list.length && <li className="qempty">Nothing here</li>}
              </ul>
            </section>
          );
        })}
      </div>
      <section className="split">
        <h2 className="sec">Last week's finished work, by quadrant</h2>
        {lastTotal ? (
          <div className="split-bar" role="img" aria-label={QS.map((q) => `Q${q} ${last[q]}`).join(', ')}>
            {QS.filter((q) => last[q]).map((q) => (
              <span key={q} className={`seg-q q${q}`} style={{ width: `${(last[q] / lastTotal) * 100}%` }}>
                Q{q} · {Math.round((last[q] / lastTotal) * 100)}%
              </span>
            ))}
          </div>
        ) : (
          <p className="hint">Nothing finished last week yet. This fills in as you complete items.</p>
        )}
      </section>
    </div>
  );
}
