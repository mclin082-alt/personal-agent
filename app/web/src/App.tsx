import type { DashboardResponse, MeResponse, UsageResponse } from '@pa/domain';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { fetchMe, logout } from './api/auth.ts';
import { fetchDashboard, fetchUsage } from './api/tasks.ts';
import { ChatIcon, GoalsIcon, IdeasIcon, LibrariesIcon, MenuIcon, TasksIcon } from './Icons.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { ChatPage } from './pages/ChatPage.tsx';
import { GoalsPage } from './pages/GoalsPage.tsx';
import { LibrariesPage } from './pages/LibrariesPage.tsx';
import { ResetPage } from './pages/ResetPage.tsx';
import { IdeasPage } from './pages/SamplePages.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { TasksPage } from './pages/TasksPage.tsx';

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
      {session.kind !== 'user' && <h1>学生事务助理</h1>}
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

type Tab = 'chat' | 'tasks' | 'goals' | 'ideas' | 'libraries';

function Home({ me, onLogout }: { me: MeResponse; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('chat');
  const [settings, setSettings] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [version, setVersion] = useState(0);
  const [chatDraft, setChatDraft] = useState<{ text: string; at: number } | null>(null);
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

  const pending = dashboard?.pending.length ?? 0;
  const tabs: { key: Tab; label: string; icon: ReactNode; badge?: number }[] = [
    { key: 'chat', label: 'Chat', icon: <ChatIcon />, badge: pending },
    { key: 'tasks', label: 'Tasks', icon: <TasksIcon /> },
    { key: 'goals', label: 'Goals', icon: <GoalsIcon /> },
    { key: 'ideas', label: 'Ideas', icon: <IdeasIcon /> },
    { key: 'libraries', label: 'Libraries', icon: <LibrariesIcon /> },
  ];

  if (settings) {
    return <SettingsPage me={me} onBack={() => setSettings(false)} onLogout={onLogout} />;
  }

  return (
    <>
      <header className="header">
        <button type="button" className="icon-btn" aria-label="Settings" onClick={() => setSettings(true)}>
          <MenuIcon />
        </button>
      </header>
      <div className="tab-content">
        {tab === 'tasks' && (
          <TasksPage
            dashboard={dashboard}
            usage={usage}
            version={version}
            onChanged={reload}
            openChat={() => setTab('chat')}
          />
        )}
        {tab === 'goals' && (
          <GoalsPage
            version={version}
            onChanged={reload}
            startInChat={(text) => {
              setChatDraft({ text, at: Date.now() });
              setTab('chat');
            }}
          />
        )}
        {tab === 'ideas' && (
          <IdeasPage
            onTry={(text) => {
              setChatDraft({ text, at: Date.now() });
              setTab('chat');
            }}
          />
        )}
        {tab === 'libraries' && (
          <LibrariesPage
            version={version}
            onTry={(text) => {
              setChatDraft({ text, at: Date.now() });
              setTab('chat');
            }}
          />
        )}
        {tab === 'chat' && (
          <ChatPage onChanged={reload} draft={chatDraft} onDraftUsed={() => setChatDraft(null)} />
        )}
      </div>
      <div className="tabbar" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-label={t.label}
            aria-selected={tab === t.key}
            onClick={() => {
              setTab(t.key);
              reload();
            }}
          >
            {t.icon}
            {t.badge ? <span className="tab-badge">{t.badge}</span> : null}
          </button>
        ))}
      </div>
    </>
  );
}
