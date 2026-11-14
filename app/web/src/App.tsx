import type { DashboardResponse, MeResponse, UsageResponse } from '@pa/domain';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { fetchMe, logout } from './api/auth.ts';
import { reportOpened, turnOff } from './api/reminders.ts';
import { fetchDashboard, fetchUsage } from './api/tasks.ts';
import { ChatIcon, IdeasIcon, LibrariesIcon, MenuIcon, TasksIcon } from './Icons.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { ChatPage } from './pages/ChatPage.tsx';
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
                // This device stops getting the student's reminders first (RR-16, shared phones).
                turnOff()
                  .catch(() => undefined)
                  .then(logout)
                  .finally(refresh);
              }}
            />
          )}
        </>
      )}
    </main>
  );
}

type Tab = 'chat' | 'tasks' | 'ideas' | 'libraries';

/** What a tapped notification asks to open: `/?task=<id>&r=<reminder id>` or `/?open=reminders`. */
interface OpenRequest {
  readonly task: string | null;
  readonly reminder: string | null;
  readonly settings: boolean;
}

function openRequest(url: string): OpenRequest | null {
  const q = new URL(url, window.location.origin).searchParams;
  const task = q.get('task');
  const settings = q.get('open') === 'reminders';
  if (!task && !settings) return null;
  return { task, reminder: q.get('r'), settings };
}

function Home({ me, onLogout }: { me: MeResponse; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('chat');
  const [settings, setSettings] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [version, setVersion] = useState(0);
  const [chatDraft, setChatDraft] = useState<{ text: string; at: number } | null>(null);
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  // B20: a tapped reminder opens its task. Cold start: the address; app already open: a message
  // from the service worker (push-sw.js).
  useEffect(() => {
    const open = (req: OpenRequest | null) => {
      if (!req) return;
      if (req.settings) setSettings(true);
      if (req.task) {
        setSettings(false);
        setTab('tasks');
        setFocusTaskId(req.task);
      }
      if (req.reminder) void reportOpened(req.reminder).catch(() => undefined);
    };
    open(openRequest(window.location.href));
    if (window.location.search) history.replaceState(null, '', window.location.pathname);
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'open' && typeof e.data.url === 'string') open(openRequest(e.data.url));
    };
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
  }, []);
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
    // Cards waiting for confirmation; not shown while the student is on the Chat page (chat round 2).
    { key: 'chat', label: '对话', icon: <ChatIcon />, badge: tab === 'chat' ? 0 : pending },
    { key: 'tasks', label: '待办', icon: <TasksIcon /> },
    { key: 'ideas', label: '灵感', icon: <IdeasIcon /> },
    { key: 'libraries', label: '资料库', icon: <LibrariesIcon /> },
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
            focusTaskId={focusTaskId}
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
          <ChatPage
            onChanged={reload}
            draft={chatDraft}
            onDraftUsed={() => setChatDraft(null)}
            openReminders={() => setSettings(true)}
          />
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
