import type { TaskView, UsageResponse } from '@pa/domain';
import { formatShanghai } from '@pa/domain';
import { useState } from 'react';
import { cancelTask, completeTask, createTask, editTask, taskErrorText } from '../api/tasks.ts';
import { formatDue, TaskForm, TYPE_LABEL } from './TaskForm.tsx';

const EMPTY = { type: 'submit', title: '', dueAt: null, location: null, requirements: null } as const;

export function TasksPage({
  tasks,
  usage,
  onChanged,
}: {
  tasks: TaskView[];
  usage: UsageResponse | null;
  onChanged: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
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

  return (
    <section>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {tasks.length === 0 && !adding && <p className="muted">还没有待办任务。</p>}
      <ul className="tasks">
        {tasks.map((t) => (
          <li key={t.id} className="card">
            {editingId === t.id ? (
              <TaskForm
                initial={t}
                submitLabel="保存"
                onCancel={() => setEditingId(null)}
                onSubmit={async (fields) => {
                  if (await act(() => editTask(t.id, fields))) setEditingId(null);
                }}
              />
            ) : (
              <>
                <p>
                  <span className="tag">{TYPE_LABEL[t.type]}</span> {t.title}
                </p>
                <p className="muted small">
                  {formatDue(t.dueAt)}
                  {t.location ? ` · ${t.location}` : ''}
                </p>
                {t.requirements && <p className="small">{t.requirements}</p>}
                <div className="row">
                  <button type="button" onClick={() => act(() => completeTask(t.id))}>
                    完成
                  </button>
                  <button type="button" className="secondary" onClick={() => setEditingId(t.id)}>
                    编辑
                  </button>
                  <button type="button" className="secondary" onClick={() => act(() => cancelTask(t.id))}>
                    取消任务
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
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
        <button type="button" className="secondary" onClick={() => setAdding(true)}>
          手动添加任务
        </button>
      )}
      {usage && (
        <p className="muted small">
          今日自动识别 {usage.day.used}/{usage.day.limit} · 本周 {usage.week.used}/{usage.week.limit}
          {usage.day.used >= usage.day.limit && `（${formatShanghai(new Date(usage.day.resetsAt))} 恢复）`}
        </p>
      )}
    </section>
  );
}
