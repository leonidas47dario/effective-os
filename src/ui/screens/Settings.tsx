import { useState } from 'react';
import { emptySnapshot, type Snapshot } from '../../core/types';
import { replaceSnapshot, resetAll, setSetting, useStore } from '../../client/store';
import { eraseAccount, useAccount } from '../../client/account';
import { AccountSettings } from '../Account';
import { Header, Seg } from '../components';
import { toast, useSettings, useSnap } from '../hooks';

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCSV(snap: Snapshot): string {
  const cols = ['title', 'status', 'context', 'energy', 'minutes', 'due', 'deferUntil', 'waitingOn', 'project', 'role', 'quadrant', 'completedAt', 'notes', 'createdAt'];
  const rows = snap.items.map((i) => {
    const p = snap.projects.find((x) => x.id === i.projectId);
    const r = snap.roles.find((x) => x.id === (i.roleId ?? p?.roleId));
    return [i.title, i.status, i.context, i.energy, i.minutes, i.due, i.deferUntil, i.waitingOn, p?.title, r?.title, i.quadrant, i.completedAt, i.notes, i.createdAt].map(csvCell).join(',');
  });
  return [cols.join(','), ...rows].join('\n');
}

export function Settings() {
  const s = useSettings();
  const snap = useSnap();
  const mode = useStore((x) => x.mode);
  const { user } = useAccount();
  const [confirmReset, setConfirmReset] = useState(false);

  const download = (name: string, text: string, type: string) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied');
    } catch {
      toast('Copy was blocked by the browser');
    }
  };

  return (
    <div className="screen narrow">
      <Header title="Settings" />
      <section className="settings">
        <AccountSettings />

        <h2 className="sec">Method</h2>
        <div className="field">
          <span>Show</span>
          <Seg
            label="Sphere"
            value={s.sphere}
            onChange={(v) => setSetting('sphere', v)}
            options={[
              { value: 'all', label: 'Work and personal' },
              { value: 'work', label: 'Work' },
              { value: 'personal', label: 'Personal' },
            ]}
          />
        </div>
        <div className="field">
          <span>Weekly review day</span>
          <Seg
            label="Review day"
            value={s.reviewDay}
            onChange={(v) => setSetting('reviewDay', v)}
            options={[
              { value: 0, label: 'Sunday' },
              { value: 5, label: 'Friday afternoon' },
            ]}
          />
        </div>
        <label>
          Quadrant II target: {Math.round(s.q2Target * 100)}%
          <input id="set-q2" type="range" min={20} max={80} step={5} value={s.q2Target * 100} onChange={(e) => setSetting('q2Target', Number(e.target.value) / 100)} />
        </label>
        <label>
          Nudge me about waiting-for items after (days)
          <input id="set-wait" type="number" min={1} max={30} value={s.waitingNudgeDays} onChange={(e) => setSetting('waitingNudgeDays', Number(e.target.value) || 7)} />
        </label>

        <h2 className="sec">Your data</h2>
        <p className="hint">Everything is yours. Export it any time.</p>
        <div className="row-actions">
          {!__DEMO__ && (
            <>
              <button className="small" onClick={() => download('effective-os.json', JSON.stringify(snap, null, 2), 'application/json')}>
                Download JSON
              </button>
              <button className="small" onClick={() => download('effective-os-items.csv', toCSV(snap), 'text/csv')}>
                Download CSV
              </button>
            </>
          )}
          <button className="small ghost" onClick={() => copy(JSON.stringify(snap, null, 2))}>
            Copy JSON
          </button>
          <button className="small ghost" onClick={() => copy(toCSV(snap))}>
            Copy CSV
          </button>
        </div>

        <h2 className="sec">Start over</h2>
        <div className="row-actions">
          <button className="small ghost" onClick={() => setSetting('onboarded', false)}>
            Replay onboarding
          </button>
          {(mode === 'local' || (mode === 'account' && user)) &&
            (confirmReset ? (
              <>
                <span>{mode === 'account' ? 'Erase everything in your account, on every device?' : 'Erase everything on this device?'}</span>
                <button
                  className="small danger"
                  onClick={async () => {
                    if (mode === 'account') {
                      try {
                        await eraseAccount();
                      } catch (e: any) {
                        toast(e.message);
                      }
                      return;
                    }
                    replaceSnapshot(emptySnapshot());
                    resetAll();
                    location.hash = '';
                    location.reload();
                  }}
                >
                  Yes, erase
                </button>
                <button className="small ghost" onClick={() => setConfirmReset(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <button className="small ghost danger" onClick={() => setConfirmReset(true)}>
                {mode === 'account' ? 'Erase account data' : 'Erase local data'}
              </button>
            ))}
        </div>
      </section>
    </div>
  );
}
