import type { TaskView } from '@pa/domain';
import { useEffect, useRef, useState } from 'react';
import { cancelTask, completeTask, editTask } from '../api/tasks.ts';
import { formatWhen, TaskForm } from './TaskForm.tsx';

/** Seconds a ticked task waits before it is really completed; tapping again undoes it. */
const UNDO_MS = 2500;

function due(t: TaskView, now: Date, short: boolean): { text: string; late: boolean } {
  if (!t.dueAt) return { text: '无截止时间', late: false };
  const d = new Date(t.dueAt);
  const repeat = t.repeat ? ` · ↻ ${t.repeat}` : '';
  return {
    text: `${short ? shortWhen(t, now) : formatWhen(t)}${repeat}`,
    late: d < now && t.state !== 'completed',
  };
}

/** `昨天 18:00`, `今天 12:00`, `周五 23:59`, `11月30日 09:00` (the 待办 panel, N17). */
function shortWhen(t: TaskView, now: Date): string {
  const at = new Date((t.startAt ?? t.dueAt) as string);
  const full = formatWhen(t);
  const time = t.allDay && !t.startAt ? '23:59' : full.slice(-5);
  const day = (x: Date) => Math.floor((x.getTime() + 8 * 3_600_000) / 86_400_000);
  const diff = day(at) - day(now);
  if (diff === 0) return `今天 ${time}`;
  if (diff === -1) return `昨天 ${time}`;
  if (diff === 1) return `明天 ${time}`;
  if (diff > 1 && diff < 7) return `${full.split(' ')[1]} ${time}`;
  return `${full.split(' ')[0]} ${time}`;
}

/**
 * One item, list style: a circle to tick it off, title and time (red when passed). With
 * `onOpen` (the 待办 panel, N17) a tap opens the form; without it (a goal's list) the row opens
 * in place with the same form.
 */
export function TaskRow({
  task,
  now,
  act,
  readOnly = false,
  focused = false,
  onOpen,
}: {
  task: TaskView;
  now: Date;
  act: (fn: () => Promise<unknown>) => Promise<boolean>;
  readOnly?: boolean;
  /** Opened from a reminder (B20): shown and scrolled into view. */
  focused?: boolean;
  onOpen?: (t: TaskView) => void;
}) {
  const [editing, setEditing] = useState(false);
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!focused) return;
    row.current?.scrollIntoView({ block: 'center' });
  }, [focused]);
  const [ticking, setTicking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const done = task.state === 'completed';
  const d = due(task, now, !!onOpen);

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
          task={task}
          onClose={() => setEditing(false)}
          onSubmit={(fields) => act(() => editTask(task.id, fields))}
          onDelete={() => act(() => cancelTask(task.id))}
        />
      </li>
    );
  }

  return (
    <li ref={row} className={`task-row${ticking || done ? ' checked' : ''}${focused ? ' focused' : ''}`}>
      <button
        type="button"
        className={`check${d.late ? ' late' : ''}`}
        aria-label={ticking ? `撤销完成：${task.title}` : `完成：${task.title}`}
        aria-pressed={ticking || done}
        disabled={readOnly || done || !!task.startAt}
        hidden={!!task.startAt}
        onClick={tick}
      />
      <button
        type="button"
        className="task-main"
        disabled={readOnly}
        onClick={() => (onOpen ? onOpen(task) : setEditing(true))}
      >
        <span className="task-title">{task.title}</span>
        <span className={`task-sub${d.late ? ' late' : ''}`}>
          {ticking ? '已完成，点圆圈可撤销' : d.text}
          {!ticking && task.location ? ` · ${task.location}` : ''}
        </span>
      </button>
    </li>
  );
}
