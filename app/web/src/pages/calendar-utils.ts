import { shanghaiDate, type TaskView } from '@pa/domain';

/** Shared rules of the calendar views (N17, docs/design/features/ui.md). Asia/Shanghai only. */

export const HOUR = 52; // px per hour in the day and week grids
const OFFSET_MS = 8 * 3_600_000;
const DAY_MS = 86_400_000;
const PILL_MIN = 15; // half the room a task pill takes on the grid, in minutes
export const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];

/** Minutes since 00:00 Shanghai time. */
export function minutesOfDay(iso: string): number {
  const d = new Date(new Date(iso).getTime() + OFFSET_MS);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export const hhmm = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** `YYYY-MM-DD` n days later. */
export function addDays(date: string, n: number): string {
  return shanghaiDate(new Date(new Date(`${date}T12:00:00+08:00`).getTime() + n * DAY_MS));
}

/** 0 = Sunday … 6 = Saturday. */
export const weekdayOf = (date: string) => new Date(`${date}T12:00:00+08:00`).getUTCDay();

/** The Monday of the week holding `date`. */
export function weekStart(date: string): string {
  return addDays(date, -((weekdayOf(date) + 6) % 7));
}

export const weekOf = (date: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(date), i));

/** `11月17日 周二` */
export function dayTitle(date: string): string {
  return `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日 周${WEEKDAY[weekdayOf(date)]}`;
}

export const isTask = (t: TaskView) => !t.startAt;

/** The days an item is drawn on: an event from its start day to its end day; a task on its deadline. */
export function daysOfItem(t: TaskView): string[] {
  if (!t.startAt) return t.dueAt ? [shanghaiDate(new Date(t.dueAt))] : [];
  const first = shanghaiDate(new Date(t.startAt));
  const last = t.dueAt ? shanghaiDate(new Date(t.dueAt)) : first;
  const out = [first];
  for (let d = first; d < last && out.length < 60; ) {
    d = addDays(d, 1);
    out.push(d);
  }
  return out;
}

export interface DayItems {
  readonly allDay: TaskView[];
  readonly timed: TaskView[];
}

/** Items of one day: all-day events in the strip, the rest on the grid. Cancelled ones never show. */
export function itemsOn(tasks: readonly TaskView[], date: string): DayItems {
  const on = tasks.filter(
    (t) => t.state !== 'cancelled' && t.state !== 'archived' && daysOfItem(t).includes(date),
  );
  return {
    allDay: on.filter((t) => t.startAt && t.allDay),
    timed: on.filter((t) => !(t.startAt && t.allDay)),
  };
}

export interface Placed {
  readonly task: TaskView;
  readonly start: number;
  readonly end: number;
  col: number;
  cols: number;
}

/** Minutes on this day's grid; one that began the day before starts at 0:00. */
function span(t: TaskView, date: string): [number, number] {
  if (!t.startAt) {
    const at = minutesOfDay(t.dueAt as string);
    return [Math.max(0, at - PILL_MIN), Math.min(24 * 60, at + PILL_MIN)];
  }
  const startDay = shanghaiDate(new Date(t.startAt));
  const endDay = shanghaiDate(new Date(t.dueAt ?? t.startAt));
  const start = startDay === date ? minutesOfDay(t.startAt) : 0;
  let end = endDay === date ? minutesOfDay(t.dueAt ?? t.startAt) : 24 * 60;
  // An event with no end (start = end) takes half an hour, as drawn in Apple Calendar.
  if (end <= start) end = Math.min(24 * 60, start + 2 * PILL_MIN);
  return [start, end];
}

/** Side-by-side columns for overlapping items, like Apple Calendar (an overlap never hides one). */
export function layout(tasks: readonly TaskView[], date: string): Placed[] {
  const items: Placed[] = tasks
    .filter((t) => t.dueAt || t.startAt)
    .map((t) => {
      const [start, end] = span(t, date);
      return { task: t, start, end, col: 0, cols: 1 };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);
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

/** Red when a task's deadline passed and it is still open; grey when done. */
export function tone(t: TaskView, now: Date): string {
  if (t.state === 'completed') return ' done';
  return isTask(t) && t.dueAt && new Date(t.dueAt) < now ? ' late' : '';
}

/** `10:00–11:00`, `10:00`, `全天`, `截止 23:59` */
export function timeText(t: TaskView, date?: string): string {
  if (t.startAt && t.allDay) return '全天';
  if (!t.startAt) return t.dueAt ? `截止 ${hhmm(minutesOfDay(t.dueAt))}` : '';
  const d = date ?? shanghaiDate(new Date(t.startAt));
  const [s, e] = span(t, d);
  const noEnd = !t.dueAt || new Date(t.dueAt).getTime() === new Date(t.startAt).getTime();
  return noEnd ? hhmm(s) : `${hhmm(s)}–${hhmm(Math.min(e, 24 * 60 - 1))}`;
}

/** The months (YYYY-MM) a list of days touches. */
export function monthsOf(days: readonly string[]): string[] {
  return [...new Set(days.map((d) => d.slice(0, 7)))];
}
