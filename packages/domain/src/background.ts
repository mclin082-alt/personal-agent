import type { TaskView } from './api/tasks.ts';
import { formatShanghai } from './time.ts';
import { hasNoEnd, kindOf } from './understanding.ts';

/**
 * Read path v1 (docs/design/agent/memory.md, "Read path"): with every typed message the model
 * sees the student's open items as read-only background, so a question without context
 * ("导员回了吗", "今晚还去吗") is answered from what the app already knows. Fixed rule, no search:
 * the whole state is small. The proactive loop reads items through the same line.
 */

const HOUR = 3_600_000;
/** At most this many open items as background. */
export const BACKGROUND_ITEMS_MAX = 30;
/** Items whose time passed longer ago than this are left out. */
export const BACKGROUND_PAST_DAYS = 7;

/** One open item as the model reads it: kind, title, time, and what the student already wrote. */
export function itemBriefLine(t: TaskView, now: Date): string {
  const kind = kindOf(t);
  const at = (v: string | null) => (v ? formatShanghai(new Date(v)) : '');
  // A date-only task (N17, the 时间 switch off) is due on its day, not at 23:59.
  const day = (v: string | null) => at(v).replace(/ \d{2}:\d{2}$/, '');
  const time =
    kind === 'event'
      ? `开始 ${at(t.startAt)}${hasNoEnd(t) ? '' : `，结束 ${at(t.dueAt)}`}`
      : t.dueAt
        ? `截止 ${t.allDay ? day(t.dueAt) : at(t.dueAt)}${Date.parse(t.dueAt) < now.getTime() ? '（已过期）' : ''}`
        : '时间未定';
  return [
    kind === 'event' ? '日程' : '待办',
    t.title.slice(0, 60),
    time,
    t.location ? `地点 ${t.location.slice(0, 40)}` : null,
    t.requirements ? `要求 ${t.requirements.slice(0, 80)}` : null,
  ]
    .filter(Boolean)
    .join(' | ');
}

/**
 * Open items to give as background, nearest first: what is still ahead (soonest first), then
 * what passed in the last week (latest first), then items without a time. A repeating item is
 * given once, at its next occurrence (same title). `exclude`: items already listed by number.
 */
export function backgroundItems(
  tasks: readonly TaskView[],
  now: Date,
  exclude: ReadonlySet<string> = new Set(),
): TaskView[] {
  const t0 = now.getTime();
  const anchor = (t: TaskView) => {
    const v = kindOf(t) === 'event' ? t.startAt : t.dueAt;
    return v ? Date.parse(v) : null;
  };
  const ahead: [number, TaskView][] = [];
  const past: [number, TaskView][] = [];
  const untimed: TaskView[] = [];
  for (const t of tasks) {
    if (exclude.has(t.id)) continue;
    const a = anchor(t);
    if (a === null) untimed.push(t);
    else if (a >= t0) ahead.push([a, t]);
    else if (a >= t0 - BACKGROUND_PAST_DAYS * 24 * HOUR) past.push([a, t]);
  }
  ahead.sort((x, y) => x[0] - y[0]);
  past.sort((x, y) => y[0] - x[0]);
  const seen = new Set<string>();
  const out: TaskView[] = [];
  for (const t of [...ahead.map((x) => x[1]), ...past.map((x) => x[1]), ...untimed]) {
    const key = t.title.trim();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= BACKGROUND_ITEMS_MAX) break;
  }
  return out;
}
