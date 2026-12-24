// Sign-in, the profile, and where the data lives.
import { useEffect, useState } from 'react';
import { connectNotion, deviceRecords, disconnectNotion, join, signIn, signOut, unsent, useAccount, moveToNotion } from '../client/account';
import { api, pull, useStore } from '../client/store';
import { Logo } from './screens/Onboarding';
import { toast } from './hooks';

/** Shown on UAT only, so a test copy is never mistaken for the real one. */
export function TierBadge() {
  const { tier } = useAccount();
  return tier === 'uat' ? (
    <span className="tier" title="Test site. Its data is separate from the live site.">
      UAT
    </span>
  ) : null;
}

export function GoogleMark() {
  return (
    <svg className="gmark" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Runs an action with a busy flag and shows what went wrong. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

/** First sign-in on a device that already has data: ask, never guess. */
export function JoinChoice() {
  const { user } = useAccount();
  const { busy, error, run } = useAction();
  const n = deviceRecords();
  return (
    <div className="onboarding">
      <header className="ob-head">
        <div className="brand">
          <Logo /> Effective OS <TierBadge />
        </div>
      </header>
      <main className="ob-body">
        <section className="welcome">
          <h1>This device already has data.</h1>
          <p className="lead">
            You are signed in as {user!.email}. This browser holds {n} record{n === 1 ? '' : 's'} that {n === 1 ? 'is' : 'are'} not in your account yet.
          </p>
          <div className="start-options">
            <button className="start primary-card" disabled={busy} onClick={() => run(() => join(true))}>
              <strong>Add them to my account</strong>
              <span>Nothing in your account is replaced.</span>
            </button>
            <button className="start" disabled={busy} onClick={() => run(() => join(false))}>
              <strong>Use only what is in my account</strong>
              <span>Right for sample data. Removes the {n} from this browser.</span>
            </button>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
        </section>
      </main>
    </div>
  );
}

export function AccountSettings() {
  const { phase, tier, user, google } = useAccount();
  const mode = useStore((x) => x.mode);
  const status = useStore((x) => x.status);
  const error = useStore((x) => x.error);
  const lastSync = useStore((x) => x.lastSync);
  const queue = useStore((x) => x.queue.length);
  const [warn, setWarn] = useState(0);
  const { busy, error: failed, run } = useAction();

  const leave = () =>
    run(async () => {
      const left = warn ? 0 : await unsent();
      if (left) setWarn(left);
      else await signOut();
    });

  return (
    <>
      <h2 className="sec">Account</h2>
      {user ? (
        <div className="card">
          <div className="profile">
            {user.picture && <img src={user.picture} alt="" referrerPolicy="no-referrer" />}
            <div>
              <strong>{user.name}</strong>
              <span className="hint">{user.email}</span>
            </div>
          </div>
          <p>
            {status === 'offline' ? 'Offline: changes are saved here and will sync when you are back.' : status === 'error' ? `Sync problem: ${error}` : `Last synced ${lastSync ? new Date(lastSync).toLocaleTimeString() : 'never'}.`}
            {queue ? ` ${queue} change${queue > 1 ? 's' : ''} waiting to sync.` : ''}
          </p>
          {warn > 0 && (
            <p className="error" role="alert">
              {warn} change{warn > 1 ? 's have' : ' has'} not synced and will be lost if you sign out now.
            </p>
          )}
          <div className="row-actions">
            <button className="small" onClick={() => pull(true)}>
              Sync now
            </button>
            <button className="small ghost" disabled={busy} onClick={leave}>
              {warn ? 'Sign out anyway' : 'Sign out'}
            </button>
          </div>
          {failed && <p className="error" role="alert">{failed}</p>}
        </div>
      ) : (
        <div className="card">
          <p>
            {mode === 'local' ? (
              <>
                <strong>On this device only.</strong> {google ? 'Sign in to use the same tasks and settings on every device.' : 'Your data is saved in this browser.'}
              </>
            ) : phase === 'signed-out' ? (
              <>
                <strong>Signed out.</strong> Your changes are saved here. Sign in again to sync them.
              </>
            ) : (
              <>
                <strong>Offline.</strong> Your changes are saved here and will sync when you are back.
              </>
            )}
          </p>
          {google && (
            <div className="row-actions">
              <button className="small with-mark" onClick={signIn}>
                <GoogleMark /> Sign in with Google
              </button>
            </div>
          )}
        </div>
      )}
      {user && phase === 'signed-in' && <NotionSettings />}
      {tier === 'uat' && <p className="hint">This is the UAT test site. Its accounts and tasks are separate from the live site.</p>}
    </>
  );
}

function NotionSettings() {
  const { notion, notionOAuth, store, tier } = useAccount();
  const [token, setToken] = useState('');
  const [open, setOpen] = useState(false);
  const [pages, setPages] = useState<{ id: string; title: string }[] | null>(null);
  const { busy, error, run } = useAction();
  const loadPages = () => run(async () => setPages(await api('GET', '/notion/pages')));

  useEffect(() => {
    if (notion && store !== 'notion') loadPages();
  }, [notion, store]);

  return (
    <>
      <h2 className="sec">Notion</h2>
      <div className="card">
        {store === 'notion' ? (
          <>
            <p>
              <strong>Connected{notion?.workspace ? ` to ${notion.workspace}` : ''}.</strong> Your tasks live in Notion and sync both ways.
            </p>
            <div className="row-actions">
              <button className="small ghost" disabled={busy} onClick={() => run(async () => (await disconnectNotion(), toast('Notion disconnected')))}>
                {busy ? 'Moving your data…' : 'Disconnect'}
              </button>
            </div>
            <p className="hint">Disconnecting copies everything back to your account. Your Notion pages stay as they are.</p>
          </>
        ) : notion ? (
          <>
            <p>
              <strong>Which Notion page should hold your data?</strong> The app finds or creates its databases inside it and adds your tasks.
            </p>
            {tier === 'uat' && <p className="hint">This is the test site, so pick a test page, not the one with your real tasks.</p>}
            <ul className="page-pick">
              {pages?.map((p) => (
                <li key={p.id}>
                  <button disabled={busy} onClick={() => run(async () => (await moveToNotion(p.id), toast('Notion connected')))}>
                    {p.title}
                  </button>
                </li>
              ))}
              {pages && !pages.length && <li className="hint">No pages shared yet. In Notion, open a page, choose ⋯, then Connections, and add your integration.</li>}
            </ul>
            {busy && <p className="hint">Working with Notion. This can take a minute.</p>}
            <div className="row-actions">
              <button className="small" disabled={busy} onClick={loadPages}>
                Refresh pages
              </button>
              <button className="small ghost" disabled={busy} onClick={() => run(disconnectNotion)}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <p>Your tasks are saved in your account. Connect Notion to keep them there instead, and to add tasks from either place.</p>
            {notionOAuth ? (
              <div className="row-actions">
                <button className="small" onClick={() => (location.href = '/api/auth/notion/start')}>
                  Connect with Notion
                </button>
              </div>
            ) : !open ? (
              <div className="row-actions">
                <button className="small" onClick={() => setOpen(true)}>
                  Connect Notion
                </button>
              </div>
            ) : (
              <form
                className="stack-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await connectNotion(token);
                    setToken('');
                  });
                }}
              >
                <p className="hint">
                  Create an internal integration at{' '}
                  <a href="https://www.notion.so/profile/integrations" target="_blank" rel="noreferrer">
                    notion.so/profile/integrations
                  </a>
                  , share your page with it (⋯, then Connections), and paste its secret here. It is stored encrypted.
                </p>
                <input id="notion-token" type="password" autoComplete="off" placeholder="Integration secret" aria-label="Notion integration secret" value={token} onChange={(e) => setToken(e.target.value)} />
                <button className="small" disabled={busy || !token.trim()}>
                  {busy ? 'Checking…' : 'Continue'}
                </button>
              </form>
            )}
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </>
  );
}
