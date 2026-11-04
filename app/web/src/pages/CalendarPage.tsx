import {
  type CalendarResponse,
  currentMonth,
  formatShanghai,
  monthGrid,
  shanghaiDate,
  shiftMonth,
  type TaskView,
} from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import { fetchCalendar, taskErrorText } from '../api/tasks.ts';
import { TaskRow } from './TaskRow.tsx';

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

  const [y, mo] = month.split('-').map(Number);
  const dayTasks: TaskView[] = data?.days[selected] ?? [];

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
                onClick={() => setSelected(date)}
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
      <h3 className="cal-day-title">
        {formatShanghai(new Date(`${selected}T12:00:00+08:00`)).replace(/ \d\d:\d\d$/, '')}
      </h3>
      {dayTasks.length === 0 ? (
        <p className="muted small">这一天没有任务。</p>
      ) : (
        <ul className="list">
          {dayTasks.map((t) => (
            <TaskRow key={t.id} task={t} now={new Date()} act={act} />
          ))}
        </ul>
      )}
    </section>
  );
}
