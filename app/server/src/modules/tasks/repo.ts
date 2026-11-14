import type { TaskFields } from '@pa/domain';
import { and, desc, eq, gte, inArray, isNotNull, lt, notInArray } from 'drizzle-orm';
import { taskEvents, taskProposals, tasks } from '../../db/schema.ts';
import type { Tx } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';

// Data access for tasks, proposals and task events. Every function takes UserScope first and a
// transaction opened by withUserScope; the user_id filters duplicate what RLS enforces.

export type TaskRow = typeof tasks.$inferSelect;
export type ProposalRow = typeof taskProposals.$inferSelect;

export function fieldsOf(t: TaskRow): TaskFields {
  return {
    type: t.type,
    title: t.title,
    dueAt: t.dueAt ? t.dueAt.toISOString() : null,
    startAt: t.startAt ? t.startAt.toISOString() : null,
    location: t.location,
    requirements: t.requirements,
    alertMinutes: t.alertMinutes,
  };
}

/** Columns for these fields; an absent alert leaves the stored one as it is. */
export function fieldColumns(f: TaskFields) {
  return {
    type: f.type,
    title: f.title,
    dueAt: f.dueAt ? new Date(f.dueAt) : null,
    startAt: f.startAt ? new Date(f.startAt) : null,
    location: f.location || null,
    requirements: f.requirements || null,
    ...(f.alertMinutes !== undefined ? { alertMinutes: f.alertMinutes } : {}),
  };
}

export async function findOpenTaskByKey(scope: UserScope, tx: Tx, key: string): Promise<TaskRow | null> {
  const rows = await tx
    .select()
    .from(tasks)
    .where(and(eq(tasks.userId, scope.userId), eq(tasks.dedupeKey, key), isNotNull(tasks.open)))
    .limit(1);
  return rows[0] ?? null;
}

export async function getTask(scope: UserScope, tx: Tx, id: string, lock = false): Promise<TaskRow | null> {
  const q = tx
    .select()
    .from(tasks)
    .where(and(eq(tasks.userId, scope.userId), eq(tasks.id, id)))
    .limit(1);
  const rows = lock ? await q.for('update') : await q;
  return rows[0] ?? null;
}

export async function listTasks(scope: UserScope, tx: Tx, openOnly: boolean): Promise<TaskRow[]> {
  const where = openOnly
    ? and(eq(tasks.userId, scope.userId), isNotNull(tasks.open))
    : eq(tasks.userId, scope.userId);
  return tx.select().from(tasks).where(where).orderBy(tasks.dueAt, tasks.createdAt).limit(500);
}

export async function insertTask(
  scope: UserScope,
  tx: Tx,
  v: {
    /** The alert must be resolved (the student's default filled in) before a task is stored. */
    fields: TaskFields & { alertMinutes: number | null };
    state: TaskRow['state'];
    dedupeKey: string;
    sourceMessageId: string | null;
    goalId?: string | null;
    repeatLabel?: string | null;
    now: Date;
  },
): Promise<TaskRow> {
  const rows = await tx
    .insert(tasks)
    .values({
      userId: scope.userId,
      ...fieldColumns(v.fields),
      state: v.state,
      dedupeKey: v.dedupeKey,
      sourceMessageId: v.sourceMessageId,
      goalId: v.goalId ?? null,
      repeatLabel: v.repeatLabel ?? null,
      createdAt: v.now,
      updatedAt: v.now,
    })
    .returning();
  const row = rows[0];
  if (!row) throw new Error('task insert returned no row');
  return row;
}

export async function updateTask(
  scope: UserScope,
  tx: Tx,
  id: string,
  set: Partial<ReturnType<typeof fieldColumns>> & {
    state?: TaskRow['state'];
    evidenceLevel?: TaskRow['evidenceLevel'];
    dedupeKey?: string;
    updatedAt: Date;
  },
): Promise<TaskRow> {
  const rows = await tx
    .update(tasks)
    .set(set)
    .where(and(eq(tasks.userId, scope.userId), eq(tasks.id, id)))
    .returning();
  const row = rows[0];
  if (!row) throw new Error('task update matched no row');
  return row;
}

export async function setTaskAlert(
  scope: UserScope,
  tx: Tx,
  id: string,
  set: { alertMinutes: number | null; updatedAt: Date },
): Promise<TaskRow> {
  const rows = await tx
    .update(tasks)
    .set(set)
    .where(and(eq(tasks.userId, scope.userId), eq(tasks.id, id)))
    .returning();
  const row = rows[0];
  if (!row) throw new Error('task update matched no row');
  return row;
}

export async function insertTaskEvent(
  scope: UserScope,
  tx: Tx,
  v: { taskId: string; actor: 'user' | 'system'; event: string; from: string | null; to: string; at: Date },
): Promise<void> {
  await tx.insert(taskEvents).values({
    userId: scope.userId,
    taskId: v.taskId,
    actor: v.actor,
    event: v.event,
    fromState: v.from,
    toState: v.to,
    at: v.at,
  });
}

export async function getProposal(
  scope: UserScope,
  tx: Tx,
  id: string,
  lock = false,
): Promise<ProposalRow | null> {
  const q = tx
    .select()
    .from(taskProposals)
    .where(and(eq(taskProposals.userId, scope.userId), eq(taskProposals.id, id)))
    .limit(1);
  const rows = lock ? await q.for('update') : await q;
  return rows[0] ?? null;
}

export async function getProposalByMessage(
  scope: UserScope,
  tx: Tx,
  messageId: string,
  seq = 0,
): Promise<ProposalRow | null> {
  const rows = await tx
    .select()
    .from(taskProposals)
    .where(
      and(
        eq(taskProposals.userId, scope.userId),
        eq(taskProposals.messageId, messageId),
        eq(taskProposals.seq, seq),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function getProposals(scope: UserScope, tx: Tx, ids: readonly string[]): Promise<ProposalRow[]> {
  if (ids.length === 0) return [];
  return tx
    .select()
    .from(taskProposals)
    .where(and(eq(taskProposals.userId, scope.userId), inArray(taskProposals.id, [...ids])));
}

export async function insertProposal(
  scope: UserScope,
  tx: Tx,
  v: Omit<typeof taskProposals.$inferInsert, 'id' | 'userId'>,
): Promise<ProposalRow> {
  const rows = await tx
    .insert(taskProposals)
    .values({ ...v, userId: scope.userId })
    .returning();
  const row = rows[0];
  if (!row) throw new Error('proposal insert returned no row');
  return row;
}

export async function setProposalStatus(
  scope: UserScope,
  tx: Tx,
  id: string,
  set: { status: ProposalRow['status']; decidedAt?: Date; taskId?: string | null },
): Promise<void> {
  await tx
    .update(taskProposals)
    .set(set)
    .where(and(eq(taskProposals.userId, scope.userId), eq(taskProposals.id, id)));
}

/** The newest proposal that is still waiting on an answer to its question. */
export async function latestOpenQuestion(scope: UserScope, tx: Tx, since: Date): Promise<ProposalRow | null> {
  const rows = await tx
    .select()
    .from(taskProposals)
    .where(
      and(
        eq(taskProposals.userId, scope.userId),
        eq(taskProposals.status, 'pending'),
        eq(taskProposals.needsInfo, 'yes'),
        gte(taskProposals.createdAt, since),
      ),
    )
    .orderBy(desc(taskProposals.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

export async function pendingProposals(scope: UserScope, tx: Tx): Promise<ProposalRow[]> {
  return tx
    .select()
    .from(taskProposals)
    .where(and(eq(taskProposals.userId, scope.userId), eq(taskProposals.status, 'pending')))
    .orderBy(desc(taskProposals.createdAt))
    .limit(50);
}

export async function completedSince(scope: UserScope, tx: Tx, since: Date): Promise<TaskRow[]> {
  return tx
    .select()
    .from(tasks)
    .where(and(eq(tasks.userId, scope.userId), eq(tasks.state, 'completed'), gte(tasks.updatedAt, since)))
    .orderBy(desc(tasks.updatedAt))
    .limit(50);
}

/** Tasks of the given goals, oldest first. */
export async function tasksOfGoals(scope: UserScope, tx: Tx, goalIds: readonly string[]): Promise<TaskRow[]> {
  if (goalIds.length === 0) return [];
  return tx
    .select()
    .from(tasks)
    .where(and(eq(tasks.userId, scope.userId), inArray(tasks.goalId, [...goalIds])))
    .orderBy(tasks.dueAt)
    .limit(5000);
}

/** Tasks due in [start, end), except cancelled and archived ones (calendar view). */
export async function dueBetween(scope: UserScope, tx: Tx, start: Date, end: Date): Promise<TaskRow[]> {
  return tx
    .select()
    .from(tasks)
    .where(
      and(
        eq(tasks.userId, scope.userId),
        gte(tasks.dueAt, start),
        lt(tasks.dueAt, end),
        notInArray(tasks.state, ['cancelled', 'archived']),
      ),
    )
    .orderBy(tasks.dueAt)
    .limit(1000);
}

/** Cards still waiting for the student, newest first (chat round 2: given to the model). */
export async function openCards(
  scope: UserScope,
  tx: Tx,
  since: Date,
  limit: number,
): Promise<ProposalRow[]> {
  return tx
    .select()
    .from(taskProposals)
    .where(
      and(
        eq(taskProposals.userId, scope.userId),
        eq(taskProposals.status, 'pending'),
        gte(taskProposals.createdAt, since),
      ),
    )
    .orderBy(desc(taskProposals.createdAt), desc(taskProposals.seq))
    .limit(limit);
}

export async function updateProposalFields(
  scope: UserScope,
  tx: Tx,
  id: string,
  set: Pick<ProposalRow, 'extracted' | 'fieldConfidence' | 'needsInfo' | 'question'>,
): Promise<ProposalRow> {
  const rows = await tx
    .update(taskProposals)
    .set(set)
    .where(and(eq(taskProposals.userId, scope.userId), eq(taskProposals.id, id)))
    .returning();
  const row = rows[0];
  if (!row) throw new Error('proposal update matched no row');
  return row;
}
