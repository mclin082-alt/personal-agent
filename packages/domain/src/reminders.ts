import { z } from 'zod';

/**
 * Reminder rules (ADR 0035, docs/design/reminders.md). Pure: the worker asks every minute which
 * reminder, if any, is due for a task, and sends it once. Nothing is planned ahead, so an edited
 * time or a closed task needs no clean-up: the next check simply sees the new task.
 *
 * Two kinds of items: an event (has a start) is reminded once before it starts; a task with only
 * a deadline is reminded the evening before and shortly before the deadline.
 */

const OFFSET_MS = 8 * 3_600_000;
const MINUTE = 60_000;

/** The longest alert the student (or the agent for them) can ask for: 7 days. */
export const MAX_ALERT_MINUTES = 7 * 24 * 60;
/** The evening reminder before a deadline day, Asia/Shanghai. */
export const DEADLINE_EVE_HOUR = 21;

export const reminderSettingsSchema = z.object({
  /** Minutes before an event starts; null = no event reminders. */
  eventMinutes: z.number().int().min(0).max(MAX_ALERT_MINUTES).nullable(),
  /** Minutes before a deadline; null = no reminder shortly before. */
  deadlineMinutes: z.number().int().min(0).max(MAX_ALERT_MINUTES).nullable(),
  /** Also remind at 21:00 the evening before the deadline day. */
  deadlineEve: z.boolean(),
});
export type ReminderSettings = z.infer<typeof reminderSettingsSchema>;

/** Owner decision 2026-11-13: events 10 min before; deadlines the evening before and 2 h before. */
export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  eventMinutes: 10,
  deadlineMinutes: 120,
  deadlineEve: true,
};

export const REMINDER_SLOTS = ['event_before', 'deadline_eve', 'deadline_soon', 'custom'] as const;
export type ReminderSlot = (typeof REMINDER_SLOTS)[number];

export interface ReminderTask {
  readonly title: string;
  readonly startAt: Date | null;
  readonly dueAt: Date | null;
  readonly location: string | null;
  /** This item's own alert in minutes before; null = the student's defaults. */
  readonly alertMinutes: number | null;
  /** No reminders for this item. */
  readonly alertOff: boolean;
  /** Last confirm or edit. */
  readonly updatedAt: Date;
}

export interface PlannedReminder {
  readonly slot: ReminderSlot;
  /** When to send. */
  readonly at: Date;
  /** The start (event) or deadline (task) the reminder points at. */
  readonly anchor: Date;
}

export function isEvent(t: Pick<ReminderTask, 'startAt'>): boolean {
  return t.startAt !== null;
}

/** The time a reminder points at: the start of an event, else the deadline. */
export function reminderAnchor(t: Pick<ReminderTask, 'startAt' | 'dueAt'>): Date | null {
  return t.startAt ?? t.dueAt;
}

/** 21:00 Asia/Shanghai on the day before the day of `at`. */
function eveningBefore(at: Date): Date {
  const local = new Date(at.getTime() + OFFSET_MS);
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - OFFSET_MS;
  return new Date(midnight - (24 - DEADLINE_EVE_HOUR) * 3_600_000);
}

/** Every reminder the rules give this item, in time order, whatever the current time. */
export function reminderSlots(task: ReminderTask, s: ReminderSettings): PlannedReminder[] {
  const anchor = reminderAnchor(task);
  if (!anchor || task.alertOff) return [];
  const before = (slot: ReminderSlot, minutes: number): PlannedReminder => ({
    slot,
    at: new Date(anchor.getTime() - minutes * MINUTE),
    anchor,
  });
  if (task.alertMinutes !== null) return [before('custom', task.alertMinutes)];
  if (isEvent(task)) return s.eventMinutes === null ? [] : [before('event_before', s.eventMinutes)];
  const out: PlannedReminder[] = [];
  if (s.deadlineEve) out.push({ slot: 'deadline_eve', at: eveningBefore(anchor), anchor });
  if (s.deadlineMinutes !== null) out.push(before('deadline_soon', s.deadlineMinutes));
  out.sort((a, b) => a.at.getTime() - b.at.getTime());
  // Two reminders closer than an hour say the same thing: keep the later one.
  return out.filter((r, i) => {
    const next = out[i + 1];
    return !next || next.at.getTime() - r.at.getTime() >= 60 * MINUTE;
  });
}

/** Identifies a sent reminder: a new time for the task gives new keys. */
export function reminderKey(r: Pick<PlannedReminder, 'slot' | 'anchor'>): string {
  return `${r.slot}|${r.anchor.toISOString()}`;
}

/**
 * The reminder to send now, or null. Only the latest slot whose time has come counts, so a
 * worker that was down sends one late reminder, not a burst. Never after the anchor time; never
 * twice (`sent` holds `reminderKey`s). A slot whose time had already passed when the task was
 * confirmed or edited is skipped (the student was looking at it then); a slot after that is
 * always sent, however soon (owner report 2026-11-13: a 5-minute alert set 4 minutes ahead was
 * dropped by the old "within 5 minutes of the edit" rule).
 */
export function dueReminder(
  task: ReminderTask,
  s: ReminderSettings,
  now: Date,
  sent: ReadonlySet<string>,
): PlannedReminder | null {
  const due = reminderSlots(task, s).filter((r) => r.at <= now);
  const latest = due.at(-1);
  if (!latest || latest.anchor <= now) return null;
  if (latest.at < task.updatedAt) return null;
  return sent.has(reminderKey(latest)) ? null : latest;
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
  const when = `${dayWord(r.anchor, now)} ${spokenTime(r.anchor)}`;
  const left = `还有 ${timeLeft(r.anchor.getTime() - now.getTime())}`;
  const parts = isEvent(task) ? [`${when} 开始`, left] : [`${when} 截止`, left];
  if (isEvent(task) && task.location) parts.push(task.location.slice(0, 30));
  return { title, body: parts.join(' · ') };
}

/** One line describing the rules in force, for Settings and the agent's reply. */
export function reminderRuleText(s: ReminderSettings): string {
  const minutes = (m: number) =>
    m % 1440 === 0 ? `${m / 1440} 天` : m % 60 === 0 ? `${m / 60} 小时` : `${m} 分钟`;
  const event = s.eventMinutes === null ? '活动不提醒' : `活动开始前 ${minutes(s.eventMinutes)}`;
  const dl: string[] = [];
  if (s.deadlineEve) dl.push(`前一晚 ${DEADLINE_EVE_HOUR}:00`);
  if (s.deadlineMinutes !== null) dl.push(`截止前 ${minutes(s.deadlineMinutes)}`);
  return `${event}；待办${dl.length ? dl.join('、') : '不提醒'}`;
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
export const taskAlertRequestSchema = z.object({
  alertMinutes: z.number().int().min(0).max(MAX_ALERT_MINUTES).nullable(),
  alertOff: z.boolean(),
});

// Agent tool (ADR 0035, design "The agent changes reminder timing")

export const setReminderArgsSchema = z.object({
  /** default: the student's rule for all items of a kind; item: one task found by keyword. */
  target: z.enum(['default', 'item']),
  kind: z.enum(['event', 'deadline']).nullish(),
  keyword: z.string().max(60).nullish(),
  /** Minutes before; null with off=false means "back to the default". */
  minutes: z.number().int().min(0).max(MAX_ALERT_MINUTES).nullish(),
  off: z.boolean().nullish(),
});
export type SetReminderArgs = z.infer<typeof setReminderArgsSchema>;

export interface AlertTaskRef {
  readonly id: string;
  readonly title: string;
  readonly startAt: string | null;
}

export type SetReminderPlan =
  | { readonly kind: 'settings'; readonly settings: ReminderSettings; readonly reply: string }
  | {
      readonly kind: 'item';
      readonly taskId: string;
      readonly alert: { readonly alertMinutes: number | null; readonly alertOff: boolean };
      readonly reply: string;
    }
  | { readonly kind: 'ask'; readonly reply: string };

function minutesWord(m: number): string {
  if (m === 0) return '准点';
  if (m % 1440 === 0) return `${m / 1440} 天`;
  if (m % 60 === 0) return `${m / 60} 小时`;
  return `${m} 分钟`;
}

/**
 * What the student's chat request about reminder timing does (the agent tool `set_reminder`).
 * Pure: the model only fills in the arguments; this decides, from the student's own open tasks,
 * which setting changes, and writes the reply (product text). It never changes a task's state.
 */
export function planSetReminder(
  args: SetReminderArgs,
  current: ReminderSettings,
  openTasks: readonly AlertTaskRef[],
): SetReminderPlan {
  const off = args.off === true;
  const minutes = args.minutes ?? null;
  if (args.target === 'default') {
    const s = { ...current };
    const kinds = args.kind ? [args.kind] : (['event', 'deadline'] as const);
    for (const k of kinds) {
      if (k === 'event') {
        s.eventMinutes = off ? null : (minutes ?? DEFAULT_REMINDER_SETTINGS.eventMinutes);
      } else if (off) {
        s.deadlineMinutes = null;
        s.deadlineEve = false;
      } else {
        s.deadlineMinutes = minutes ?? DEFAULT_REMINDER_SETTINGS.deadlineMinutes;
        if (minutes === null) s.deadlineEve = DEFAULT_REMINDER_SETTINGS.deadlineEve;
      }
    }
    return { kind: 'settings', settings: s, reply: `好，提醒改为：${reminderRuleText(s)}。` };
  }
  const kw = args.keyword?.trim();
  if (!kw) return { kind: 'ask', reply: '要改哪一项的提醒？告诉我它的名字，比如「高数作业」。' };
  const found = openTasks.filter((t) => t.title.includes(kw));
  const exact = found.filter((t) => t.title === kw);
  const pick = exact.length === 1 ? exact : found;
  if (pick.length === 0) return { kind: 'ask', reply: `没有找到和「${kw}」有关的待办。` };
  if (pick.length > 1) {
    const names = pick
      .slice(0, 5)
      .map((t) => `「${t.title}」`)
      .join('、');
    return { kind: 'ask', reply: `有几项都和「${kw}」有关：${names}。是哪一项？` };
  }
  const t = pick[0] as AlertTaskRef;
  const point = t.startAt ? '开始前' : '截止前';
  if (off)
    return {
      kind: 'item',
      taskId: t.id,
      alert: { alertMinutes: null, alertOff: true },
      reply: `好，「${t.title}」不再提醒。`,
    };
  if (minutes === null)
    return {
      kind: 'item',
      taskId: t.id,
      alert: { alertMinutes: null, alertOff: false },
      reply: `好，「${t.title}」改回默认提醒。`,
    };
  const when = minutes === 0 ? (t.startAt ? '开始时' : '截止时') : `${point} ${minutesWord(minutes)}`;
  return {
    kind: 'item',
    taskId: t.id,
    alert: { alertMinutes: minutes, alertOff: false },
    reply: `好，「${t.title}」会在${when}提醒你。`,
  };
}
