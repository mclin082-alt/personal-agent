import { and, asc, eq } from 'drizzle-orm';
import { memories } from '../../db/schema.ts';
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
