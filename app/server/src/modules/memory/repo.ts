import { and, asc, desc, eq, gte, ilike, inArray, isNull, lt, or, type SQL, sql } from 'drizzle-orm';
import { memories, memoryClaims, memoryLog, memoryPages } from '../../db/schema.ts';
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

// --- pages (ADR 0048): people, groups, dreams, the synthesis -------------------------------------

export type PageRow = typeof memoryPages.$inferSelect;
export type PageKindRow = PageRow['kind'];

const ownPage = (scope: UserScope, kind: PageKindRow, name: string) =>
  and(eq(memoryPages.userId, scope.userId), eq(memoryPages.kind, kind), eq(memoryPages.name, name));

export async function listPages(scope: UserScope, tx: Tx, kinds: readonly PageKindRow[]): Promise<PageRow[]> {
  return tx
    .select()
    .from(memoryPages)
    .where(and(eq(memoryPages.userId, scope.userId), inArray(memoryPages.kind, [...kinds])))
    .orderBy(desc(memoryPages.updatedAt));
}

export async function getPage(
  scope: UserScope,
  tx: Tx,
  kind: PageKindRow,
  name: string,
): Promise<PageRow | null> {
  const rows = await tx
    .select()
    .from(memoryPages)
    .where(ownPage(scope, kind, name))
    .limit(1);
  return rows[0] ?? null;
}

export async function countPages(scope: UserScope, tx: Tx, kind: PageKindRow): Promise<number> {
  const rows = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(memoryPages)
    .where(and(eq(memoryPages.userId, scope.userId), eq(memoryPages.kind, kind)));
  return rows[0]?.n ?? 0;
}

/** Locks the page for this transaction; null when there is none (nothing is created). */
export async function lockPage(
  scope: UserScope,
  tx: Tx,
  kind: PageKindRow,
  name: string,
): Promise<PageRow | null> {
  const rows = await tx
    .select()
    .from(memoryPages)
    .where(ownPage(scope, kind, name))
    .for('update');
  return rows[0] ?? null;
}

export async function upsertPage(
  scope: UserScope,
  tx: Tx,
  kind: PageKindRow,
  name: string,
  body: string,
  at: Date,
): Promise<void> {
  await tx
    .insert(memoryPages)
    .values({ userId: scope.userId, kind, name, body, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: [memoryPages.userId, memoryPages.kind, memoryPages.name],
      set: { body, updatedAt: at },
    });
}

export async function deletePage(
  scope: UserScope,
  tx: Tx,
  kind: PageKindRow,
  name: string,
): Promise<boolean> {
  const rows = await tx
    .delete(memoryPages)
    .where(ownPage(scope, kind, name))
    .returning({ id: memoryPages.id });
  return rows.length > 0;
}

// --- claims (ADR 0048): the index layer --------------------------------------------------------

export type ClaimRow = typeof memoryClaims.$inferSelect;
export type ClaimInsert = Omit<typeof memoryClaims.$inferInsert, 'id' | 'userId'>;

const pageIs = (page: string | null) =>
  page === null ? isNull(memoryClaims.page) : eq(memoryClaims.page, page);

/** The active claim of this exact line, if any. */
export async function activeClaim(
  scope: UserScope,
  tx: Tx,
  file: string,
  page: string | null,
  text: string,
): Promise<ClaimRow | null> {
  const rows = await tx
    .select()
    .from(memoryClaims)
    .where(
      and(
        eq(memoryClaims.userId, scope.userId),
        eq(memoryClaims.file, file),
        pageIs(page),
        eq(memoryClaims.text, text),
        eq(memoryClaims.status, 'active'),
      ),
    )
    .orderBy(desc(memoryClaims.lastAt))
    .limit(1);
  return rows[0] ?? null;
}

export async function insertClaim(scope: UserScope, tx: Tx, row: ClaimInsert): Promise<string> {
  const rows = await tx
    .insert(memoryClaims)
    .values({ ...row, userId: scope.userId })
    .returning({ id: memoryClaims.id });
  const id = rows[0]?.id;
  if (!id) throw new Error('claim not inserted');
  return id;
}

export async function updateClaim(
  scope: UserScope,
  tx: Tx,
  id: string,
  set: Partial<Pick<ClaimRow, 'status' | 'supersededBy' | 'times' | 'lastAt' | 'quote'>>,
): Promise<void> {
  await tx
    .update(memoryClaims)
    .set(set)
    .where(and(eq(memoryClaims.userId, scope.userId), eq(memoryClaims.id, id)));
}

/** Claims of these statuses, newest first. */
export async function listClaims(
  scope: UserScope,
  tx: Tx,
  statuses: readonly ClaimRow['status'][],
  limit = 2000,
): Promise<ClaimRow[]> {
  return tx
    .select()
    .from(memoryClaims)
    .where(and(eq(memoryClaims.userId, scope.userId), inArray(memoryClaims.status, [...statuses])))
    .orderBy(desc(memoryClaims.lastAt))
    .limit(limit);
}

export async function claimsByIds(scope: UserScope, tx: Tx, ids: readonly string[]): Promise<ClaimRow[]> {
  if (ids.length === 0) return [];
  return tx
    .select()
    .from(memoryClaims)
    .where(and(eq(memoryClaims.userId, scope.userId), inArray(memoryClaims.id, [...ids])));
}

/** Claims superseded by these ids: what each of them replaced. */
export async function claimsSupersededBy(
  scope: UserScope,
  tx: Tx,
  ids: readonly string[],
): Promise<ClaimRow[]> {
  if (ids.length === 0) return [];
  return tx
    .select()
    .from(memoryClaims)
    .where(and(eq(memoryClaims.userId, scope.userId), inArray(memoryClaims.supersededBy, [...ids])));
}

const like = (k: string) => `%${k}%`;

/** Claims (any status) whose text or the person's words hold any keyword; newest first. */
export async function searchClaims(
  scope: UserScope,
  tx: Tx,
  keywords: readonly string[],
  range: { readonly from: Date | null; readonly to: Date | null },
  limit = 60,
): Promise<ClaimRow[]> {
  const any = or(
    ...keywords.flatMap((k) => [ilike(memoryClaims.text, like(k)), ilike(memoryClaims.quote, like(k))]),
  );
  const conds: SQL[] = [eq(memoryClaims.userId, scope.userId)];
  if (any) conds.push(any);
  if (range.from) conds.push(gte(memoryClaims.lastAt, range.from));
  if (range.to) conds.push(lt(memoryClaims.firstAt, range.to));
  return tx
    .select()
    .from(memoryClaims)
    .where(and(...conds))
    .orderBy(desc(memoryClaims.lastAt))
    .limit(limit);
}

/** Pages (people, groups, dreams, daily notes) whose name or text holds any keyword. */
export async function searchPages(
  scope: UserScope,
  tx: Tx,
  keywords: readonly string[],
  limit = 30,
): Promise<PageRow[]> {
  const any = or(
    ...keywords.flatMap((k) => [ilike(memoryPages.name, like(k)), ilike(memoryPages.body, like(k))]),
  );
  const conds: SQL[] = [
    eq(memoryPages.userId, scope.userId),
    inArray(memoryPages.kind, ['person', 'group', 'dream', 'daily']),
  ];
  if (any) conds.push(any);
  return tx
    .select()
    .from(memoryPages)
    .where(and(...conds))
    .orderBy(desc(memoryPages.updatedAt))
    .limit(limit);
}
