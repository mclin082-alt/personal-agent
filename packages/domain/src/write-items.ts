import { z } from 'zod';
import { alertMinutesSchema, alertWord } from './reminders.ts';
import { shanghaiDate } from './time.ts';
import { hasNoEnd, ITEM_KINDS, shapeTimes, type TaskFields, taskFieldsSchema } from './understanding.ts';

/**
 * The one write tool of the chat (ADR 0035 round 2, docs/design/features/notifications.md). One call
 * creates or edits one or many items; when to notify is an ordinary field of each item, and the
 * call can also change the student's default. Pure: the model fills in the arguments, these
 * functions decide what changes; the server applies it under the student's scope.
 */

export const MAX_WRITE_ITEMS = 10;

const nullableText = z.string().trim().max(500).nullish();
const score = z.number().min(0).max(1);

export const writeItemSchema = z.object({
  /** null = a new item. Otherwise a short part of an existing item's title, to edit that item. */
  match: z.string().trim().max(60).nullish(),
  /** Number of a card still waiting for confirmation (the open cards in the prompt), to change it. */
  card: z.number().int().min(1).max(9).nullish(),
  /** event (日程: has a start, the end is optional) or task (待办: has a deadline). */
  kind: z.enum(ITEM_KINDS).nullish(),
  type: z.enum(['submit', 'attend', 'collect']).nullish(),
  title: z.string().trim().max(80).nullish(),
  due_at: z.string().max(40).nullish(),
  start_at: z.string().max(40).nullish(),
  location: z.string().trim().max(120).nullish(),
  requirements: nullableText,
  /** Minutes before the start or deadline; null = the input did not say. */
  alert_minutes: alertMinutesSchema.nullish(),
  /** true = no notification for this item. */
  alert_off: z.boolean().nullish(),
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

/** `11月14日 15:00` (product text). */
function shortTime(iso: string | null): string {
  if (!iso) return '无';
  const d = new Date(new Date(iso).getTime() + 8 * 3_600_000);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const [, month, day] = shanghaiDate(new Date(iso)).split('-').map(Number);
  return `${month}月${day}日 ${hh}:${mm}`;
}

export type EditPlan =
  | { readonly kind: 'edit'; readonly fields: TaskFields; readonly changes: readonly string[] }
  | { readonly kind: 'unchanged' }
  | { readonly kind: 'invalid' };

/**
 * An edit keeps every field the item does not mention. Times move together: a new start without
 * an end keeps the length of the block. Returns the changed fields as product text, old → new.
 */
export function planEdit(current: TaskFields & { alertMinutes: number | null }, item: WriteItem): EditPlan {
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
  const alert = stated(item);
  const next = {
    type: item.type ?? current.type,
    title: item.title || current.title,
    dueAt,
    startAt,
    location: item.location ?? current.location,
    requirements: item.requirements ?? current.requirements,
    alertMinutes: alert === undefined ? current.alertMinutes : alert,
  };
  const parsed = taskFieldsSchema.safeParse(next);
  if (!parsed.success) return { kind: 'invalid' };
  const f = parsed.data;
  const changes: string[] = [];
  if (f.title !== current.title) changes.push(`名称：${current.title} → ${f.title}`);
  if (time(f.startAt) !== time(current.startAt)) {
    changes.push(`开始：${shortTime(current.startAt ?? null)} → ${shortTime(f.startAt ?? null)}`);
  }
  const noEnd = (x: { startAt?: string | null; dueAt: string | null }) =>
    hasNoEnd({ ...x, startAt: x.startAt ?? null });
  if (time(f.dueAt) !== time(current.dueAt) && !(noEnd(f) && noEnd(current))) {
    const end = (x: { startAt?: string | null; dueAt: string | null }) =>
      noEnd(x) ? '无' : shortTime(x.dueAt);
    changes.push(`${f.startAt ? '结束' : '截止'}：${end(current)} → ${end(f)}`);
  }
  if ((f.location ?? null) !== (current.location ?? null)) {
    changes.push(`地点：${current.location ?? '无'} → ${f.location ?? '无'}`);
  }
  if ((f.requirements ?? null) !== (current.requirements ?? null)) changes.push('备注已更新');
  const nextAlert = f.alertMinutes ?? null;
  if (nextAlert !== current.alertMinutes) {
    changes.push(`提醒：${alertWord(current.alertMinutes)} → ${alertWord(nextAlert)}`);
  }
  return changes.length === 0 ? { kind: 'unchanged' } : { kind: 'edit', fields: f, changes };
}
