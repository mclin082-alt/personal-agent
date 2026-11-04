import type { DashboardResponse, MeResponse, UsageResponse } from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import { fetchMe, logout } from './api/auth.ts';
import { fetchDashboard, fetchUsage } from './api/tasks.ts';
import { AuthPage } from './pages/AuthPage.tsx';
import { CalendarPage } from './pages/CalendarPage.tsx';
import { ChatPage } from './pages/ChatPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ResetPage } from './pages/ResetPage.tsx';

type Session =
  | { kind: 'loading' }
  | { kind: 'anonymous' }
  | { kind: 'user'; me: MeResponse }
  | { kind: 'error' };

/** Reset links carry the token in the fragment (#reset=...), so it never reaches server logs. */
function resetTokenFromHash(): string | null {
  const m = window.location.hash.match(/^#reset=([\w-]+)$/);
  return m?.[1] ?? null;
}

export function App() {
  const [session, setSession] = useState<Session>({ kind: 'loading' });
  const [resetToken, setResetToken] = useState<string | null>(resetTokenFromHash);

  const refresh = useCallback(() => {
    fetchMe()
      .then((me) => setSession(me ? { kind: 'user', me } : { kind: 'anonymous' }))
      .catch(() => setSession({ kind: 'error' }));
  }, []);
  useEffect(refresh, [refresh]);
  // A reset link opened in an already-open tab only changes the fragment.
  useEffect(() => {
    const onHash = () => setResetToken(resetTokenFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const leaveReset = () => {
    history.replaceState(null, '', window.location.pathname);
    setResetToken(null);
    refresh();
  };

  return (
    <main className="page">
      <h1>学生事务助理</h1>
      {resetToken ? (
        <ResetPage token={resetToken} onDone={leaveReset} />
      ) : (
        <>
          {session.kind === 'loading' && <p>加载中…</p>}
          {session.kind === 'error' && <p>无法连接服务器。</p>}
          {session.kind === 'anonymous' && <AuthPage onDone={refresh} />}
          {session.kind === 'user' && (
            <Home
              me={session.me}
              onLogout={() => {
                logout().finally(refresh);
              }}
            />
          )}
        </>
      )}
    </main>
  );
}

type Tab = 'home' | 'calendar' | 'chat';

function Home({ me, onLogout }: { me: MeResponse; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('home');
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => {
    setVersion((v) => v + 1);
    fetchDashboard()
      .then(setDashboard)
      .catch(() => undefined);
    fetchUsage()
      .then(setUsage)
      .catch(() => undefined);
  }, []);
  useEffect(reload, [reload]);
  // Deadlines pass while the page is open: refresh the grouping every minute and on return.
  useEffect(() => {
    const t = setInterval(reload, 60_000);
    const onVisible = () => document.visibilityState === 'visible' && reload();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [reload]);

  const waiting = (dashboard?.pending.length ?? 0) + (dashboard?.followUps.length ?? 0);
  const tabs: { key: Tab; label: string }[] = [
    { key: 'home', label: '待办' },
    { key: 'calendar', label: '日历' },
    { key: 'chat', label: waiting > 0 ? `对话 · ${dashboard?.pending.length ?? 0}` : '对话' },
  ];

  return (
    <>
      <header className="header">
        <span>{me.displayName ?? me.loginIdentifier}</span>
        <button type="button" className="link" onClick={onLogout}>
          退出登录
        </button>
      </header>
      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => {
              setTab(t.key);
              reload();
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'home' && (
        <DashboardPage data={dashboard} usage={usage} onChanged={reload} openChat={() => setTab('chat')} />
      )}
      {tab === 'calendar' && <CalendarPage version={version} onChanged={reload} />}
      {tab === 'chat' && <ChatPage onChanged={reload} />}
    </>
  );
}
