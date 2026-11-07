import {
  type CalendarResponse,
  currentMonth,
  monthGrid,
  shanghaiDate,
  shiftMonth,
  type TaskView,
} from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import { fetchCalendar, taskErrorText } from '../api/tasks.ts';
import { DayView } from './DayView.tsx';

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

/** Grey when done, red when the deadline passed and it is still open. */
function dotTone(t: TaskView): string {
  if (t.state === 'completed') return ' done';
  return t.dueAt && new Date(t.dueAt) < new Date() ? ' late' : '';
}

/** Month view: today circled, a dot on days with tasks, the selected day's tasks below. */
export function CalendarPage({ version, onChanged }: { version: number; onChanged: () => void }) {
  const today = shanghaiDate(new Date());
  const [month, setMonth] = useState(currentMonth(new Date()));
  const [selected, setSelected] = useState(today);
  const [dayOpen, setDayOpen] = useState(false);
  const [data, setData] = useState<CalendarResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (m: string) => {
    try {
      setData(await fetchCalendar(m));
      setError(null);
    } catch (err) {
      setError(taskErrorText(err));
    }
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when tasks change elsewhere (version)
  useEffect(() => {
    void load(month);
  }, [month, load, version]);

  async function act(fn: () => Promise<unknown>) {
    try {
      await fn();
      return true;
    } catch (err) {
      setError(taskErrorText(err));
      return false;
    } finally {
      onChanged();
      void load(month);
    }
  }

  function go(delta: number) {
    const m = shiftMonth(month, delta);
    setMonth(m);
    setSelected(m === currentMonth(new Date()) ? today : `${m}-01`);
  }

  function shiftDay(delta: number) {
    const next = shanghaiDate(
      new Date(new Date(`${selected}T12:00:00+08:00`).getTime() + delta * 86_400_000),
    );
    setSelected(next);
    if (next.slice(0, 7) !== month) setMonth(next.slice(0, 7));
  }

  const [y, mo] = month.split('-').map(Number);
  const dayTasks: TaskView[] = data?.days[selected] ?? [];

  if (dayOpen) {
    return (
      <DayView
        date={selected}
        today={today}
        tasks={dayTasks}
        onShift={shiftDay}
        onBack={() => setDayOpen(false)}
        act={act}
      />
    );
  }

  return (
    <section>
      <div className="cal-header">
        <h2>
          {y}年{mo}月
        </h2>
        <div className="row">
          <button type="button" className="link" onClick={() => go(-1)} aria-label="上个月">
            ‹
          </button>
          <button
            type="button"
            className="link"
            onClick={() => {
              setMonth(currentMonth(new Date()));
              setSelected(today);
            }}
          >
            今天
          </button>
          <button type="button" className="link" onClick={() => go(1)} aria-label="下个月">
            ›
          </button>
        </div>
      </div>
      <div className="cal-weekdays" aria-hidden="true">
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="cal-grid">
        {monthGrid(month)
          .flat()
          .map((date, i) =>
            date === null ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: empty cells have no identity
              <span key={`e${i}`} className="cal-cell empty" aria-hidden="true" />
            ) : (
              <button
                key={date}
                type="button"
                className={`cal-cell${date === today ? ' today' : ''}${date === selected ? ' selected' : ''}`}
                aria-pressed={date === selected}
                aria-label={`${Number(date.slice(8))}日${data?.days[date] ? `，${data.days[date].length} 项` : ''}`}
                onClick={() => {
                  setSelected(date);
                  setDayOpen(true);
                }}
              >
                <span className="cal-num">{Number(date.slice(8))}</span>
                <span className="cal-dots" aria-hidden="true">
                  {(data?.days[date] ?? []).slice(0, 3).map((t) => (
                    <span key={t.id} className={`cal-dot${dotTone(t)}`} />
                  ))}
                </span>
              </button>
            ),
          )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p className="muted small">点一天，查看从 0 点到 24 点的安排。</p>
    </section>
  );
}
