import type { DashboardResponse, MeResponse, UsageResponse } from '@pa/domain';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { fetchMe, logout, startDemo } from './api/auth.ts';
import { reportProactiveOpened } from './api/proactive.ts';
import { reportOpened, turnOff } from './api/reminders.ts';
import { fetchDashboard, fetchUsage } from './api/tasks.ts';
import { loadAssistantName, useAssistantName } from './assistant.ts';
import {
  Avatar,
  BackIcon,
  CalendarIcon,
  ChatIcon,
  FeedIcon,
  IdeasIcon,
  LibrariesIcon,
  MenuIcon,
  SearchIcon,
  TasksIcon,
} from './Icons.tsx';
import { AgentPanel } from './pages/AgentPanel.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { ChatPage } from './pages/ChatPage.tsx';
import { FeedPage } from './pages/FeedPage.tsx';
import { GoalsSection } from './pages/GoalsSection.tsx';
import { LibrariesPage, type LibraryView } from './pages/LibrariesPage.tsx';
import { ResetPage } from './pages/ResetPage.tsx';
import { IdeasPage } from './pages/SamplePages.tsx';
import { SearchPage } from './pages/SearchPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { TasksPage } from './pages/TasksPage.tsx';
import { updateNow, useUpdateAvailable } from './version.ts';

type Session =
  | { kind: 'loading' }
  | { kind: 'anonymous' }
  | { kind: 'user'; me: MeResponse }
  | { kind: 'error' };

/** Paths that open the shared demo account (ADR 0042). /today stays: links already went out. */
const DEMO_PATHS = new Set(['/demo', '/today']);

/** Reset links carry the token in the fragment (#reset=...), so it never reaches server logs. */
function resetTokenFromHash(): string | null {
  const m = window.location.hash.match(/^#reset=([\w-]+)$/);
  return m?.[1] ?? null;
}

export function App() {
  const [session, setSession] = useState<Session>({ kind: 'loading' });
  const [resetToken, setResetToken] = useState<string | null>(resetTokenFromHash);
  const updateAvailable = useUpdateAvailable();
  const [updating, setUpdating] = useState(false);

  const refresh = useCallback(() => {
    fetchMe()
      .then((me) => setSession(me ? { kind: 'user', me } : { kind: 'anonymous' }))
      .catch(() => setSession({ kind: 'error' }));
  }, []);
  // The demo page, /demo (and /today, the first link sent out; ADR 0042): sign the visitor into
  // the shared demo account first, then
  // load /me as usual. If the demo is not seeded on this host, the normal sign-in page shows.
  useEffect(() => {
    if (DEMO_PATHS.has(window.location.pathname)) {
      void startDemo()
        .catch(() => undefined)
        .then(refresh);
    } else {
      refresh();
    }
  }, [refresh]);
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
      {updateAvailable && (
        <div className="update-bar" role="status">
          <span>有新版本</span>
          <button
            type="button"
            disabled={updating}
            onClick={() => {
              setUpdating(true);
              void updateNow();
            }}
          >
            {updating ? '更新中…' : '更新'}
          </button>
        </div>
      )}
      {session.kind !== 'user' && <h1>AI 助理</h1>}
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
              onAccountChanged={refresh}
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

/** The rail (ADR 0044, Muse's order): chat, search, feed, ideas, goals, then our calendar, library. */
type Tab = 'chat' | 'search' | 'feed' | 'tasks' | 'ideas' | 'goals' | 'libraries';

/**
 * What a tapped notification asks to open: `/?task=<id>&r=<reminder id>`, `/?open=reminders`, or
 * `/?proactive=<run id>` (an unasked message, ADR 0041: the chat).
 */
interface OpenRequest {
  readonly task: string | null;
  readonly reminder: string | null;
  readonly settings: boolean;
  readonly proactive: string | null;
}

function openRequest(url: string): OpenRequest | null {
  const q = new URL(url, window.location.origin).searchParams;
  const task = q.get('task');
  const settings = q.get('open') === 'reminders';
  const proactive = q.get('proactive');
  if (!task && !settings && !proactive) return null;
  return { task, reminder: q.get('r'), settings, proactive };
}

function Home({
  me,
  onLogout,
  onAccountChanged,
}: {
  me: MeResponse;
  onLogout: () => void;
  /** The guest signed up (ADR 0038): fetch /me again. */
  onAccountChanged: () => void;
}) {
  const [tab, setTab] = useState<Tab>('chat');
  const assistant = useAssistantName();
  // ADR 0045: the name it goes by comes from IDENTITY.md.
  useEffect(() => {
    void loadAssistantName();
  }, []);
  const [settings, setSettings] = useState(false);
  const [signUp, setSignUp] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [version, setVersion] = useState(0);
  const [chatDraft, setChatDraft] = useState<{ text: string; at: number } | null>(null);
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const [panel, setPanel] = useState(false);
  const [library, setLibrary] = useState<{ view: LibraryView; at: number }>({ view: 'documents', at: 0 });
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
      if (req.proactive) {
        setSettings(false);
        setTab('chat');
        void reportProactiveOpened(req.proactive).catch(() => undefined);
      }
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
    // A guest's count of trial messages left lives in /me (ADR 0038).
    if (me.guest) onAccountChanged();
    fetchDashboard()
      .then(setDashboard)
      .catch(() => undefined);
    fetchUsage()
      .then(setUsage)
      .catch(() => undefined);
  }, [me.guest, onAccountChanged]);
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

  // N17 (ADR 0039): items are written at once, so the Chat tab has no "cards waiting" badge.
  const tabs: { key: Tab; label: string; icon: ReactNode; badge?: number }[] = [
    { key: 'chat', label: '对话', icon: <ChatIcon /> },
    { key: 'search', label: '搜索', icon: <SearchIcon /> },
    { key: 'feed', label: '动态', icon: <FeedIcon /> },
    { key: 'ideas', label: '灵感', icon: <IdeasIcon /> },
    { key: 'goals', label: '目标', icon: <TasksIcon /> },
    { key: 'tasks', label: '待办', icon: <CalendarIcon /> },
    { key: 'libraries', label: '资料库', icon: <LibrariesIcon /> },
  ];

  if (signUp) {
    return (
      <section>
        <div className="topbar">
          <button type="button" className="icon-btn" aria-label="Back" onClick={() => setSignUp(false)}>
            <BackIcon />
          </button>
          <h2 className="page-title">注册</h2>
        </div>
        <AuthPage
          sheet
          onDone={() => {
            setSignUp(false);
            onAccountChanged();
          }}
        />
      </section>
    );
  }

  return (
    <>
      <header className="header">
        <button
          type="button"
          className="icon-btn header-menu"
          aria-label="Settings"
          onClick={() => setSettings(true)}
        >
          <MenuIcon />
        </button>
        {tab === 'chat' && (
          <button
            type="button"
            className="chat-face"
            aria-label={`${assistant}：定时任务和今天做了什么`}
            aria-expanded={panel}
            onClick={() => setPanel((v) => !v)}
          >
            <Avatar size={56} />
            <span className="chat-face-name">{assistant}</span>
          </button>
        )}
      </header>
      {me.demo && (
        <div className="demo-bar small" role="status">
          <span>这是演示账号，里面是演示数据</span>
        </div>
      )}
      {me.guest && (
        <div className="guest-bar small" role="status">
          <span>
            {me.guestMessagesLeft ? `试用中 · 还可以发 ${me.guestMessagesLeft} 条` : '试用次数用完了'}
          </span>
          <button type="button" onClick={() => setSignUp(true)}>
            注册
          </button>
        </div>
      )}
      <div className="tab-content">
        {tab === 'tasks' && (
          <TasksPage
            dashboard={dashboard}
            usage={usage}
            version={version}
            onChanged={reload}
            focusTaskId={focusTaskId}
          />
        )}
        {tab === 'search' && (
          <SearchPage
            version={version}
            onOpenTask={(id) => {
              setFocusTaskId(id);
              setTab('tasks');
            }}
            onOpenGoals={() => setTab('goals')}
            onOpenMemory={() => {
              setLibrary({ view: 'system', at: Date.now() });
              setTab('libraries');
            }}
          />
        )}
        {tab === 'feed' && (
          <FeedPage
            version={version}
            onDiscuss={(text) => {
              setChatDraft({ text, at: Date.now() });
              setTab('chat');
            }}
          />
        )}
        {tab === 'goals' && (
          <GoalsSection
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
            key={library.at}
            start={library.view}
            version={version}
            onTry={(text) => {
              setChatDraft({ text, at: Date.now() });
              setTab('chat');
            }}
          />
        )}
        {tab === 'chat' && (
          <ChatPage
            demo={me.demo}
            onChanged={reload}
            draft={chatDraft}
            onDraftUsed={() => setChatDraft(null)}
            openReminders={() => (me.guest ? setSignUp(true) : setSettings(true))}
            onGuestLimit={() => setSignUp(true)}
          />
        )}
      </div>
      {settings && (
        <SettingsPage
          me={me}
          usage={usage}
          onBack={() => setSettings(false)}
          onLogout={onLogout}
          onSignUp={() => {
            setSettings(false);
            setSignUp(true);
          }}
        />
      )}
      {tab === 'chat' && panel && (
        <AgentPanel dashboard={dashboard} version={version} onClose={() => setPanel(false)} />
      )}
      <nav className="rail" aria-label="导航">
        <button
          type="button"
          className="rail-avatar"
          aria-label={assistant}
          onClick={() => {
            setTab('chat');
            setPanel(true);
          }}
        >
          <Avatar size={60} />
        </button>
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
        <button
          type="button"
          className="icon-btn rail-menu"
          aria-label="设置"
          onClick={() => setSettings(true)}
        >
          <MenuIcon />
        </button>
      </nav>
    </>
  );
}
