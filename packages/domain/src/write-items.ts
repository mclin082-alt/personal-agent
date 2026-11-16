import { z } from 'zod';
import { alertMinutesSchema, alertWord } from './reminders.ts';
import { shanghaiDate } from './time.ts';
import { hasNoEnd, ITEM_KINDS, shapeTimes, type TaskFields, taskFieldsSchema } from './understanding.ts';

/**
 * The one door for items (ADR 0039, docs/design/features/items.md). The form and the chat tool
 * `write_items` save through the same server function; the rules here are pure: field shapes,
 * all-day times, repeat, overlaps and edits. The model only fills in the arguments.
 */

export const MAX_WRITE_ITEMS = 10;
/** One repeat rule makes at most this many items (each occurrence is its own item). */
export const MAX_OCCURRENCES = 100;

const nullableText = z.string().trim().max(500).nullish();
const score = z.number().min(0).max(1);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Repeat (N17): each occurrence becomes its own item; the end date is required. */
export const repeatRuleSchema = z.object({
  freq: z.enum(['daily', 'weekly', 'monthly']),
  /** Weekly only: 1 = Monday … 7 = Sunday; empty = the weekday of the first item. */
  weekdays: z.array(z.number().int().min(1).max(7)).max(7).default([]),
  /** Last day, YYYY-MM-DD (Asia/Shanghai), inclusive. */
  until: z.string().regex(DATE),
});
export type RepeatRule = z.infer<typeof repeatRuleSchema>;

export const writeItemSchema = z.object({
  /** null = a new item. Otherwise a short part of an existing item's title, to edit that item. */
  match: z.string().trim().max(60).nullish(),
  /** Number of an item the server listed in this conversation (items_in_conversation), to edit it. */
  item: z.number().int().min(1).max(30).nullish(),
  /** event (日程: has a start, the end is optional) or task (待办: has a deadline). */
  kind: z.enum(ITEM_KINDS).nullish(),
  type: z.enum(['submit', 'attend', 'collect']).nullish(),
  title: z.string().trim().max(80).nullish(),
  due_at: z.string().max(40).nullish(),
  start_at: z.string().max(40).nullish(),
  /** Event: all day. Task: a date without a time (due 23:59). */
  all_day: z.boolean().nullish(),
  location: z.string().trim().max(120).nullish(),
  requirements: nullableText,
  /** Minutes before the start or deadline; null = the input did not say. */
  alert_minutes: alertMinutesSchema.nullish(),
  /** true = no notification for this item. */
  alert_off: z.boolean().nullish(),
  /** A second notification, minutes before. */
  alert_minutes_2: alertMinutesSchema.nullish(),
  /** New items only. */
  repeat: z
    .object({
      freq: z.enum(['daily', 'weekly', 'monthly']),
      weekdays: z.array(z.number().int().min(1).max(7)).max(7).nullish(),
      until: z.string().max(20).nullish(),
    })
    .nullish(),
  /** New items only. */
  confidence: z.object({ type: score, title: score, due_at: score, location: score }).partial().nullish(),
  question: z.string().trim().max(200).nullish(),
});
export type WriteItem = z.infer<typeof writeItemSchema>;

export const writeItemsArgsSchema = z
  .object({
    items: z.array(writeItemSchema).max(MAX_WRITE_ITEMS).default([]),
    /** Changes the student's default for new items. */
    default_alert_minutes: alertMinutesSchema.nullish(),
    default_alert_off: z.boolean().nullish(),
  })
  .refine((a) => a.items.length > 0 || a.default_alert_minutes != null || a.default_alert_off === true, {
    message: 'nothing to write',
  });
export type WriteItemsArgs = z.infer<typeof writeItemsArgsSchema>;

/** True for an entry that edits an existing item. */
export const isEdit = (i: WriteItem) => !!i.match || i.item != null;

/** What the item says about notifying: a value, off, or nothing said. */
export function stated(item: Pick<WriteItem, 'alert_minutes' | 'alert_off'>): number | null | undefined {
  if (item.alert_off === true) return null;
  return item.alert_minutes ?? undefined;
}

/** The student's new default, or undefined when the call does not change it. */
export function statedDefault(a: WriteItemsArgs): number | null | undefined {
  if (a.default_alert_off === true) return null;
  return a.default_alert_minutes ?? undefined;
}

/** A repeat the model gave, or a reason it cannot be used yet (the end date is required). */
export function statedRepeat(item: Pick<WriteItem, 'repeat'>): RepeatRule | 'needs_until' | null {
  if (!item.repeat) return null;
  const until = item.repeat.until ?? '';
  if (!DATE.test(until)) return 'needs_until';
  return { freq: item.repeat.freq, weekdays: item.repeat.weekdays ?? [], until };
}

export interface OpenItemRef {
  readonly id: string;
  readonly title: string;
}

export type MatchResult<T extends OpenItemRef> =
  | { readonly kind: 'one'; readonly item: T }
  | { readonly kind: 'none' }
  | { readonly kind: 'many'; readonly items: readonly T[] };

/** The student's open item a keyword names: an exact title wins, else the one that contains it. */
export function matchItem<T extends OpenItemRef>(keyword: string, open: readonly T[]): MatchResult<T> {
  const kw = keyword.trim();
  const exact = open.filter((t) => t.title === kw);
  if (exact.length === 1) return { kind: 'one', item: exact[0] as T };
  const found = open.filter((t) => t.title.includes(kw) || (kw.length >= 2 && kw.includes(t.title)));
  if (found.length === 1) return { kind: 'one', item: found[0] as T };
  return found.length === 0 ? { kind: 'none' } : { kind: 'many', items: found };
}

const time = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : null);

/** `11月14日 15:00` (product text); all-day and date-only show the date alone. */
export function shortTime(iso: string | null, dateOnly = false): string {
  if (!iso) return '无';
  const d = new Date(new Date(iso).getTime() + 8 * 3_600_000);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const [, month, day] = shanghaiDate(new Date(iso)).split('-').map(Number);
  return dateOnly ? `${month}月${day}日` : `${month}月${day}日 ${hh}:${mm}`;
}

/**
 * `11月18日 14:00 → 15:00`: an old → new time, the date written once when it stays the same
 * (N17, mock-up 5).
 */
export function timeMove(from: string | null, to: string | null, fromDateOnly: boolean, toDateOnly: boolean) {
  const a = shortTime(from, fromDateOnly);
  const b = shortTime(to, toDateOnly);
  const sameDay =
    from && to && !fromDateOnly && !toDateOnly && shanghaiDate(new Date(from)) === shanghaiDate(new Date(to));
  return `${a} → ${sameDay ? b.slice(b.indexOf(' ') + 1) : b}`;
}

/** `YYYY-MM-DD` + `HH:MM` in Asia/Shanghai as an ISO instant. */
export function shanghaiAt(date: string, hhmm: string): string {
  return new Date(`${date}T${hhmm}:00+08:00`).toISOString();
}

/**
 * Times in the shape of the item (N17). All-day event: 00:00 of its first day to 23:59 of its
 * last. Date-only task: 23:59 of its day. Others unchanged. Pure; used by both writers.
 */
export function normalizeTimes<T extends Pick<TaskFields, 'startAt' | 'dueAt' | 'allDay'>>(f: T): T {
  if (!f.allDay) return f;
  if (f.startAt) {
    const first = shanghaiDate(new Date(f.startAt));
    const last = f.dueAt ? shanghaiDate(new Date(f.dueAt)) : first;
    return {
      ...f,
      startAt: shanghaiAt(first, '00:00'),
      dueAt: shanghaiAt(last < first ? first : last, '23:59'),
    };
  }
  if (f.dueAt) return { ...f, dueAt: shanghaiAt(shanghaiDate(new Date(f.dueAt)), '23:59') };
  return f;
}

const DAY_MS = 86_400_000;

/** ISO weekday (1 = Monday … 7 = Sunday) of a `YYYY-MM-DD` date. */
function isoWeekday(date: string): number {
  const wd = new Date(`${date}T12:00:00+08:00`).getUTCDay();
  return wd === 0 ? 7 : wd;
}

export type RepeatExpansion =
  | { readonly ok: true; readonly dates: readonly string[] }
  | { readonly ok: false; readonly reason: 'too_many' | 'bad_until' };

/** The dates a repeat rule gives, from the first item's date to `until`, inclusive. */
export function repeatDates(first: string, rule: RepeatRule): RepeatExpansion {
  if (rule.until < first) return { ok: false, reason: 'bad_until' };
  const weekdays = rule.weekdays.length > 0 ? new Set(rule.weekdays) : new Set([isoWeekday(first)]);
  const dom = Number(first.slice(8));
  const dates: string[] = [];
  const start = new Date(`${first}T12:00:00+08:00`).getTime();
  for (let i = 0; ; i++) {
    const date = shanghaiDate(new Date(start + i * DAY_MS));
    if (date > rule.until) break;
    const take =
      rule.freq === 'daily' ||
      (rule.freq === 'weekly' && weekdays.has(isoWeekday(date))) ||
      (rule.freq === 'monthly' && Number(date.slice(8)) === dom);
    if (take) dates.push(date);
    if (dates.length > MAX_OCCURRENCES) return { ok: false, reason: 'too_many' };
  }
  return { ok: true, dates };
}

/** The item's times moved to another day, keeping clock time and length. */
export function onDate<T extends Pick<TaskFields, 'startAt' | 'dueAt'>>(
  f: T,
  first: string,
  date: string,
): T {
  const shift = new Date(`${date}T12:00:00+08:00`).getTime() - new Date(`${first}T12:00:00+08:00`).getTime();
  const move = (iso: string | null | undefined) =>
    iso ? new Date(new Date(iso).getTime() + shift).toISOString() : null;
  return { ...f, startAt: move(f.startAt), dueAt: move(f.dueAt) };
}

/** `每天` / `每周一、三` / `每月` + ` · 到 12月20日` (product text). */
export function repeatWord(rule: RepeatRule): string {
  const names = ['', '一', '二', '三', '四', '五', '六', '日'];
  const what =
    rule.freq === 'daily'
      ? '每天'
      : rule.freq === 'monthly'
        ? '每月'
        : rule.weekdays.length > 0
          ? `每周${[...rule.weekdays]
              .sort()
              .map((d) => names[d])
              .join('、')}`
          : '每周';
  const [, m, d] = rule.until.split('-').map(Number);
  return `${what} · 到 ${m}月${d}日`;
}

export interface TimedItem {
  readonly id: string;
  readonly title: string;
  readonly startAt: string | null;
  readonly dueAt: string | null;
  readonly allDay?: boolean;
}

/** An event's time block in ms; one without an end takes half an hour (as drawn). */
function block(t: TimedItem): [number, number] | null {
  if (!t.startAt || !t.dueAt || t.allDay) return null;
  const s = new Date(t.startAt).getTime();
  const e = new Date(t.dueAt).getTime();
  return [s, e > s ? e : s + 30 * 60_000];
}

/** Events whose time overlaps this one (N17: an overlap never blocks; it is named). */
export function overlapping<T extends TimedItem>(item: TimedItem, others: readonly T[]): T[] {
  const a = block(item);
  if (!a) return [];
  return others.filter((o) => {
    if (o.id === item.id) return false;
    const b = block(o);
    return !!b && a[0] < b[1] && b[0] < a[1];
  });
}

/** `与「组会」时间重叠` (product text). */
export function overlapLine(titles: readonly string[]): string {
  return `与${titles.map((t) => `「${t}」`).join('、')}时间重叠`;
}

export type EditPlan =
  | { readonly kind: 'edit'; readonly fields: TaskFields; readonly changes: readonly string[] }
  | { readonly kind: 'unchanged' }
  | { readonly kind: 'invalid' };

type Current = TaskFields & {
  alertMinutes: number | null;
  alertMinutes2?: number | null | undefined;
  allDay?: boolean | undefined;
};

/** The changed fields of an edit as product text, old → new. */
export function changeLines(current: Current, f: Current): string[] {
  const changes: string[] = [];
  if (f.title !== current.title) changes.push(`名称：${current.title} → ${f.title}`);
  const dOnlyOld = !!current.allDay;
  const dOnly = !!f.allDay;
  if (dOnly !== dOnlyOld) changes.push(dOnly ? (f.startAt ? '改为全天' : '改为只有日期') : '改为指定时间');
  if (time(f.startAt) !== time(current.startAt)) {
    changes.push(`开始：${timeMove(current.startAt ?? null, f.startAt ?? null, dOnlyOld, dOnly)}`);
  }
  const noEnd = (x: { startAt?: string | null; dueAt: string | null }) =>
    hasNoEnd({ ...x, startAt: x.startAt ?? null });
  if (time(f.dueAt) !== time(current.dueAt) && !(noEnd(f) && noEnd(current))) {
    const label = f.startAt ? '结束' : '截止';
    if (noEnd(f) || noEnd(current)) {
      const end = (x: Current, d: boolean) => (noEnd(x) ? '无' : shortTime(x.dueAt, d));
      changes.push(`${label}：${end(current, dOnlyOld)} → ${end(f, dOnly)}`);
    } else {
      changes.push(`${label}：${timeMove(current.dueAt, f.dueAt, dOnlyOld, dOnly)}`);
    }
  }
  if ((f.location ?? null) !== (current.location ?? null)) {
    changes.push(`地点：${current.location ?? '无'} → ${f.location ?? '无'}`);
  }
  if ((f.requirements ?? null) !== (current.requirements ?? null)) changes.push('备注已更新');
  if ((f.alertMinutes ?? null) !== current.alertMinutes) {
    changes.push(`提醒：${alertWord(current.alertMinutes)} → ${alertWord(f.alertMinutes ?? null)}`);
  }
  if ((f.alertMinutes2 ?? null) !== (current.alertMinutes2 ?? null)) {
    const w = (m: number | null) => (m === null ? '无' : alertWord(m));
    changes.push(`第二次提醒：${w(current.alertMinutes2 ?? null)} → ${w(f.alertMinutes2 ?? null)}`);
  }
  return changes;
}

/**
 * An edit keeps every field the item does not mention. Times move together: a new start without
 * an end keeps the length of the block. Returns the changed fields as product text, old → new.
 */
export function planEdit(current: Current, item: WriteItem): EditPlan {
  let startAt = current.startAt ?? null;
  let dueAt = current.dueAt;
  if (item.start_at && !item.due_at && startAt && dueAt) {
    const length = new Date(dueAt).getTime() - new Date(startAt).getTime();
    startAt = item.start_at;
    dueAt = new Date(new Date(item.start_at).getTime() + length).toISOString();
  } else {
    if (item.due_at) dueAt = item.due_at;
    if (item.start_at) startAt = item.start_at;
  }
  // A kind said in the edit reshapes the times (an event gets an end no earlier than its start).
  if (item.kind) ({ startAt, dueAt } = shapeTimes(item.kind, startAt, dueAt));
  // A new clock time ends "all day" / "date only" unless the edit says so again.
  const allDay = item.all_day ?? (item.start_at || item.due_at ? false : (current.allDay ?? false));
  const alert = stated(item);
  const next = normalizeTimes({
    type: item.type ?? current.type,
    title: item.title || current.title,
    dueAt,
    startAt,
    location: item.location ?? current.location,
    requirements: item.requirements ?? current.requirements,
    alertMinutes: alert === undefined ? current.alertMinutes : alert,
    alertMinutes2:
      item.alert_minutes_2 !== undefined && item.alert_minutes_2 !== null
        ? item.alert_minutes_2
        : (current.alertMinutes2 ?? null),
    allDay,
  });
  const parsed = taskFieldsSchema.safeParse(next);
  if (!parsed.success) return { kind: 'invalid' };
  const f = parsed.data as Current;
  const changes = changeLines(current, f);
  return changes.length === 0 ? { kind: 'unchanged' } : { kind: 'edit', fields: f, changes };
}
