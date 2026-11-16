import { z } from 'zod';

/**
 * Notification rules (ADR 0035, docs/design/features/notifications.md). Pure: the worker asks every minute
 * whether an item's notification is due, and sends it once. Nothing is planned ahead, so an
 * edited time or a closed task needs no clean-up: the next check simply sees the new task.
 * An event (has a start) is notified before its start; a task with only a deadline before it.
 */

const OFFSET_MS = 8 * 3_600_000;
const MINUTE = 60_000;

/** The longest alert the student (or the agent for them) can ask for: 7 days. */
export const MAX_ALERT_MINUTES = 7 * 24 * 60;

/**
 * Round 2 (design "the alert is an ordinary field"): every item stores its own alert, minutes
 * before its anchor, or null = off. The student's only setting is the default a new item gets
 * when the input does not say when to notify.
 */
export const alertMinutesSchema = z.number().int().min(0).max(MAX_ALERT_MINUTES);

export const reminderSettingsSchema = z.object({
  /** Minutes before, for new items; null = new items get no notification. */
  defaultAlertMinutes: alertMinutesSchema.nullable(),
});
export type ReminderSettings = z.infer<typeof reminderSettingsSchema>;

/** Owner decision 2026-11-13: one default, 10 minutes, for events and deadlines alike. */
export const DEFAULT_ALERT_MINUTES = 10;
export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = { defaultAlertMinutes: DEFAULT_ALERT_MINUTES };

/** Round 1 rows used the other slot names; they stay in the table as history. */
export const REMINDER_SLOTS = [
  'alert',
  'alert2',
  'event_before',
  'deadline_eve',
  'deadline_soon',
  'custom',
] as const;
export type ReminderSlot = (typeof REMINDER_SLOTS)[number];

export interface ReminderTask {
  readonly title: string;
  readonly startAt: Date | null;
  readonly dueAt: Date | null;
  readonly location: string | null;
  /** This item's alert in minutes before its anchor; null = no notification. */
  readonly alertMinutes: number | null;
  /** A second alert (N17); null or absent = none. */
  readonly alertMinutes2?: number | null;
  /** All-day event (N17): its alerts count back from 09:00 of its day. */
  readonly allDay?: boolean;
  /** Last confirm or edit. */
  readonly updatedAt: Date;
}

export interface PlannedReminder {
  readonly slot: ReminderSlot;
  /** When to send. */
  readonly at: Date;
  /** The start (event) or deadline (task) the notification points at. */
  readonly anchor: Date;
}

export function isEvent(t: Pick<ReminderTask, 'startAt'>): boolean {
  return t.startAt !== null;
}

/**
 * The time a notification points at: the start of an event, else the deadline. An all-day event
 * points at 09:00 of its first day (owner, 2026-11-16: a reasonable default, as Apple Calendar
 * does; the student changes the alert itself if it does not suit).
 */
export function reminderAnchor(t: Pick<ReminderTask, 'startAt' | 'dueAt' | 'allDay'>): Date | null {
  if (t.allDay && t.startAt) return new Date(t.startAt.getTime() + ALL_DAY_ANCHOR_MS);
  return t.startAt ?? t.dueAt;
}

/**
 * A 「准点」 alert (0 minutes) is sent at the anchor itself, so it may still go out this long after
 * it (owner decision 2026-11-16: it never sent before). Other alerts stop at the anchor.
 */
export const ON_TIME_GRACE_MS = 10 * MINUTE;

/** An all-day event's alerts count back from 09:00 of its day (its start is 00:00). */
export const ALL_DAY_ANCHOR_MS = 9 * 3_600_000;

/** The notifications this item's own alerts give (first, then the second), in send order. */
export function reminderSlots(task: ReminderTask): PlannedReminder[] {
  const anchor = reminderAnchor(task);
  if (!anchor) return [];
  const out: PlannedReminder[] = [];
  if (task.alertMinutes !== null) {
    out.push({ slot: 'alert', at: new Date(anchor.getTime() - task.alertMinutes * MINUTE), anchor });
  }
  if (task.alertMinutes2 != null && task.alertMinutes2 !== task.alertMinutes) {
    out.push({ slot: 'alert2', at: new Date(anchor.getTime() - task.alertMinutes2 * MINUTE), anchor });
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** The first notification of this item, or null (no time, or alert off). */
export function reminderSlot(task: ReminderTask): PlannedReminder | null {
  return reminderSlots(task)[0] ?? null;
}

/** Identifies a sent notification: a new time or a new alert gives a new key. */
export function reminderKey(r: Pick<PlannedReminder, 'slot' | 'anchor' | 'at'>): string {
  return `${r.slot}|${r.anchor.toISOString()}|${r.at.toISOString()}`;
}

/**
 * The notification to send now, or null. Never after the anchor time; never twice (`sent` holds
 * `reminderKey`s). A notification whose time had already passed when the item was confirmed or
 * edited is skipped (the student was looking at it then); one after that is always sent, however
 * soon (owner report 2026-11-13: a 5-minute alert set 4 minutes ahead had been dropped).
 */
export function dueReminder(
  task: ReminderTask,
  now: Date,
  sent: ReadonlySet<string>,
): PlannedReminder | null {
  for (const r of reminderSlots(task)) {
    const onTime = r.at.getTime() === r.anchor.getTime();
    const last = onTime ? r.anchor.getTime() + ON_TIME_GRACE_MS : r.anchor.getTime() - 1;
    if (r.at > now || now.getTime() > last) continue;
    if (r.at < task.updatedAt) continue;
    if (!sent.has(reminderKey(r))) return r;
  }
  return null;
}

/** `下午 3:00`, the way the owner's example reads (product text). */
export function spokenTime(at: Date): string {
  const l = new Date(at.getTime() + OFFSET_MS);
  const h = l.getUTCHours();
  const mm = String(l.getUTCMinutes()).padStart(2, '0');
  const part = h < 6 ? '凌晨' : h < 12 ? '上午' : h < 13 ? '中午' : h < 18 ? '下午' : '晚上';
  const h12 = h > 12 ? h - 12 : h;
  return `${part} ${h12}:${mm}`;
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

function dayWord(at: Date, now: Date): string {
  const day = (d: Date) => Math.floor((d.getTime() + OFFSET_MS) / 86_400_000);
  const diff = day(at) - day(now);
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === 2) return '后天';
  const l = new Date(at.getTime() + OFFSET_MS);
  return `${l.getUTCMonth() + 1}月${l.getUTCDate()}日 周${WEEKDAYS[l.getUTCDay()]}`;
}

/** `10 分钟`, `2 小时`, `1 小时 30 分钟`, `3 天` (rounded to what a person would say). */
export function timeLeft(ms: number): string {
  const min = Math.max(1, Math.round(ms / MINUTE));
  if (min < 60) return `${min} 分钟`;
  if (min < 180) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m === 0 ? `${h} 小时` : `${h} 小时 ${m} 分钟`;
  }
  if (min < 36 * 60) return `${Math.round(min / 60)} 小时`;
  return `${Math.round(min / 1440)} 天`;
}

export interface ReminderText {
  readonly title: string;
  readonly body: string;
}

/** The notification: title = the task, body = when (computed at send time). */
export function reminderText(task: ReminderTask, r: PlannedReminder, now: Date): ReminderText {
  const title = task.title.length > 40 ? `${task.title.slice(0, 39)}…` : task.title;
  if (task.allDay && task.startAt) {
    const parts = [`${dayWord(task.startAt, now)} 全天`];
    if (task.location) parts.push(task.location.slice(0, 30));
    return { title, body: parts.join(' · ') };
  }
  const when = `${dayWord(r.anchor, now)} ${spokenTime(r.anchor)}`;
  const ms = r.anchor.getTime() - now.getTime();
  // A 「准点」 alert arrives at the time itself: 「现在」, not 「还有 1 分钟」.
  const left = ms < MINUTE ? '现在' : `还有 ${timeLeft(ms)}`;
  const parts = isEvent(task) ? [`${when} 开始`, left] : [`${when} 截止`, left];
  if (isEvent(task) && task.location) parts.push(task.location.slice(0, 30));
  return { title, body: parts.join(' · ') };
}

/** `准点`, `提前 10 分钟`, `提前 1 天`, `不提醒` (product text). */
export function alertWord(minutes: number | null): string {
  if (minutes === null) return '不提醒';
  if (minutes === 0) return '准点';
  if (minutes % 1440 === 0) return `提前 ${minutes / 1440} 天`;
  if (minutes % 60 === 0) return `提前 ${minutes / 60} 小时`;
  return `提前 ${minutes} 分钟`;
}

/** One line describing the default, for Settings and the agent's reply. */
export function reminderRuleText(s: ReminderSettings): string {
  return s.defaultAlertMinutes === null
    ? '新事项默认不提醒'
    : `新事项默认${alertWord(s.defaultAlertMinutes)}提醒`;
}

// API shapes

export const pushSubscriptionInputSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(2048),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionInputSchema>;

export const reminderDeviceSchema = z.object({
  id: z.string(),
  label: z.string(),
  createdAt: z.iso.datetime(),
  lastSentAt: z.iso.datetime().nullable(),
});
export type ReminderDevice = z.infer<typeof reminderDeviceSchema>;

export const remindersStateSchema = z.object({
  /** Null when the server has no push key: reminders are off for everyone. */
  publicKey: z.string().nullable(),
  settings: reminderSettingsSchema,
  rule: z.string(),
  devices: z.array(reminderDeviceSchema),
});
export type RemindersState = z.infer<typeof remindersStateSchema>;

export const subscribeRequestSchema = z.object({
  subscription: pushSubscriptionInputSchema,
  label: z.string().max(60),
});
export const unsubscribeRequestSchema = z.object({ endpoint: z.string().max(2048) });
export const taskAlertRequestSchema = z.object({ alertMinutes: alertMinutesSchema.nullable() });
