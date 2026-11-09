import { and, desc, eq } from 'drizzle-orm';
import { goals } from '../../db/schema.ts';
import type { Tx } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';

// Data access for goals (ADR 0024). UserScope first; the user_id filters duplicate what RLS enforces.

export type GoalRow = typeof goals.$inferSelect;

export async function getGoal(scope: UserScope, tx: Tx, id: string, lock = false): Promise<GoalRow | null> {
  const q = tx
    .select()
    .from(goals)
    .where(and(eq(goals.userId, scope.userId), eq(goals.id, id)))
    .limit(1);
  const rows = lock ? await q.for('update') : await q;
  return rows[0] ?? null;
}

export async function getGoalByMessage(scope: UserScope, tx: Tx, messageId: string): Promise<GoalRow | null> {
  const rows = await tx
    .select()
    .from(goals)
    .where(and(eq(goals.userId, scope.userId), eq(goals.messageId, messageId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function listGoals(scope: UserScope, tx: Tx): Promise<GoalRow[]> {
  return tx
    .select()
    .from(goals)
    .where(eq(goals.userId, scope.userId))
    .orderBy(desc(goals.createdAt))
    .limit(200);
}

export async function insertGoal(
  scope: UserScope,
  tx: Tx,
  v: { messageId: string | null; plan: unknown; status: GoalRow['status']; now: Date },
): Promise<GoalRow> {
  const rows = await tx
    .insert(goals)
    .values({
      userId: scope.userId,
      messageId: v.messageId,
      plan: v.plan,
      status: v.status,
      createdAt: v.now,
      updatedAt: v.now,
    })
    .returning();
  const row = rows[0];
  if (!row) throw new Error('goal insert returned no row');
  return row;
}

export async function updateGoal(
  scope: UserScope,
  tx: Tx,
  id: string,
  set: { status: GoalRow['status']; plan?: unknown; updatedAt: Date },
): Promise<GoalRow> {
  const rows = await tx
    .update(goals)
    .set(set)
    .where(and(eq(goals.userId, scope.userId), eq(goals.id, id)))
    .returning();
  const row = rows[0];
  if (!row) throw new Error('goal update matched no row');
  return row;
}
