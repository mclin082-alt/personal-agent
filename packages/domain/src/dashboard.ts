import { z } from 'zod';
import { type TaskView, taskViewSchema } from './api/tasks.ts';
import { shanghaiDate, shanghaiWindows } from './time.ts';

/**
 * Dashboard and calendar (PRD F14, ADR 0016). Pure functions over task views; the Web phase
 * sends no reminders, so this is the place a student looks.
 */
export const DASHBOARD_GROUPS = ['overdue', 'today', 'upcoming', 'noDue'] as const;
export type DashboardGroup = (typeof DASHBOARD_GROUPS)[number];

export interface GroupedTasks {
  /** Deadline passed, still open, not yet asked "Did you finish?". */
  readonly overdue: TaskView[];
  /** Deadline later today (Asia/Shanghai). */
  readonly today: TaskView[];
  /** Deadline after today. */
  readonly upcoming: TaskView[];
  readonly noDue: TaskView[];
  /** Asked "Did you finish?" and waiting for the answer (state follow_up; filled from S5). */
  readonly followUps: TaskView[];
}

const OPEN = new Set(['planned', 'in_progress']);
const byDue = (a: TaskView, b: TaskView) =>
  (a.dueAt ?? '').localeCompare(b.dueAt ?? '') || a.createdAt.localeCompare(b.createdAt);

/**
 * Goal tasks repeat (every day, say), so they would flood the lists: they show only on the day
 * they are due. A missed one from an earlier day stays missed in the goal's progress and the
 * calendar, but is not an overdue to-do.
 */
export function groupTasks(tasks: readonly TaskView[], now: Date): GroupedTasks {
  const { dayStart, nextDay } = shanghaiWindows(now);
  const g: GroupedTasks = { overdue: [], today: [], upcoming: [], noDue: [], followUps: [] };
  for (const t of tasks) {
    if (t.state === 'follow_up') g.followUps.push(t);
    else if (!OPEN.has(t.state))
      continue; // terminal states are not to-dos (F14)
    else if (!t.dueAt) g.noDue.push(t);
    else if (t.goalId && (new Date(t.dueAt) < dayStart || new Date(t.dueAt) >= nextDay)) continue;
    else if (new Date(t.dueAt) < now) g.overdue.push(t);
    else if (new Date(t.dueAt) < nextDay) g.today.push(t);
    else g.upcoming.push(t);
  }
  for (const list of Object.values(g)) list.sort(byDue);
  return g;
}

/** `YYYY-MM` of a Shanghai month. */
export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export function currentMonth(now: Date): string {
  return shanghaiDate(now).slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** The instants where a Shanghai month starts and ends. */
export function monthRange(month: string): { start: Date; end: Date } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const off = 8 * 3_600_000;
  return { start: new Date(Date.UTC(y, m - 1, 1) - off), end: new Date(Date.UTC(y, m, 1) - off) };
}

/**
 * Month grid, weeks starting Monday (the usual convention in China). Each cell is a
 * `YYYY-MM-DD` date; cells outside the month are null.
 */
export function monthGrid(month: string): (string | null)[][] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const firstWeekday = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // 0 = Monday
  const cells: (string | null)[] = Array(firstWeekday).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${month}-${String(d).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Tasks keyed by the Shanghai date of their deadline; tasks without a deadline are left out. */
export function tasksByDate(tasks: readonly TaskView[]): Record<string, TaskView[]> {
  const out: Record<string, TaskView[]> = {};
  for (const t of [...tasks].sort(byDue)) {
    if (!t.dueAt) continue;
    const key = shanghaiDate(new Date(t.dueAt));
    const list = out[key] ?? [];
    list.push(t);
    out[key] = list;
  }
  return out;
}

const pendingProposalSchema = z.object({
  messageId: z.uuid(),
  proposalId: z.uuid(),
  title: z.string(),
  dueAt: z.iso.datetime().nullable(),
  needsInfo: z.boolean(),
  question: z.string().nullable(),
});

export const dashboardResponseSchema = z.object({
  now: z.iso.datetime(),
  overdue: z.array(taskViewSchema),
  today: z.array(taskViewSchema),
  upcoming: z.array(taskViewSchema),
  noDue: z.array(taskViewSchema),
  followUps: z.array(taskViewSchema),
  /** Proposals waiting for the student to confirm (F05). */
  pending: z.array(pendingProposalSchema),
  /** Completed in the last 7 days, newest first. */
  recentlyDone: z.array(taskViewSchema),
});
export type DashboardResponse = z.infer<typeof dashboardResponseSchema>;

export const calendarResponseSchema = z.object({
  month: monthSchema,
  /** Shanghai date → tasks due that day (cancelled and archived tasks left out). */
  days: z.record(z.string(), z.array(taskViewSchema)),
});
export type CalendarResponse = z.infer<typeof calendarResponseSchema>;
