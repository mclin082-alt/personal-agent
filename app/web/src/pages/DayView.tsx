import type { TaskView } from '@pa/domain';
import { type MouseEvent, useEffect, useRef } from 'react';
import {
  HOUR,
  hhmm,
  itemsOn,
  layout,
  minutesOfDay,
  timeText,
  tone,
  WEEKDAY,
  weekdayOf,
  weekOf,
} from './calendar-utils.ts';

const HOURS = Array.from({ length: 24 }, (_, h) => h);

/** A one-hour block drawn where the student tapped, while the form is open (N17). */
export interface Ghost {
  readonly date: string;
  readonly minute: number;
}

export interface GridActions {
  /** Tap an item: open the form. */
  readonly onOpen: (t: TaskView) => void;
  /** Tap an empty slot: a one-hour block at that hour, and the form. */
  readonly onSlot: (date: string, minute: number) => void;
  /** Tap a task's circle: done. */
  readonly onTick: (t: TaskView) => void;
}

/**
 * Days side by side from 0:00 to 24:00 (N17): one column on a phone (日), seven on a wide screen
 * (周). Events are blocks from start to end; tasks are one-line pills with a circle at their time,
 * as Apple does; overlapping items sit side by side. All-day events are in the strip on top.
 */
export function TimeGrid({
  days,
  tasks,
  today,
  ghost,
  showHeader,
  ...act
}: GridActions & {
  days: readonly string[];
  tasks: readonly TaskView[];
  today: string;
  ghost: Ghost | null;
  /** Day names above the columns (week view). */
  showHeader: boolean;
}) {
  const now = new Date();
  const scroller = useRef<HTMLDivElement>(null);
  const nowMin = minutesOfDay(now.toISOString());
  const perDay = days.map((d) => ({ date: d, ...itemsOn(tasks, d) }));
  const first = Math.min(...perDay.flatMap((p) => layout(p.timed, p.date).map((x) => x.start)), 8 * 60);
  const focus = days.includes(today) ? nowMin : first;
  // Open at the current time (or the first item), not at midnight.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-anchor when the days change
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = Math.max(0, (focus / 60 - 1) * HOUR);
  }, [days.join()]);
  const anyAllDay = perDay.some((p) => p.allDay.length > 0);

  function tapSlot(e: MouseEvent<HTMLDivElement>, date: string) {
    if (e.target !== e.currentTarget) return;
    const y = e.nativeEvent.offsetY;
    act.onSlot(date, Math.min(23, Math.max(0, Math.floor(y / HOUR))) * 60);
  }

  return (
    <div className={`cv-grid${days.length > 1 ? ' week' : ''}`} style={{ ['--cols' as string]: days.length }}>
      {showHeader && (
        <div className="cv-grid-head">
          <span />
          {days.map((d) => (
            <span key={d} className={`cv-grid-day${d === today ? ' today' : ''}`}>
              周{WEEKDAY[weekdayOf(d)]} <b>{Number(d.slice(8))}</b>
            </span>
          ))}
        </div>
      )}
      {(anyAllDay || !showHeader) && (
        <div className="cv-allday">
          <span className="cv-allday-label">全天</span>
          {perDay.map((p) => (
            <div key={p.date} className="cv-allday-cell">
              {p.allDay.map((t) => (
                <button key={t.id} type="button" className="cv-allday-item" onClick={() => act.onOpen(t)}>
                  {t.title}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="cv-scroll" ref={scroller}>
        <div className="cv-body" style={{ height: HOUR * 24 }}>
          <div className="cv-hours" aria-hidden="true">
            {HOURS.map((h) => (
              <span key={h} style={{ top: h * HOUR }}>
                {h === 0 ? '' : hhmm(h * 60)}
              </span>
            ))}
          </div>
          {perDay.map((p) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the + button is the keyboard path to add
            // biome-ignore lint/a11y/noStaticElementInteractions: an empty slot is a pointer shortcut, as in Apple Calendar
            <div key={p.date} className="cv-col" onClick={(e) => tapSlot(e, p.date)}>
              {HOURS.map((h) => (
                <span key={h} className="cv-line" style={{ top: h * HOUR }} aria-hidden="true" />
              ))}
              {p.date === today && (
                <div className="cv-now" style={{ top: (nowMin / 60) * HOUR }} aria-hidden="true">
                  {days.length === 1 && <span className="cv-now-label">{hhmm(nowMin)}</span>}
                </div>
              )}
              {layout(p.timed, p.date).map((x) => {
                const pos = {
                  left: `calc(100% * ${x.col / x.cols} + 2px)`,
                  width: `calc(100% / ${x.cols} - 4px)`,
                };
                if (x.task.startAt) {
                  return (
                    <button
                      key={x.task.id}
                      type="button"
                      className={`cv-event${tone(x.task, new Date())}${x.end - x.start < 45 ? ' short' : ''}`}
                      style={{
                        ...pos,
                        top: (x.start / 60) * HOUR + 1,
                        height: ((x.end - x.start) / 60) * HOUR - 2,
                      }}
                      onClick={() => act.onOpen(x.task)}
                    >
                      <span className="cv-title">{x.task.title}</span>
                      {days.length === 1 ? (
                        <span className="cv-sub">
                          {timeText(x.task, p.date)}
                          {x.task.location ? ` · ${x.task.location}` : ''}
                        </span>
                      ) : (
                        // Week columns are narrow: the place only, as in mock-up 6; the time is the block.
                        x.task.location && <span className="cv-sub">{x.task.location}</span>
                      )}
                    </button>
                  );
                }
                return (
                  <div
                    key={x.task.id}
                    className={`cv-task${tone(x.task, now)}`}
                    style={{ ...pos, top: (minutesOfDay(x.task.dueAt as string) / 60) * HOUR - 13 }}
                  >
                    <button
                      type="button"
                      className="check"
                      aria-label={`完成：${x.task.title}`}
                      aria-pressed={x.task.state === 'completed'}
                      disabled={x.task.state === 'completed'}
                      onClick={() => act.onTick(x.task)}
                    />
                    <button type="button" className="cv-task-main" onClick={() => act.onOpen(x.task)}>
                      <span className="cv-title">{x.task.title}</span>
                      {days.length === 1 && <span className="cv-sub">{timeText(x.task)}</span>}
                    </button>
                  </div>
                );
              })}
              {ghost?.date === p.date && (
                <div
                  className="cv-event ghost"
                  style={{ left: 2, right: 2, top: (ghost.minute / 60) * HOUR + 1, height: HOUR - 2 }}
                  aria-hidden="true"
                >
                  <span className="cv-title">新事项</span>
                  <span className="cv-sub">
                    {hhmm(ghost.minute)}–{hhmm(Math.min(ghost.minute + 60, 24 * 60 - 1))}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Seven days above the phone's day view; today filled, the shown day ringed. */
export function WeekStrip({
  date,
  today,
  tasks,
  onPick,
}: {
  date: string;
  today: string;
  tasks: readonly TaskView[];
  onPick: (date: string) => void;
}) {
  return (
    <div className="cv-strip">
      {weekOf(date).map((d) => {
        const n = itemsOn(tasks, d);
        return (
          <button
            key={d}
            type="button"
            className={`cv-strip-day${d === today ? ' today' : ''}${d === date ? ' selected' : ''}`}
            aria-pressed={d === date}
            aria-label={`${Number(d.slice(5, 7))}月${Number(d.slice(8))}日`}
            onClick={() => onPick(d)}
          >
            <span className="cv-strip-wd">{WEEKDAY[weekdayOf(d)]}</span>
            <span className="cv-strip-num">{Number(d.slice(8))}</span>
            <span
              className={`cv-strip-dot${n.allDay.length + n.timed.length ? ' on' : ''}`}
              aria-hidden="true"
            />
          </button>
        );
      })}
    </div>
  );
}
