import type { DashboardResponse, TaskView, UsageResponse } from '@pa/domain';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { cancelTask, completeTask, createTask, editTask, taskErrorText } from '../api/tasks.ts';
import { BackIcon } from '../Icons.tsx';
import { CalendarPage } from './CalendarPage.tsx';
import type { Ghost } from './DayView.tsx';
import { GoalsSection } from './GoalsSection.tsx';
import { type Draft, TaskForm } from './TaskForm.tsx';
import { TaskRow } from './TaskRow.tsx';

/** iPad and computer: the week, and the 待办 panel as a column beside the calendar. */
const WIDE = '(min-width: 700px)';

function useWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia?.(WIDE).matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.(WIDE);
    if (!m) return;
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

type Form = { kind: 'task'; task: TaskView } | { kind: 'new'; draft: Draft };
type Panel = 'folded' | 'open' | 'full';

/**
 * The 待办 tab (N17, docs/design/features/ui.md): the calendar is the page; the tasks hang below
 * it on a phone (a foldable panel) and beside it on a wide screen. Adding by hand: + or an empty
 * slot opens the form (a sheet on a phone, the right column on a wide screen). No model call.
 */
export function TasksPage({
  dashboard,
  usage,
  version,
  onChanged,
  startInChat,
  focusTaskId = null,
}: {
  dashboard: DashboardResponse | null;
  usage: UsageResponse | null;
  version: number;
  onChanged: () => void;
  /** Open chat with this text in the field (a goal category). */
  startInChat: (text: string) => void;
  /** A task opened from a reminder (B20): its form opens. */
  focusTaskId?: string | null;
}) {
  const wide = useWide();
  const [form, setForm] = useState<Form | null>(null);
  const [panel, setPanel] = useState<Panel>('open');
  const [goals, setGoals] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const act = useCallback(
    async (fn: () => Promise<unknown>) => {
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
    },
    [onChanged],
  );

  // B20: a tapped reminder opens its item.
  useEffect(() => {
    if (!focusTaskId || !dashboard) return;
    const all = [...dashboard.overdue, ...dashboard.today, ...dashboard.upcoming, ...dashboard.noDue];
    const t = all.find((x) => x.id === focusTaskId);
    if (t) setForm({ kind: 'task', task: t });
  }, [focusTaskId, dashboard]);

  const ghost: Ghost | null =
    form?.kind === 'new' && form.draft.minute !== null
      ? { date: form.draft.date, minute: form.draft.minute }
      : null;

  const formView = form && (
    <TaskForm
      key={form.kind === 'task' ? form.task.id : `${form.draft.date}-${form.draft.minute}`}
      task={form.kind === 'task' ? form.task : null}
      draft={form.kind === 'new' ? form.draft : null}
      onClose={() => setForm(null)}
      onSubmit={(fields, repeat) =>
        act(() => (form.kind === 'task' ? editTask(form.task.id, fields) : createTask(fields, repeat)))
      }
      {...(form.kind === 'task' ? { onDelete: () => act(() => cancelTask(form.task.id)) } : {})}
    />
  );

  const todo = (
    <TodoPanel
      data={dashboard}
      usage={usage}
      state={wide ? 'full' : panel}
      wide={wide}
      onState={setPanel}
      onOpen={(t) => setForm({ kind: 'task', task: t })}
      act={act}
      goals={goals}
      onGoals={setGoals}
      goalsView={<GoalsSection version={version} onChanged={onChanged} startInChat={startInChat} />}
    />
  );

  return (
    <section className={`cv-shell${wide ? ' wide' : ''} panel-${wide ? 'side' : panel}`}>
      <CalendarPage
        wide={wide}
        version={version}
        ghost={ghost}
        onOpen={(t) => setForm({ kind: 'task', task: t })}
        onSlot={(date, minute) => setForm({ kind: 'new', draft: { date, minute } })}
        onAdd={(date) => setForm({ kind: 'new', draft: { date, minute: null } })}
        onView={(v) => {
          // Phone: the month's day list needs the room (mock-up 2); the panel folds to one line.
          if (!wide) setPanel(v === 'month' ? 'folded' : 'open');
        }}
        onTick={(t) => void act(() => completeTask(t.id))}
      />
      {error && (
        <p className="error cv-error" role="alert">
          {error}
        </p>
      )}
      {wide ? <aside className="cv-side">{formView ?? todo}</aside> : todo}
      {!wide && formView && (
        <div className="cv-sheet" role="dialog" aria-modal="true" aria-label="事项">
          {formView}
        </div>
      )}
    </section>
  );
}

/** 已过期 (red), 今天, 接下来: tasks only (events live in the calendar). The 目标 row on top. */
function TodoPanel({
  data,
  usage,
  state,
  wide,
  onState,
  onOpen,
  act,
  goals,
  onGoals,
  goalsView,
}: {
  data: DashboardResponse | null;
  usage: UsageResponse | null;
  state: Panel;
  wide: boolean;
  onState: (s: Panel) => void;
  onOpen: (t: TaskView) => void;
  act: (fn: () => Promise<unknown>) => Promise<boolean>;
  goals: boolean;
  onGoals: (on: boolean) => void;
  goalsView: ReactNode;
}) {
  const now = data ? new Date(data.now) : new Date();
  const only = (l: readonly TaskView[] | undefined) => (l ?? []).filter((t) => !t.startAt);
  const sections = [
    { key: 'overdue', label: '已过期', items: only(data?.overdue), tone: ' red' },
    { key: 'today', label: '今天', items: only(data?.today), tone: '' },
    { key: 'upcoming', label: '接下来', items: [...only(data?.upcoming), ...only(data?.noDue)], tone: '' },
  ];
  const count = (k: string) => sections.find((s) => s.key === k)?.items.length ?? 0;
  const next = (s: Panel): Panel => (s === 'folded' ? 'open' : s === 'open' ? 'full' : 'folded');
  return (
    <section className="cv-panel" aria-label="待办">
      {!wide && (
        <button
          type="button"
          className="cv-handle"
          aria-label={state === 'folded' ? '展开待办' : state === 'open' ? '待办全屏' : '收起待办'}
          aria-expanded={state !== 'folded'}
          onClick={() => onState(next(state))}
        >
          <span />
        </button>
      )}
      <div className="cv-panel-head">
        {goals ? (
          <button type="button" className="icon-btn" aria-label="返回待办" onClick={() => onGoals(false)}>
            <BackIcon />
          </button>
        ) : null}
        <b>{goals ? '目标' : '待办'}</b>
        {!goals && (
          <span className="muted small">
            {count('overdue') > 0 && <span className="cv-red">过期 {count('overdue')} · </span>}今天{' '}
            {count('today')} · 接下来 {count('upcoming')}
          </span>
        )}
      </div>
      {state !== 'folded' && (
        <div className="cv-panel-body">
          {goals ? (
            goalsView
          ) : (
            <>
              <button type="button" className="cv-goals-row" onClick={() => onGoals(true)}>
                <span>目标</span>
                <span className="muted">›</span>
              </button>
              {!data && <p className="muted small">加载中…</p>}
              {data &&
                sections.map((s) =>
                  s.items.length === 0 ? null : (
                    <div key={s.key} className="cv-panel-section">
                      <h3 className={`cv-panel-title${s.tone}`}>{s.label}</h3>
                      <ul className="list">
                        {s.items.map((t) => (
                          <TaskRow key={t.id} task={t} now={now} act={act} onOpen={onOpen} />
                        ))}
                      </ul>
                    </div>
                  ),
                )}
              {data && sections.every((s) => s.items.length === 0) && (
                <p className="muted small">没有待办。点 + 添加，或在「对话」里发通知。</p>
              )}
              {usage && (
                <p className="muted small">
                  今日自动识别 {usage.day.used}/{usage.day.limit} · 本周 {usage.week.used}/{usage.week.limit}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
