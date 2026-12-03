import {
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
import { ChevronIcon } from '../Icons.tsx';
import { formatWhen } from './TaskForm.tsx';
import { TaskRow } from './TaskRow.tsx';

/**
 * What the "+" of a category puts into the chat field: one complete example goal (what, by when,
 * where they are now, how much time they have), so the assistant can plan at once. The student
 * edits it before sending. Product text (owner, 2026-11-12).
 */
const STARTER: Record<GoalCategory, string> = {
  academics:
    '我在准备山东省考，这个月想把行测 + 申论的模考总分从 110 分提到 130 分。工作日每天能学 3 小时，周末 6 小时。帮我定个计划。',
  career:
    '我想在明年 1 月底前拿到一份暑期实习 offer，方向是互联网产品岗。现在还没有简历，也没投过。每周能花 8 小时。帮我定个计划。',
  health:
    '我想一个月内减重 3 公斤，现在 62 公斤。每周一、三、五晚上 7 点能去健身房，饮食在食堂解决。帮我定个计划。',
  productivity:
    '我想把作息调成晚上 12 点前睡、早上 7 点起，先坚持 3 周。现在一般 2 点才睡、10 点起。帮我定个计划。',
  finance: '我每月生活费 2000 元，想在这学期结束前存下 1500 元，还想养成记账的习惯。帮我定个计划。',
  interests:
    '我想在寒假前用吉他弹会《晴天》，现在只会 C、G、Am、F 四个和弦。每天晚上能练 30 分钟。帮我定个计划。',
  relationships: '这学期我想和家里多联系：每周给爸妈打一次电话，每月和室友一起吃一次饭。帮我排进日历。',
  other: '我想在 12 月底前考过驾照科目一，现在还没开始看题。每天能抽 40 分钟。帮我定个计划。',
};

/** Category order on the page: the ones students reach for first. */
const CATEGORY_ORDER: readonly GoalCategory[] = [
  'academics',
  'career',
  'health',
  'productivity',
  'finance',
  'interests',
  'relationships',
  'other',
];

const endText = (d: string) => `${Number(d.slice(5, 7))}月${Number(d.slice(8))}日`;

/**
 * The Goals tab (ADR 0044, Muse's Goals page): 正在跟, one row per goal with a check box and a
 * status line, then 新建目标 by category. A goal is created in chat; its tasks live in the
 * calendar and the task list like any other.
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
    <section className="m-page goals-page">
      <h1 className="m-title">目标</h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {goals !== null && active.length > 0 && (
        <>
          <h2 className="m-tracking">
            <span className="m-live" aria-hidden="true" />
            正在跟
          </h2>
          <ul className="list-plain goal-list">
            {active.map((g) => (
              <GoalItem key={g.id} goal={g} act={act} version={version} />
            ))}
          </ul>
        </>
      )}
      {goals !== null && active.length === 0 && (
        <p className="muted small">还没有在跟的目标。从下面选一类，我会拆成每天 / 每周要做的事，放进日历。</p>
      )}

      <h2 className="m-subtitle">新建目标</h2>
      <ul className="list-plain m-rows">
        {CATEGORY_ORDER.map((c) => (
          <li key={c}>
            <button type="button" className="m-row" onClick={() => startInChat(STARTER[c])}>
              <span className="m-row-icon" aria-hidden="true">
                {GOAL_CATEGORY_ICON[c]}
              </span>
              <span className="m-row-label">{GOAL_CATEGORY_LABEL[c]}</span>
              <ChevronIcon />
            </button>
          </li>
        ))}
      </ul>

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
            <ul className="list-plain goal-list">
              {closed.map((g) => (
                <li key={g.id} className="goal closed">
                  <span className="goal-check done" aria-hidden="true" />
                  <span className="goal-text">
                    <span className="goal-title">{g.plan.title}</span>
                    <span className="goal-status">
                      {g.status === 'done' ? '已完成' : '已放弃'} · 共打勾 {g.progress.done} /{' '}
                      {g.progress.total}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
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
      <button
        type="button"
        className="goal-check"
        aria-label={`目标达成：${plan.title}`}
        onClick={() => {
          if (window.confirm(`「${plan.title}」达成了吗？还没到时间的打卡会从日历里取消。`))
            void act(() => finishGoal(goal.id));
        }}
      />
      <button type="button" className="goal-text" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="goal-title">{plan.title}</span>
        <span className="goal-status">
          本周完成 {p.weekDone} / {p.weekTotal} ·{' '}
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
