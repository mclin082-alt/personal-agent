import { monthGrid, shanghaiDate, shiftMonth, type TaskView } from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import { fetchCalendar, taskErrorText } from '../api/tasks.ts';
import { PlusIcon } from '../Icons.tsx';
import {
  addDays,
  dayTitle,
  isTask,
  itemsOn,
  monthsOf,
  timeText,
  tone,
  WEEKDAY,
  weekOf,
} from './calendar-utils.ts';
import { type Ghost, type GridActions, TimeGrid, WeekStrip } from './DayView.tsx';
import { WeekView } from './WeekView.tsx';

export type CalendarView = 'day' | 'week' | 'month';

/**
 * The calendar is the page of the 待办 tab (N17, docs/design/features/ui.md). A phone opens on
 * today's day view with a week strip and has 日 / 月; iPad and computer open on the week and have
 * 日 / 周 / 月. No year view. Everything is drawn from the saved rows.
 */
export function CalendarPage({
  wide,
  version,
  ghost,
  onAdd,
  onView,
  ...act
}: GridActions & {
  wide: boolean;
  version: number;
  ghost: Ghost | null;
  /** + : a new item on this day (no hour tapped). */
  onAdd: (date: string) => void;
  /** The view changed (a phone folds the 待办 panel for the month, mock-up 2). */
  onView?: (view: CalendarView) => void;
}) {
  const today = shanghaiDate(new Date());
  const [view, setViewState] = useState<CalendarView>(wide ? 'week' : 'day');
  const setView = (v: CalendarView) => {
    setViewState(v);
    onView?.(v);
  };
  const [date, setDate] = useState(today);
  const [byMonth, setByMonth] = useState<Record<string, TaskView[]>>({});
  const [error, setError] = useState<string | null>(null);
  // A phone has no week view: turning the screen narrow falls back to the day.
  useEffect(() => {
    if (!wide && view === 'week') setViewState('day');
  }, [wide, view]);

  const months =
    view === 'month'
      ? [date.slice(0, 7)]
      : monthsOf(view === 'week' ? weekOf(date) : [date, ...weekOf(date)]);
  const load = useCallback(async (ms: readonly string[]) => {
    try {
      const got = await Promise.all(
        ms.map(async (m) => [m, Object.values((await fetchCalendar(m)).days).flat()] as const),
      );
      setByMonth((old) => ({ ...old, ...Object.fromEntries(got) }));
      setError(null);
    } catch (err) {
      setError(taskErrorText(err));
    }
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when items change elsewhere (version)
  useEffect(() => {
    void load(months);
  }, [months.join(), load, version]);
  const tasks = [
    ...new Map(
      Object.values(byMonth)
        .flat()
        .map((t) => [t.id, t]),
    ).values(),
  ];

  const step = (n: number) => {
    if (view === 'month') setDate(`${shiftMonth(date.slice(0, 7), n)}-01`);
    else setDate(addDays(date, n * (view === 'week' ? 7 : 1)));
  };
  const [y, mo] = (view === 'month' ? date.slice(0, 7) : date).split('-').map(Number);
  const views: CalendarView[] = wide ? ['day', 'week', 'month'] : ['day', 'month'];

  return (
    <div className="cv-main">
      <div className="cv-head">
        <h2 className="cv-title-month">
          {mo}月 <span className="muted">{y}</span>
        </h2>
        <div className="cv-nav">
          <button type="button" className="cv-arrow" aria-label="上一页" onClick={() => step(-1)}>
            ‹
          </button>
          {date !== today && (
            <button type="button" className="cv-today" onClick={() => setDate(today)}>
              今天
            </button>
          )}
          <button type="button" className="cv-arrow" aria-label="下一页" onClick={() => step(1)}>
            ›
          </button>
          <div className="segmented" role="tablist" aria-label="视图">
            {views.map((v) => (
              <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}>
                {v === 'day' ? '日' : v === 'week' ? '周' : '月'}
              </button>
            ))}
          </div>
          <button type="button" className="cv-add" aria-label="添加" onClick={() => onAdd(date)}>
            <PlusIcon />
          </button>
        </div>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {view === 'day' && (
        <>
          {!wide && <WeekStrip date={date} today={today} tasks={tasks} onPick={setDate} />}
          {wide && <p className="cv-daytitle">{dayTitle(date)}</p>}
          <TimeGrid days={[date]} tasks={tasks} today={today} ghost={ghost} showHeader={false} {...act} />
        </>
      )}
      {view === 'week' && <WeekView date={date} today={today} tasks={tasks} ghost={ghost} {...act} />}
      {view === 'month' && (
        <MonthView
          date={date}
          today={today}
          tasks={tasks}
          onPick={(d) => {
            if (d === date) setView('day');
            setDate(d);
          }}
          {...act}
        />
      )}
    </div>
  );
}

/** Grid with dots; the picked day's items listed under it; tapping that day again opens 日. */
function MonthView({
  date,
  today,
  tasks,
  onPick,
  onOpen,
  onTick,
}: Pick<GridActions, 'onOpen' | 'onTick'> & {
  date: string;
  today: string;
  tasks: readonly TaskView[];
  onPick: (date: string) => void;
}) {
  const month = date.slice(0, 7);
  const now = new Date();
  const picked = itemsOn(tasks, date);
  const list = [...picked.allDay, ...picked.timed];
  const events = list.filter((t) => !isTask(t)).length;
  return (
    <div className="cv-month">
      <div className="cv-month-wd" aria-hidden="true">
        {[1, 2, 3, 4, 5, 6, 0].map((w) => (
          <span key={w}>{WEEKDAY[w]}</span>
        ))}
      </div>
      <div className="cv-month-grid">
        {monthGrid(month)
          .flat()
          .map((d, i) => {
            if (d === null) {
              // biome-ignore lint/suspicious/noArrayIndexKey: empty cells have no identity
              return <span key={`e${i}`} className="cv-month-cell empty" aria-hidden="true" />;
            }
            const on = itemsOn(tasks, d);
            const all = [...on.allDay, ...on.timed];
            return (
              <button
                key={d}
                type="button"
                className={`cv-month-cell${d === today ? ' today' : ''}${d === date ? ' selected' : ''}`}
                aria-pressed={d === date}
                aria-label={`${Number(d.slice(8))}日${all.length ? `，${all.length} 项` : ''}`}
                onClick={() => onPick(d)}
              >
                <span className="cv-month-num">{Number(d.slice(8))}</span>
                <span className="cv-month-dots" aria-hidden="true">
                  {/* One dot per item, at most 3; an overdue item's dot is red. */}
                  {all.slice(0, 3).map((t) => (
                    <span key={t.id} className={tone(t, now) === ' late' ? 'late' : undefined} />
                  ))}
                </span>
              </button>
            );
          })}
      </div>
      <div className="cv-month-list">
        <div className="cv-month-list-head">
          <b>{dayTitle(date)}</b>
          <span className="muted small">
            日程 {events} · 待办 {list.length - events}
          </span>
        </div>
        {list.length === 0 ? (
          <p className="muted small">这一天没有安排。</p>
        ) : (
          <ul className="list">
            {list.map((t) => (
              <li key={t.id} className={`cv-month-item${tone(t, now)}`}>
                <span className="cv-month-time">{timeText(t, date)}</span>
                {isTask(t) ? (
                  <button
                    type="button"
                    className="check"
                    aria-label={`完成：${t.title}`}
                    aria-pressed={t.state === 'completed'}
                    disabled={t.state === 'completed'}
                    onClick={() => onTick(t)}
                  />
                ) : (
                  <span className="cv-month-bar" aria-hidden="true" />
                )}
                <button type="button" className="cv-month-title" onClick={() => onOpen(t)}>
                  {t.title}
                  {t.location ? <span className="muted small"> · {t.location}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small">点日期看当天；再点一次进入日视图。</p>
      </div>
    </div>
  );
}
