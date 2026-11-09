import { z } from 'zod';
import { type TaskView, taskViewSchema } from './api/tasks.ts';
import { shanghaiDate, shanghaiWindows } from './time.ts';

/**
 * Goals (docs/design/goals.md, ADR 0024). A goal is a folder of tasks: the model proposes a plan
 * of up to five repeating items, the student confirms it, and the server turns the plan into
 * ordinary tasks with times, which then show in Calendar and Tasks and are ticked off as usual.
 * Progress is counted from those tasks; nothing is self-reported. The Web phase sends no
 * reminders: the app only shows what is due (owner decision 2026-11-09).
 */

/** Muse's seven categories plus academics (exams and certificates go there). */
export const GOAL_CATEGORIES = [
  'health',
  'relationships',
  'finance',
  'career',
  'interests',
  'productivity',
  'academics',
  'other',
] as const;
export type GoalCategory = (typeof GOAL_CATEGORIES)[number];

/** UI text: English names as in Muse; academics also in Chinese. */
export const GOAL_CATEGORY_LABEL: Record<GoalCategory, string> = {
  health: 'Health',
  relationships: 'Relationships',
  finance: 'Finance',
  career: 'Career',
  interests: 'Interests',
  productivity: 'Productivity',
  academics: '学业 Academics',
  other: 'Other',
};

export const GOAL_CATEGORY_ICON: Record<GoalCategory, string> = {
  health: '💪',
  relationships: '💬',
  finance: '💰',
  career: '💼',
  interests: '🎨',
  productivity: '⏱️',
  academics: '📘',
  other: '✳️',
};

export const GOAL_STATUSES = [
  'proposed', // waiting for the student to confirm the plan
  'active',
  'done', // the student says the goal is reached
  'dropped', // the student gave it up
  'rejected', // the student ignored the proposal
] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const REPEAT_KINDS = ['daily', 'weekly', 'once'] as const;
export type RepeatKind = (typeof REPEAT_KINDS)[number];

export const MAX_GOAL_ITEMS = 5;
/** A goal without an end date runs four weeks; no plan runs longer than this. */
export const DEFAULT_GOAL_DAYS = 28;
export const MAX_GOAL_DAYS = 90;

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timeString = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const goalPlanItemSchema = z.object({
  title: z.string().trim().min(1).max(40),
  repeat: z.enum(REPEAT_KINDS),
  /** For weekly: 1 = Monday … 7 = Sunday. */
  weekdays: z.array(z.number().int().min(1).max(7)).max(7).default([]),
  /** For once: the day. */
  date: dateString.nullable().default(null),
  /** `HH:MM`, Asia/Shanghai. */
  start: timeString,
  /** `HH:MM`; when set, the task is a time block from start to end. */
  end: timeString.nullable().default(null),
});
export type GoalPlanItem = z.infer<typeof goalPlanItemSchema>;

export const goalPlanSchema = z.object({
  title: z.string().trim().min(1).max(60),
  category: z.enum(GOAL_CATEGORIES),
  /** Last day of the plan, `YYYY-MM-DD` (Asia/Shanghai). */
  endDate: dateString,
  items: z.array(goalPlanItemSchema).min(1).max(MAX_GOAL_ITEMS),
});
export type GoalPlan = z.infer<typeof goalPlanSchema>;

/** What the model passes to `propose_goal`. Loose on purpose; `normalizeGoalPlan` cleans it. */
export const proposeGoalArgsSchema = z.object({
  title: z.string().trim().min(1).max(60),
  category: z
    .string()
    .nullish()
    .transform((c) =>
      (GOAL_CATEGORIES as readonly string[]).includes(c ?? '') ? (c as GoalCategory) : 'other',
    ),
  end_date: z.string().nullish(),
  items: z
    .array(
      z.object({
        title: z.string(),
        repeat: z.string(),
        weekdays: z.array(z.number()).nullish(),
        date: z.string().nullish(),
        start_time: z.string(),
        end_time: z.string().nullish(),
      }),
    )
    .min(1),
});
export type ProposeGoalArgs = z.infer<typeof proposeGoalArgsSchema>;

const DAY_MS = 86_400_000;

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: string): number {
  return ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

/**
 * Turns the model's arguments into a plan the student can confirm, or null when nothing usable is
 * left. Never invents items: invalid ones are dropped. The end date is clamped to today..+90 days
 * and defaults to four weeks.
 */
export function normalizeGoalPlan(args: ProposeGoalArgs, now: Date): GoalPlan | null {
  const today = shanghaiDate(now);
  const maxEnd = addDays(today, MAX_GOAL_DAYS - 1);
  let endDate = args.end_date && dateString.safeParse(args.end_date).success ? args.end_date : null;
  if (!endDate || endDate < today) endDate = addDays(today, DEFAULT_GOAL_DAYS - 1);
  if (endDate > maxEnd) endDate = maxEnd;

  const items: GoalPlanItem[] = [];
  for (const raw of args.items) {
    const parsed = goalPlanItemSchema.safeParse({
      title: raw.title,
      repeat: raw.repeat,
      weekdays: [...new Set(raw.weekdays ?? [])].sort(),
      date: raw.date ?? null,
      start: raw.start_time,
      end: raw.end_time ?? null,
    });
    if (!parsed.success) continue;
    const item = parsed.data;
    if (item.end && item.end <= item.start) item.end = null;
    if (item.repeat === 'weekly' && item.weekdays.length === 0) continue;
    if (item.repeat === 'once' && (!item.date || item.date < today || item.date > endDate)) continue;
    if (item.repeat !== 'weekly') item.weekdays = [];
    if (item.repeat !== 'once') item.date = null;
    items.push(item);
    if (items.length === MAX_GOAL_ITEMS) break;
  }
  if (items.length === 0) return null;
  return { title: args.title, category: args.category, endDate, items };
}

const WEEKDAY_CN = ['', '一', '二', '三', '四', '五', '六', '日'];

/** Display label of a repeat rule, e.g. "每天", "每周一、三、五"; null for a one-off. */
export function repeatLabel(item: Pick<GoalPlanItem, 'repeat' | 'weekdays'>): string | null {
  if (item.repeat === 'daily') return '每天';
  if (item.repeat === 'weekly') return `每周${item.weekdays.map((d) => WEEKDAY_CN[d]).join('、')}`;
  return null;
}

export interface GoalTaskInstance {
  readonly title: string;
  /** Set when the item has an end time. */
  readonly startAt: string | null;
  /** The end of the block, or the time itself when there is no end. */
  readonly dueAt: string;
  readonly repeat: string | null;
}

const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+08:00`).toISOString();

/**
 * Every task the plan produces from now to its end date. Occurrences whose time has already
 * passed today are skipped. Ordered by time.
 */
export function expandGoalPlan(plan: GoalPlan, now: Date): GoalTaskInstance[] {
  const out: GoalTaskInstance[] = [];
  const today = shanghaiDate(now);
  for (let d = today; d <= plan.endDate; d = addDays(d, 1)) {
    const wd = isoWeekday(d);
    for (const item of plan.items) {
      const occurs =
        item.repeat === 'daily' ||
        (item.repeat === 'weekly' && item.weekdays.includes(wd)) ||
        (item.repeat === 'once' && item.date === d);
      if (!occurs) continue;
      const start = at(d, item.start);
      const dueAt = item.end ? at(d, item.end) : start;
      if (new Date(dueAt) <= now) continue;
      out.push({ title: item.title, startAt: item.end ? start : null, dueAt, repeat: repeatLabel(item) });
    }
  }
  return out.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}

export interface GoalProgress {
  /** Ticked off this week (Monday to Sunday, Asia/Shanghai). */
  readonly weekDone: number;
  /** Planned this week, not counting cancelled ones. */
  readonly weekTotal: number;
  readonly done: number;
  readonly total: number;
}

const counts = (t: TaskView) => t.state !== 'cancelled';

export function goalProgress(tasks: readonly TaskView[], now: Date): GoalProgress {
  const { weekStart, nextWeek } = shanghaiWindows(now);
  const all = tasks.filter(counts);
  const week = all.filter((t) => t.dueAt && new Date(t.dueAt) >= weekStart && new Date(t.dueAt) < nextWeek);
  return {
    weekDone: week.filter((t) => t.state === 'completed').length,
    weekTotal: week.length,
    done: all.filter((t) => t.state === 'completed').length,
    total: all.length,
  };
}

/** The next open task of a goal, due now or later. */
export function nextGoalTask(tasks: readonly TaskView[], now: Date): TaskView | null {
  return (
    tasks
      .filter(
        (t) => (t.state === 'planned' || t.state === 'in_progress') && t.dueAt && new Date(t.dueAt) >= now,
      )
      .sort((a, b) => (a.dueAt ?? '').localeCompare(b.dueAt ?? ''))[0] ?? null
  );
}

export const goalProgressSchema = z.object({
  weekDone: z.number().int(),
  weekTotal: z.number().int(),
  done: z.number().int(),
  total: z.number().int(),
});

export const goalViewSchema = z.object({
  id: z.uuid(),
  status: z.enum(GOAL_STATUSES),
  plan: goalPlanSchema,
  /** The student's message the plan was made from; null for goals made without chat. */
  messageId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
  progress: goalProgressSchema,
  next: taskViewSchema.nullable(),
  /** The most recently ticked-off task, as the "latest progress" line. */
  lastDone: taskViewSchema.nullable(),
});
export type GoalView = z.infer<typeof goalViewSchema>;

export const goalListResponseSchema = z.object({ goals: z.array(goalViewSchema) });
export type GoalListResponse = z.infer<typeof goalListResponseSchema>;

export const goalTasksResponseSchema = z.object({ tasks: z.array(taskViewSchema) });

/** Student-facing text of a proposed plan (product text, Chinese). */
export function goalProposalReply(plan: GoalPlan): string {
  const lines = plan.items.map((i) => {
    const when =
      i.repeat === 'once' ? `${Number(i.date?.slice(5, 7))}月${Number(i.date?.slice(8))}日` : repeatLabel(i);
    return `· ${i.title}（${when} ${i.start}${i.end ? `–${i.end}` : ''}）`;
  });
  const end = `${Number(plan.endDate.slice(5, 7))}月${Number(plan.endDate.slice(8))}日`;
  return `我把目标「${plan.title}」拆成了 ${plan.items.length} 件事，到 ${end} 为止：\n${lines.join('\n')}\n确认后放进日历和任务列表，做完就打勾。`;
}

export const confirmGoalRequestSchema = z.object({
  /** Present when the student edited the plan before confirming. */
  plan: goalPlanSchema.optional(),
});
