import { and, asc, desc, eq, gte, lt } from 'drizzle-orm';
import { memories, memoryLog } from '../../db/schema.ts';
import type { Tx } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';

// Data access for memory files. UserScope first; RLS enforces the same filter.

export type MemoryRow = typeof memories.$inferSelect;

const own = (scope: UserScope, name: string) =>
  and(eq(memories.userId, scope.userId), eq(memories.name, name));

export async function getMemory(scope: UserScope, tx: Tx, name: string): Promise<MemoryRow | null> {
  const rows = await tx.select().from(memories).where(own(scope, name)).limit(1);
  return rows[0] ?? null;
}

export async function listMemories(scope: UserScope, tx: Tx): Promise<MemoryRow[]> {
  return tx.select().from(memories).where(eq(memories.userId, scope.userId)).orderBy(asc(memories.name));
}

/** Locks the user's file for this transaction, creating an empty one first if needed. */
export async function lockMemory(scope: UserScope, tx: Tx, name: string): Promise<MemoryRow> {
  await tx
    .insert(memories)
    .values({ userId: scope.userId, name, body: '', data: {} })
    .onConflictDoNothing({ target: [memories.userId, memories.name] });
  const rows = await tx.select().from(memories).where(own(scope, name)).for('update');
  const row = rows[0];
  if (!row) throw new Error('memory row missing after insert');
  return row;
}

export async function writeMemory(
  scope: UserScope,
  tx: Tx,
  name: string,
  set: { body: string; data: unknown; updatedAt: Date },
): Promise<void> {
  await tx.update(memories).set(set).where(own(scope, name));
}

export async function deleteMemory(scope: UserScope, tx: Tx, name: string): Promise<boolean> {
  const rows = await tx.delete(memories).where(own(scope, name)).returning({ id: memories.id });
  return rows.length > 0;
}

// --- the trail (ADR 0046) ---------------------------------------------------------------------

export type MemoryLogRow = typeof memoryLog.$inferSelect;
export type MemoryLogInsert = Omit<typeof memoryLog.$inferInsert, 'id' | 'userId'>;

export async function insertLog(scope: UserScope, tx: Tx, row: MemoryLogInsert): Promise<void> {
  await tx.insert(memoryLog).values({ ...row, userId: scope.userId });
}

export async function logSince(scope: UserScope, tx: Tx, since: Date): Promise<MemoryLogRow[]> {
  return tx
    .select()
    .from(memoryLog)
    .where(and(eq(memoryLog.userId, scope.userId), gte(memoryLog.at, since)))
    .orderBy(asc(memoryLog.at));
}

export async function deleteLogBetween(scope: UserScope, tx: Tx, from: Date, to: Date): Promise<number> {
  const rows = await tx
    .delete(memoryLog)
    .where(and(eq(memoryLog.userId, scope.userId), gte(memoryLog.at, from), lt(memoryLog.at, to)))
    .returning({ id: memoryLog.id });
  return rows.length;
}

export async function lastUpkeep(scope: UserScope, tx: Tx): Promise<Date | null> {
  const rows = await tx
    .select({ at: memoryLog.at })
    .from(memoryLog)
    .where(and(eq(memoryLog.userId, scope.userId), eq(memoryLog.kind, 'upkeep')))
    .orderBy(desc(memoryLog.at))
    .limit(1);
  return rows[0]?.at ?? null;
}
