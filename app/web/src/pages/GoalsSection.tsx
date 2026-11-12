import {
  GOAL_CATEGORIES,
  GOAL_CATEGORY_ICON,
  GOAL_CATEGORY_LABEL,
  type GoalCategory,
  type GoalView,
  repeatLabel,
  type TaskView,
} from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import { dropGoal, fetchGoals, fetchGoalTasks, finishGoal } from '../api/goals.ts';
import { taskErrorText } from '../api/tasks.ts';
import { formatWhen } from './TaskForm.tsx';
import { TaskRow } from './TaskRow.tsx';

/** What the "+" of a category puts into the chat field. Product text. */
const STARTER: Record<GoalCategory, string> = {
  health: '我想定一个健康目标：',
  relationships: '我想定一个人际关系的目标：',
  finance: '我想定一个理财目标：',
  career: '我想定一个职业 / 实习的目标：',
  interests: '我想定一个兴趣爱好的目标：',
  productivity: '我想定一个效率 / 习惯的目标：',
  academics: '我想定一个学业目标（考试、证书、课程）：',
  other: '我想定一个目标：',
};

const endText = (d: string) => `${Number(d.slice(5, 7))}月${Number(d.slice(8))}日`;

/**
 * Goals, at the top of the Tasks page (B05: Goals and Tasks felt like one thing, so the Goals tab
 * is gone). Goals answer "why and how far", the task list below "what now". Layout from Muse
 * (ADR 0024): goals being tracked, then "＋ 新目标" opens the categories. A goal is created in chat;
 * its tasks live in the calendar and the task list like any other.
 */
export function GoalsSection({
  version,
  onChanged,
  startInChat,
}: {
  version: number;
  onChanged: () => void;
  startInChat: (text: string) => void;
}) {
  const [goals, setGoals] = useState<GoalView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      setGoals(await fetchGoals());
      setError(null);
    } catch (err) {
      setError(taskErrorText(err));
    }
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when tasks change elsewhere (version)
  useEffect(() => {
    void load();
  }, [load, version]);

  async function act(fn: () => Promise<unknown>) {
    try {
      await fn();
      return true;
    } catch (err) {
      setError(taskErrorText(err));
      return false;
    } finally {
      onChanged();
      void load();
    }
  }

  const active = goals?.filter((g) => g.status === 'active') ?? [];
  const closed = goals?.filter((g) => g.status === 'done' || g.status === 'dropped') ?? [];

  return (
    <div className="section goals-section">
      <div className="goals-head">
        <h3 className="section-title">目标</h3>
        <button
          type="button"
          className="link"
          onClick={() => setCreating((v) => !v)}
          aria-expanded={creating}
        >
          {creating ? '收起' : '＋ 新目标'}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {goals !== null && active.length > 0 && (
        <ul className="goal-list">
          {active.map((g) => (
            <GoalItem key={g.id} goal={g} act={act} version={version} />
          ))}
        </ul>
      )}
      {goals !== null && active.length === 0 && !creating && (
        <p className="muted small">
          想坚持一件事（健身、考证、早起）？点「＋ 新目标」，我会拆成每天 / 每周要做的事，放进日历。
        </p>
      )}

      {creating && (
        <div className="goal-cats">
          {GOAL_CATEGORIES.map((c) => (
            <button key={c} type="button" className="goal-cat" onClick={() => startInChat(STARTER[c])}>
              <span aria-hidden="true">{GOAL_CATEGORY_ICON[c]}</span> {GOAL_CATEGORY_LABEL[c]}
              <span className="goal-plus" aria-hidden="true">
                ＋
              </span>
            </button>
          ))}
        </div>
      )}

      {closed.length > 0 && (
        <div>
          <button
            type="button"
            className="link"
            onClick={() => setShowClosed((v) => !v)}
            aria-expanded={showClosed}
          >
            已结束的目标（{closed.length}）
          </button>
          {showClosed && (
            <ul className="goal-list">
              {closed.map((g) => (
                <li key={g.id} className="goal closed">
                  <span className="goal-title">
                    {GOAL_CATEGORY_ICON[g.plan.category]} {g.plan.title}
                  </span>
                  <span className="muted small">
                    {g.status === 'done' ? '已完成' : '已放弃'} · 共打勾 {g.progress.done} /{' '}
                    {g.progress.total}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function GoalItem({
  goal,
  act,
  version,
}: {
  goal: GoalView;
  act: (fn: () => Promise<unknown>) => Promise<boolean>;
  version: number;
}) {
  const [open, setOpen] = useState(false);
  const [tasks, setTasks] = useState<TaskView[] | null>(null);
  const { progress: p, plan } = goal;
  const pct = p.weekTotal === 0 ? 0 : Math.round((p.weekDone / p.weekTotal) * 100);
  const now = new Date();

  // biome-ignore lint/correctness/useExhaustiveDependencies: reload the list when tasks change
  useEffect(() => {
    if (!open) return;
    fetchGoalTasks(goal.id)
      .then(setTasks)
      .catch(() => setTasks([]));
  }, [open, goal.id, version]);

  const upcoming = (tasks ?? [])
    .filter(
      (t) => t.state !== 'cancelled' && t.dueAt && new Date(t.dueAt) >= new Date(now.getTime() - 86_400_000),
    )
    .slice(0, 7);

  return (
    <li className="goal">
      <button type="button" className="goal-main" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="goal-title">
          {GOAL_CATEGORY_ICON[plan.category]} {plan.title}
        </span>
        <span className="goal-bar" aria-hidden="true">
          <i style={{ width: `${pct}%` }} />
        </span>
        <span className="muted small">
          本周 {p.weekDone} / {p.weekTotal}
          {goal.lastDone ? ` · 最近完成：${goal.lastDone.title}` : ''}
        </span>
        <span className="muted small">
          {goal.next ? `下一步：${goal.next.title}，${formatWhen(goal.next)}` : '没有待做的了'} · 到{' '}
          {endText(plan.endDate)}
        </span>
      </button>
      {open && (
        <div className="goal-detail">
          <p className="small muted">计划：</p>
          <ul className="small goal-plan">
            {plan.items.map((i) => (
              <li key={`${i.title}-${i.start}`}>
                {i.title}（{repeatLabel(i) ?? i.date} {i.start}
                {i.end ? `–${i.end}` : ''}）
              </li>
            ))}
          </ul>
          <p className="small muted">接下来：</p>
          {tasks === null ? (
            <p className="muted small">加载中…</p>
          ) : (
            <ul className="list">
              {upcoming.map((t) => (
                <TaskRow key={t.id} task={t} now={now} act={act} />
              ))}
            </ul>
          )}
          <div className="row">
            <button type="button" className="secondary" onClick={() => act(() => finishGoal(goal.id))}>
              目标达成
            </button>
            <button type="button" className="secondary" onClick={() => act(() => dropGoal(goal.id))}>
              放弃目标
            </button>
          </div>
          <p className="muted small">达成或放弃后，还没到时间的打卡会从日历里取消。</p>
        </div>
      )}
    </li>
  );
}
