import { formatShanghai, shanghaiDate, type TaskView } from '@pa/domain';
import { useEffect, useRef } from 'react';
import { completeTask } from '../api/tasks.ts';
import { BackIcon } from '../Icons.tsx';
import { TaskRow } from './TaskRow.tsx';

const HOUR = 56; // px per hour
const PILL_MIN = 15; // half the room a task pill takes on the timeline, in minutes
const HOURS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];

/** Minutes since 00:00 Shanghai time. */
function minutesOfDay(iso: string): number {
  const d = new Date(new Date(iso).getTime() + 8 * 3600_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

/** The minute a task (no start) is shown at: its deadline, or the time a goal habit is due. */
const taskMinute = (t: TaskView) => minutesOfDay(t.dueAt as string);

const hhmm = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;

type Placed = { task: TaskView; start: number; end: number; col: number; cols: number };

/** Side-by-side columns for overlapping blocks, like Apple Calendar. */
function layout(tasks: TaskView[]): Placed[] {
  const items = tasks
    .filter((t) => t.dueAt)
    .map((t) => {
      // A task (no start) is a pill centred on its time; it takes about half an hour of room.
      if (!t.startAt) {
        const at = minutesOfDay(t.dueAt as string);
        return {
          task: t,
          start: Math.max(0, at - PILL_MIN),
          end: Math.min(24 * 60, at + PILL_MIN),
          col: 0,
          cols: 1,
        };
      }
      // An event with no end (start = end, chat round 2) takes half an hour from its start.
      const noEnd = new Date(t.startAt).getTime() === new Date(t.dueAt as string).getTime();
      const end = Math.max(minutesOfDay(t.dueAt as string) + (noEnd ? 2 * PILL_MIN : 0), 15);
      // An appointment runs from its start (same day; one that began yesterday starts at 0:00).
      const start = Math.min(
        end - 15,
        shanghaiDate(new Date(t.startAt)) === shanghaiDate(new Date(t.dueAt as string))
          ? minutesOfDay(t.startAt)
          : 0,
      );
      return { task: t, start: Math.max(0, start), end, col: 0, cols: 1 };
    })
    .sort((a, b) => a.start - b.start);
  let group: Placed[] = [];
  let groupEnd = -1;
  const close = () => {
    const cols = Math.max(1, ...group.map((g) => g.col + 1));
    for (const g of group) g.cols = cols;
    group = [];
  };
  for (const it of items) {
    if (it.start >= groupEnd) close();
    const used = new Set(group.filter((g) => g.end > it.start).map((g) => g.col));
    while (used.has(it.col)) it.col++;
    group.push(it);
    groupEnd = Math.max(groupEnd, it.end);
  }
  close();
  return items;
}

function tone(t: TaskView, now: Date): string {
  if (t.state === 'completed') return 'done';
  return t.dueAt && new Date(t.dueAt) < now ? 'late' : '';
}

/**
 * One day, 0:00 to 24:00, top to bottom (docs/design/ui-muse-style.md). An appointment (startAt
 * set, ADR 0024) is drawn as a block from start to end; a task with only a deadline as a one-line
 * pill with a circle at its time, like Apple's reminders (ADR 0035 design). Timetable classes will
 * be drawn here too once Memory stores them.
 */
export function DayView({
  date,
  today,
  tasks,
  onShift,
  onBack,
  act,
}: {
  date: string;
  today: string;
  tasks: TaskView[];
  onShift: (delta: number) => void;
  onBack: () => void;
  act: (fn: () => Promise<unknown>) => Promise<boolean>;
}) {
  const now = new Date();
  const placed = layout(tasks);
  const anchor = useRef<HTMLDivElement>(null);
  // Start the view at the current time (today) or the first block, not at midnight.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-anchor when the day changes
  useEffect(() => {
    anchor.current?.scrollIntoView({ block: 'start' });
  }, [date]);

  const first = placed[0]?.start;
  const nowMin = minutesOfDay(now.toISOString());
  const focusMin = date === today ? nowMin : (first ?? 8 * 60);
  const [y, m, d] = date.split('-').map(Number);
  const wd = WEEKDAY[new Date(`${date}T12:00:00+08:00`).getDay()];

  return (
    <section>
      <div className="topbar">
        <button type="button" className="icon-btn" aria-label="Back to month" onClick={onBack}>
          <BackIcon />
        </button>
        <h2 className="page-title">
          {m}月{d}日 <span className="muted day-wd">周{wd}</span>
        </h2>
        <div className="row">
          <button type="button" className="icon-btn" aria-label="Previous day" onClick={() => onShift(-1)}>
            ‹
          </button>
          <button type="button" className="icon-btn" aria-label="Next day" onClick={() => onShift(1)}>
            ›
          </button>
        </div>
      </div>
      <p className="muted small day-note">{y}年 · 日程按开始到结束画；待办画在截止时间，点圆圈就完成。</p>

      <div className="timeline" style={{ height: HOUR * 24 }}>
        {HOURS.map((h) => (
          <div key={h} className="tl-hour" style={{ top: h * HOUR }}>
            <span className="tl-label">{h === 0 ? '0:00' : `${h}:00`}</span>
          </div>
        ))}
        <div
          ref={anchor}
          className="tl-anchor"
          style={{ top: Math.max(0, (focusMin / 60 - 1) * HOUR) }}
          aria-hidden="true"
        />
        {date === today && (
          <div className="tl-now" style={{ top: (nowMin / 60) * HOUR }} aria-hidden="true">
            <span className="tl-now-dot" />
          </div>
        )}
        {placed.map((p) =>
          p.task.startAt ? (
            <div
              key={p.task.id}
              // Under 45 minutes there is no room for two lines: title and time share one (B08).
              className={`tl-event ${tone(p.task, now)}${p.end - p.start < 45 ? ' short' : ''}`}
              style={{
                top: (p.start / 60) * HOUR + 1,
                height: ((p.end - p.start) / 60) * HOUR - 2,
                left: `calc(52px + (100% - 52px) * ${p.col / p.cols})`,
                width: `calc((100% - 52px) / ${p.cols} - 3px)`,
              }}
            >
              <span className="tl-title">{p.task.title}</span>
              <span className="tl-time">
                {`${hhmm(p.start)}–${hhmm(p.end)}`}
                {p.task.repeat ? ' ↻' : ''}
                {p.task.location ? ` · ${p.task.location}` : ''}
              </span>
            </div>
          ) : (
            // A task is a one-line pill at its time, ticked in place; it never looks like an event.
            <div
              key={p.task.id}
              className={`tl-task ${tone(p.task, now)}`}
              style={{
                top: (taskMinute(p.task) / 60) * HOUR - 12,
                left: `calc(52px + (100% - 52px) * ${p.col / p.cols})`,
                width: `calc((100% - 52px) / ${p.cols} - 3px)`,
              }}
            >
              <button
                type="button"
                className="check"
                aria-label={`完成 ${p.task.title}`}
                aria-pressed={p.task.state === 'completed'}
                disabled={p.task.state === 'completed'}
                onClick={() => void act(() => completeTask(p.task.id))}
              />
              <span className="tl-title">{p.task.title}</span>
              <span className="tl-time tl-task-time">
                {p.task.goalId ? '' : '截止 '}
                {hhmm(taskMinute(p.task))}
                {p.task.repeat ? ' ↻' : ''}
              </span>
            </div>
          ),
        )}
      </div>

      <h3 className="cal-day-title">
        {formatShanghai(new Date(`${date}T12:00:00+08:00`)).replace(/ \d\d:\d\d$/, '')} · {tasks.length} 项
      </h3>
      {tasks.length === 0 ? (
        <p className="muted small">这一天没有任务。</p>
      ) : (
        <ul className="list">
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} now={now} act={act} />
          ))}
        </ul>
      )}
    </section>
  );
}
