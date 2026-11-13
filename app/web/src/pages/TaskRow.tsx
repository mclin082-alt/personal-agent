import type { TaskFields, TaskView } from '@pa/domain';
import { useEffect, useRef, useState } from 'react';
import { putTaskAlert } from '../api/reminders.ts';
import { cancelTask, completeTask, editTask } from '../api/tasks.ts';
import { formatWhen, TaskForm, TYPE_LABEL } from './TaskForm.tsx';

/** Seconds a ticked task waits before it is really completed; tapping again undoes it. */
const UNDO_MS = 2500;

function due(t: TaskView, now: Date): { text: string; late: boolean } {
  if (!t.dueAt) return { text: '无截止时间', late: false };
  const d = new Date(t.dueAt);
  const repeat = t.repeat ? ` · ↻ ${t.repeat}` : '';
  return { text: `${formatWhen(t)}${repeat}`, late: d < now && t.state !== 'completed' };
}

const ALERT_CHOICES: readonly [string, string][] = [
  ['default', '默认'],
  ['0', '准点'],
  ['5', '提前 5 分钟'],
  ['10', '提前 10 分钟'],
  ['15', '提前 15 分钟'],
  ['30', '提前 30 分钟'],
  ['60', '提前 1 小时'],
  ['120', '提前 2 小时'],
  ['1440', '提前 1 天'],
  ['2880', '提前 2 天'],
  ['off', '不提醒'],
];

function alertValue(t: TaskView): string {
  if (t.alertOff) return 'off';
  return t.alertMinutes === null ? 'default' : String(t.alertMinutes);
}

/** The item's own reminder (ADR 0035), like Apple's "Alert" row. */
function AlertRow({ task, act }: { task: TaskView; act: (fn: () => Promise<unknown>) => Promise<boolean> }) {
  const value = alertValue(task);
  const choices = ALERT_CHOICES.some(([v]) => v === value)
    ? ALERT_CHOICES
    : [...ALERT_CHOICES, [value, `提前 ${value} 分钟`] as [string, string]];
  return (
    <label className="task-alert small">
      提醒
      <select
        value={value}
        onChange={(e) => {
          const v = e.target.value;
          void act(() =>
            putTaskAlert(task.id, v === 'default' || v === 'off' ? null : Number(v), v === 'off'),
          );
        }}
      >
        {choices.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * One task, list style: a circle to tick it off, title, deadline (red when passed) and place.
 * Tapping the row opens the details with edit and cancel.
 */
export function TaskRow({
  task,
  now,
  act,
  readOnly = false,
  focused = false,
}: {
  task: TaskView;
  now: Date;
  act: (fn: () => Promise<unknown>) => Promise<boolean>;
  readOnly?: boolean;
  /** Opened from a reminder (B20): shown expanded and scrolled into view. */
  focused?: boolean;
}) {
  const [open, setOpen] = useState(focused);
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!focused) return;
    setOpen(true);
    row.current?.scrollIntoView({ block: 'center' });
  }, [focused]);
  const [editing, setEditing] = useState(false);
  const [ticking, setTicking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const done = task.state === 'completed';
  const d = due(task, now);

  function tick() {
    if (ticking) {
      if (timer.current) clearTimeout(timer.current);
      setTicking(false);
      return;
    }
    setTicking(true);
    timer.current = setTimeout(() => {
      void act(() => completeTask(task.id));
    }, UNDO_MS);
  }

  if (editing) {
    return (
      <li className="task-row editing">
        <TaskForm
          initial={task}
          submitLabel="保存"
          onCancel={() => setEditing(false)}
          onSubmit={async (fields: TaskFields) => {
            if (await act(() => editTask(task.id, fields))) setEditing(false);
          }}
        />
      </li>
    );
  }

  return (
    <li ref={row} className={`task-row${ticking || done ? ' checked' : ''}${focused ? ' focused' : ''}`}>
      <button
        type="button"
        className="check"
        aria-label={ticking ? `撤销完成 ${task.title}` : `完成 ${task.title}`}
        aria-pressed={ticking || done}
        disabled={readOnly || done}
        onClick={tick}
      />
      <div className="task-body">
        <button type="button" className="task-main" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <span className="task-title">{task.title}</span>
          <span className={`task-sub${d.late ? ' late' : ''}`}>
            {d.text}
            {task.location ? ` · ${task.location}` : ''}
          </span>
        </button>
        {ticking && <span className="task-sub">已完成，点圆圈可撤销</span>}
        {open && !ticking && (
          <div className="task-detail">
            <p className="small">
              <span className="tag">{TYPE_LABEL[task.type]}</span>
              {task.requirements ? ` ${task.requirements}` : ''}
            </p>
            {!readOnly && !done && (task.dueAt || task.startAt) && <AlertRow task={task} act={act} />}
            {!readOnly && !done && (
              <div className="row">
                <button type="button" className="secondary" onClick={() => setEditing(true)}>
                  编辑
                </button>
                <button type="button" className="secondary" onClick={() => act(() => cancelTask(task.id))}>
                  取消任务
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
