import type { MeResponse, TaskView, UsageResponse } from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import { fetchMe, logout } from './api/auth.ts';
import { fetchTasks, fetchUsage } from './api/tasks.ts';
import { AuthPage } from './pages/AuthPage.tsx';
import { ChatPage } from './pages/ChatPage.tsx';
import { ResetPage } from './pages/ResetPage.tsx';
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

function Home({ me, onLogout }: { me: MeResponse; onLogout: () => void }) {
  const [tab, setTab] = useState<'chat' | 'tasks'>('chat');
  const [tasks, setTasks] = useState<TaskView[]>([]);
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const reload = useCallback(() => {
    fetchTasks()
      .then(setTasks)
      .catch(() => undefined);
    fetchUsage()
      .then(setUsage)
      .catch(() => undefined);
  }, []);
  useEffect(reload, [reload]);

  return (
    <>
      <header className="header">
        <span>{me.displayName ?? me.loginIdentifier}</span>
        <button type="button" className="link" onClick={onLogout}>
          退出登录
        </button>
      </header>
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'chat'} onClick={() => setTab('chat')}>
          对话
        </button>
        <button type="button" role="tab" aria-selected={tab === 'tasks'} onClick={() => setTab('tasks')}>
          任务（{tasks.length}）
        </button>
      </div>
      {tab === 'chat' ? (
        <ChatPage onChanged={reload} />
      ) : (
        <TasksPage tasks={tasks} usage={usage} onChanged={reload} />
      )}
    </>
  );
}
