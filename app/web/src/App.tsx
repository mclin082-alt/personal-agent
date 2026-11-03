import type { HealthResponse } from '@pa/domain';
import { useEffect, useState } from 'react';
import { fetchHealth } from './api/health.ts';

type State = { kind: 'loading' } | { kind: 'ready'; health: HealthResponse } | { kind: 'error' };

const LABEL: Record<string, string> = {
  ok: '正常',
  degraded: '部分异常',
  down: '不可用',
  stale: '心跳超时',
  missing: '未运行',
};

export function App() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    const ctrl = new AbortController();
    fetchHealth(ctrl.signal)
      .then((health) => setState({ kind: 'ready', health }))
      .catch(() => {
        if (!ctrl.signal.aborted) setState({ kind: 'error' });
      });
    return () => ctrl.abort();
  }, []);

  return (
    <main className="page">
      <h1>学生事务助理</h1>
      <p className="muted">S0 scaffold: no product features yet.</p>
      <section className="card" aria-live="polite">
        <h2>系统状态</h2>
        {state.kind === 'loading' && <p>检查中…</p>}
        {state.kind === 'error' && <p>无法连接服务器。</p>}
        {state.kind === 'ready' && (
          <dl>
            <dt>总体</dt>
            <dd>{LABEL[state.health.status]}</dd>
            <dt>数据库</dt>
            <dd>{LABEL[state.health.db]}</dd>
            <dt>后台进程</dt>
            <dd>{LABEL[state.health.worker.status]}</dd>
          </dl>
        )}
      </section>
    </main>
  );
}
