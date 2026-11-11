import { and, desc, eq, inArray } from 'drizzle-orm';
import { artifacts } from '../../db/schema.ts';
import type { Tx } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';

// Data access for artifacts. UserScope first; RLS enforces the same filter.

export type ArtifactRow = typeof artifacts.$inferSelect;

const own = (scope: UserScope, id: string) => and(eq(artifacts.userId, scope.userId), eq(artifacts.id, id));

export async function insertArtifact(
  scope: UserScope,
  tx: Tx,
  v: Omit<typeof artifacts.$inferInsert, 'id' | 'userId'>,
): Promise<ArtifactRow> {
  const rows = await tx
    .insert(artifacts)
    .values({ ...v, userId: scope.userId })
    .returning();
  const row = rows[0];
  if (!row) throw new Error('artifact insert returned no row');
  return row;
}

export async function getArtifact(scope: UserScope, tx: Tx, id: string): Promise<ArtifactRow | null> {
  const rows = await tx.select().from(artifacts).where(own(scope, id)).limit(1);
  return rows[0] ?? null;
}

export async function listArtifacts(scope: UserScope, tx: Tx, limit: number): Promise<ArtifactRow[]> {
  return tx
    .select()
    .from(artifacts)
    .where(eq(artifacts.userId, scope.userId))
    .orderBy(desc(artifacts.createdAt))
    .limit(limit);
}

export async function artifactsByIds(
  scope: UserScope,
  tx: Tx,
  ids: readonly string[],
): Promise<ArtifactRow[]> {
  if (ids.length === 0) return [];
  return tx
    .select()
    .from(artifacts)
    .where(and(eq(artifacts.userId, scope.userId), inArray(artifacts.id, [...ids])));
}

export async function deleteArtifact(scope: UserScope, tx: Tx, id: string): Promise<boolean> {
  const rows = await tx.delete(artifacts).where(own(scope, id)).returning({ id: artifacts.id });
  return rows.length > 0;
}
