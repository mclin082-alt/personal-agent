import { GOAL_CATEGORY_ICON, GOAL_CATEGORY_LABEL, type GoalView, repeatLabel } from '@pa/domain';
import { useState } from 'react';
import { confirmGoal, rejectGoal } from '../api/goals.ts';
import { taskErrorText } from '../api/tasks.ts';

const STATUS_TEXT: Record<GoalView['status'], string> = {
  proposed: '',
  active: '已确认，已放进日历和任务列表。',
  done: '目标已达成。',
  dropped: '目标已放弃。',
  rejected: '已忽略。',
};

/** The plan card under the reply that proposed it (ADR 0024). Nothing is created until 确认. */
export function GoalCard({ goal, onChanged }: { goal: GoalView; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { plan } = goal;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(taskErrorText(err));
    } finally {
      setBusy(false);
      onChanged();
    }
  }

  return (
    <div className="proposal goal-card">
      <p className="goal-title">
        {GOAL_CATEGORY_ICON[plan.category]} {plan.title}
        <span className="muted small"> · {GOAL_CATEGORY_LABEL[plan.category]}</span>
      </p>
      <ul className="goal-plan">
        {plan.items.map((i) => (
          <li key={`${i.title}-${i.start}`}>
            <span className="check-static" aria-hidden="true" />
            <span>
              {i.title}
              <span className="muted small">
                {' '}
                {repeatLabel(i) ?? i.date} {i.start}
                {i.end ? `–${i.end}` : ''}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="muted small">
        到 {Number(plan.endDate.slice(5, 7))}月{Number(plan.endDate.slice(8))}日
      </p>
      {goal.status === 'proposed' ? (
        <>
          <div className="row">
            <button type="button" disabled={busy} onClick={() => run(() => confirmGoal(goal.id))}>
              确认
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => run(() => rejectGoal(goal.id))}
            >
              忽略
            </button>
          </div>
          <p className="muted small">要改时间或内容，直接回复我，我会重新给一版。</p>
        </>
      ) : (
        <p className="muted small">{STATUS_TEXT[goal.status]}</p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
