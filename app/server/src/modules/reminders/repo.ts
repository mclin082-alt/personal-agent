import { DEFAULT_REMINDER_SETTINGS, type ReminderSettings, reminderKey } from '@pa/domain';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { pushSubscriptions, reminderSettings, reminders, tasks } from '../../db/schema.ts';
import type { Tx } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';

// Data access for reminders (ADR 0035). Every function takes UserScope first and a transaction
// opened by withUserScope; the user_id filters duplicate what RLS enforces.

export type SubscriptionRow = typeof pushSubscriptions.$inferSelect;
export type ReminderRow = typeof reminders.$inferSelect;
export type ReminderTaskRow = Pick<
  typeof tasks.$inferSelect,
  | 'id'
  | 'title'
  | 'startAt'
  | 'dueAt'
  | 'location'
  | 'alertMinutes'
  | 'alertMinutes2'
  | 'allDay'
  | 'updatedAt'
  | 'state'
>;

export async function getSettings(scope: UserScope, tx: Tx): Promise<ReminderSettings> {
  const rows = await tx.select().from(reminderSettings).where(eq(reminderSettings.userId, scope.userId));
  const r = rows[0];
  return r ? { defaultAlertMinutes: r.defaultAlertMinutes } : DEFAULT_REMINDER_SETTINGS;
}

export async function putSettings(scope: UserScope, tx: Tx, s: ReminderSettings, at: Date): Promise<void> {
  const values = { ...s, updatedAt: at };
  await tx
    .insert(reminderSettings)
    .values({ userId: scope.userId, ...values })
    .onConflictDoUpdate({ target: reminderSettings.userId, set: values });
}

export async function activeSubscriptions(scope: UserScope, tx: Tx): Promise<SubscriptionRow[]> {
  return tx
    .select()
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, scope.userId), isNull(pushSubscriptions.disabledAt)))
    .orderBy(desc(pushSubscriptions.createdAt));
}

/** A device subscribing again (new keys, or after being disabled) replaces its old row. */
export async function upsertSubscription(
  scope: UserScope,
  tx: Tx,
  v: { endpoint: string; p256dh: string; auth: string; label: string; at: Date },
): Promise<SubscriptionRow> {
  const set = { p256dh: v.p256dh, auth: v.auth, label: v.label, disabledAt: null };
  const rows = await tx
    .insert(pushSubscriptions)
    .values({ userId: scope.userId, endpoint: v.endpoint, createdAt: v.at, ...set })
    .onConflictDoUpdate({ target: [pushSubscriptions.userId, pushSubscriptions.endpoint], set })
    .returning();
  return rows[0] as SubscriptionRow;
}

export async function deleteSubscription(
  scope: UserScope,
  tx: Tx,
  where: { endpoint: string } | { id: string },
): Promise<number> {
  const match =
    'id' in where ? eq(pushSubscriptions.id, where.id) : eq(pushSubscriptions.endpoint, where.endpoint);
  const rows = await tx
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, scope.userId), match))
    .returning({ id: pushSubscriptions.id });
  return rows.length;
}

export async function markSubscription(
  scope: UserScope,
  tx: Tx,
  id: string,
  set: { lastSentAt?: Date; disabledAt?: Date },
): Promise<void> {
  await tx
    .update(pushSubscriptions)
    .set(set)
    .where(and(eq(pushSubscriptions.userId, scope.userId), eq(pushSubscriptions.id, id)));
}

export async function tasksByIds(
  scope: UserScope,
  tx: Tx,
  ids: readonly string[],
): Promise<ReminderTaskRow[]> {
  if (ids.length === 0) return [];
  return tx
    .select({
      id: tasks.id,
      title: tasks.title,
      startAt: tasks.startAt,
      dueAt: tasks.dueAt,
      location: tasks.location,
      alertMinutes: tasks.alertMinutes,
      alertMinutes2: tasks.alertMinutes2,
      allDay: tasks.allDay,
      updatedAt: tasks.updatedAt,
      state: tasks.state,
    })
    .from(tasks)
    .where(and(eq(tasks.userId, scope.userId), inArray(tasks.id, [...ids])));
}

/** Rows already claimed for these tasks, as `reminderKey`s (slot, anchor, send time) per task. */
export async function sentKeys(
  scope: UserScope,
  tx: Tx,
  taskIds: readonly string[],
): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  if (taskIds.length === 0) return out;
  const rows = await tx
    .select({
      taskId: reminders.taskId,
      slot: reminders.slot,
      anchorAt: reminders.anchorAt,
      sendAt: reminders.sendAt,
    })
    .from(reminders)
    .where(and(eq(reminders.userId, scope.userId), inArray(reminders.taskId, [...taskIds])));
  for (const r of rows) {
    const set = out.get(r.taskId) ?? new Set<string>();
    set.add(reminderKey({ slot: r.slot, anchor: r.anchorAt, at: r.sendAt }));
    out.set(r.taskId, set);
  }
  return out;
}

/**
 * Claims one reminder. The unique (task, slot, anchor, send time) index makes a second worker, or a retry
 * after a crash, get null here instead of sending again (RR-07).
 */
export async function claimReminder(
  scope: UserScope,
  tx: Tx,
  v: { taskId: string; slot: ReminderRow['slot']; anchorAt: Date; sendAt: Date; at: Date },
): Promise<ReminderRow | null> {
  const rows = await tx
    .insert(reminders)
    .values({ userId: scope.userId, ...v, state: 'sending', createdAt: v.at })
    .onConflictDoNothing()
    .returning();
  return rows[0] ?? null;
}

export async function finishReminder(
  scope: UserScope,
  tx: Tx,
  id: string,
  set: { state: ReminderRow['state']; sentAt: Date | null; pushStatus: number | null },
): Promise<void> {
  await tx
    .update(reminders)
    .set(set)
    .where(and(eq(reminders.userId, scope.userId), eq(reminders.id, id)));
}

/** First tap only (RR-18). */
export async function markOpened(scope: UserScope, tx: Tx, id: string, at: Date): Promise<boolean> {
  const rows = await tx
    .update(reminders)
    .set({ openedAt: at })
    .where(and(eq(reminders.userId, scope.userId), eq(reminders.id, id), isNull(reminders.openedAt)))
    .returning({ id: reminders.id });
  return rows.length > 0;
}
