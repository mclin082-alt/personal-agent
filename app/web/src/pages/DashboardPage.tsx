import type { DashboardResponse, TaskView, UsageResponse } from '@pa/domain';
import { formatShanghai } from '@pa/domain';
import { useState } from 'react';
import { completeTask, createTask, taskErrorText } from '../api/tasks.ts';
import { TaskForm } from './TaskForm.tsx';
import { TaskRow } from './TaskRow.tsx';

const EMPTY = {
  type: 'submit',
  title: '',
  dueAt: null,
  startAt: null,
  location: null,
  requirements: null,
} as const;

type SectionKey = 'overdue' | 'today' | 'upcoming' | 'noDue';
const SECTIONS: { key: SectionKey; label: string; tone: string }[] = [
  { key: 'overdue', label: '已过期', tone: 'red' },
  { key: 'today', label: '今天', tone: 'blue' },
  { key: 'upcoming', label: '计划', tone: 'orange' },
  { key: 'noDue', label: '无截止时间', tone: 'gray' },
];

/**
 * Home page (F14). The Web phase sends no reminders (ADR 0016), so this is where a student
 * sees what is late, what is due today and what is coming, and what is waiting on them.
 */
export function DashboardPage({
  data,
  usage,
  onChanged,
  openChat,
  focusTaskId = null,
}: {
  data: DashboardResponse | null;
  usage: UsageResponse | null;
  onChanged: () => void;
  openChat: () => void;
  /** A task opened from a reminder (B20). */
  focusTaskId?: string | null;
}) {
  const [adding, setAdding] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      return true;
    } catch (err) {
      setError(taskErrorText(err));
      return false;
    } finally {
      onChanged();
    }
  }

  if (!data) return <p className="muted">加载中…</p>;
  const now = new Date(data.now);
  const waiting = data.pending.length + data.followUps.length;
  const total = data.overdue.length + data.today.length + data.upcoming.length + data.noDue.length;

  return (
    <section>
      <div className="summary">
        {SECTIONS.slice(0, 3).map((s) => (
          <a key={s.key} className={`summary-card ${s.tone}`} href={`#sec-${s.key}`}>
            <span className="summary-label">{s.label}</span>
            <span className="summary-count">{data[s.key].length}</span>
          </a>
        ))}
        <a className="summary-card purple" href="#sec-waiting">
          <span className="summary-label">待处理</span>
          <span className="summary-count">{waiting}</span>
        </a>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {waiting > 0 && (
        <div id="sec-waiting" className="section">
          <h2 className="section-title purple">待处理</h2>
          <ul className="list">
            {data.pending.map((p) => (
              <li key={p.proposalId} className="task-row">
                <span className="dot purple" aria-hidden="true" />
                <button type="button" className="task-main" onClick={openChat}>
                  <span className="task-title">{p.title}</span>
                  <span className="task-sub">
                    {p.needsInfo && p.question ? p.question : '等你确认'}
                    {p.dueAt ? ` · ${formatShanghai(new Date(p.dueAt))}` : ''}
                  </span>
                </button>
              </li>
            ))}
            {data.followUps.map((t) => (
              <FollowUpRow key={t.id} task={t} act={act} />
            ))}
          </ul>
        </div>
      )}

      {focusTaskId && !SECTIONS.some((s) => data[s.key].some((t) => t.id === focusTaskId)) && (
        <p className="muted small">这个任务已经完成或取消了。</p>
      )}

      {total === 0 && waiting === 0 && (
        <p className="muted empty">没有待办。把收到的通知发到「对话」，确认后就会出现在这里。</p>
      )}

      {SECTIONS.map((s) =>
        data[s.key].length === 0 ? null : (
          <div key={s.key} id={`sec-${s.key}`} className="section">
            <h2 className={`section-title ${s.tone}`}>{s.label}</h2>
            <ul className="list">
              {data[s.key].map((t) => (
                <TaskRow key={t.id} task={t} now={now} act={act} focused={t.id === focusTaskId} />
              ))}
            </ul>
          </div>
        ),
      )}

      {adding ? (
        <div className="card">
          <TaskForm
            initial={EMPTY}
            submitLabel="添加"
            onCancel={() => setAdding(false)}
            onSubmit={async (fields) => {
              if (await act(() => createTask(fields))) setAdding(false);
            }}
          />
        </div>
      ) : (
        <button type="button" className="link add" onClick={() => setAdding(true)}>
          ＋ 新任务
        </button>
      )}

      {data.recentlyDone.length > 0 && (
        <div className="section">
          <button
            type="button"
            className="link"
            onClick={() => setShowDone((v) => !v)}
            aria-expanded={showDone}
          >
            {showDone ? '隐藏' : '显示'}最近完成（{data.recentlyDone.length}）
          </button>
          {showDone && (
            <ul className="list">
              {data.recentlyDone.map((t) => (
                <TaskRow key={t.id} task={t} now={now} act={act} readOnly />
              ))}
            </ul>
          )}
        </div>
      )}

      {usage && (
        <p className="muted small">
          今日自动识别 {usage.day.used}/{usage.day.limit} · 本周 {usage.week.used}/{usage.week.limit}
        </p>
      )}
    </section>
  );
}

/** "Did you finish?" (state follow_up). S5 adds the "didn't make it" answer and auto-archive. */
function FollowUpRow({
  task,
  act,
}: {
  task: TaskView;
  act: (fn: () => Promise<unknown>) => Promise<boolean>;
}) {
  return (
    <li className="task-row">
      <span className="dot purple" aria-hidden="true" />
      <div className="task-body">
        <span className="task-title">{task.title}</span>
        <span className="task-sub">已过截止时间，完成了吗？</span>
        <div className="row">
          <button type="button" onClick={() => act(() => completeTask(task.id))}>
            已完成
          </button>
        </div>
      </div>
    </li>
  );
}
