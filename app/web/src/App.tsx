import type { HealthResponse, MeResponse } from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import { fetchMe, logout } from './api/auth.ts';
import { fetchHealth } from './api/health.ts';
import { AuthPage } from './pages/AuthPage.tsx';
import { ResetPage } from './pages/ResetPage.tsx';

type Session =
  | { kind: 'loading' }
  | { kind: 'anonymous' }
  | { kind: 'user'; me: MeResponse }
  | { kind: 'error' };

const LABEL: Record<string, string> = {
  ok: '正常',
  degraded: '部分异常',
  down: '不可用',
  stale: '心跳超时',
  missing: '未运行',
};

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
  return (
    <>
      <section className="card">
        <p>你好，{me.displayName ?? me.loginIdentifier}</p>
        <p className="muted small">任务功能将在下一步（S2）开放。</p>
        <button type="button" onClick={onLogout}>
          退出登录
        </button>
      </section>
      <SystemStatus />
    </>
  );
}

function SystemStatus() {
  const [health, setHealth] = useState<HealthResponse | null | 'error'>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetchHealth(ctrl.signal)
      .then(setHealth)
      .catch(() => {
        if (!ctrl.signal.aborted) setHealth('error');
      });
    return () => ctrl.abort();
  }, []);
  return (
    <section className="card" aria-live="polite">
      <h2>系统状态</h2>
      {health === null && <p>检查中…</p>}
      {health === 'error' && <p>无法连接服务器。</p>}
      {health && health !== 'error' && (
        <dl>
          <dt>总体</dt>
          <dd>{LABEL[health.status]}</dd>
          <dt>数据库</dt>
          <dd>{LABEL[health.db]}</dd>
          <dt>后台进程</dt>
          <dd>{LABEL[health.worker.status]}</dd>
        </dl>
      )}
    </section>
  );
}
