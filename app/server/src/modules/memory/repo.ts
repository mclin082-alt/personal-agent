import {
  ALIGNMENT_PATH,
  type ClaimChange,
  claimStatusAfter,
  dailyPath,
  dreamPath,
  type EntrySourceType,
  evidenceLabel,
  evidenceSchema,
  indexLines,
  MEMORY_PATHS,
  pagePath,
} from '@pa/domain';
import { and, asc, desc, eq, gte, ilike, inArray, lt, or, type SQL, sql } from 'drizzle-orm';
import {
  memories,
  memoryClaims,
  memoryEntries,
  memoryLog,
  memoryPages,
  memoryRuns,
  messages,
} from '../../db/schema.ts';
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
  const path = memoryEntryPath(name);
  if (path) await replaceEntries(scope, tx, path.path, path.type, set.body, set.updatedAt);
}

export async function deleteMemory(scope: UserScope, tx: Tx, name: string): Promise<boolean> {
  const rows = await tx.delete(memories).where(own(scope, name)).returning({ id: memories.id });
  const path = memoryEntryPath(name);
  if (path) await deleteEntries(scope, tx, path.path);
  return rows.length > 0;
}

// --- the entry index (ADR 0051): rebuilt in the transaction that changes a file -----------------

export type EntryRow = typeof memoryEntries.$inferSelect;

/** The indexed files among the memories rows: MEMORY.md, USER.md, AGENTS.md. */
function memoryEntryPath(name: string): { path: string; type: EntrySourceType } | null {
  if (name === 'memory' || name === 'user' || name === 'agents')
    return { path: MEMORY_PATHS[name], type: name };
  return null;
}

/** Every page kind is indexed: people and groups, daily notes, dreams, the synthesis. */
export function pageEntryPath(kind: PageKindRow, name: string): { path: string; type: EntrySourceType } {
  if (kind === 'daily') return { path: dailyPath(name), type: 'daily' };
  if (kind === 'dream') return { path: dreamPath(name), type: 'dream' };
  if (kind === 'alignment') return { path: ALIGNMENT_PATH, type: 'synthesis' };
  return { path: pagePath(kind, name), type: 'page' };
}

async function deleteEntries(scope: UserScope, tx: Tx, path: string): Promise<void> {
  await tx
    .delete(memoryEntries)
    .where(and(eq(memoryEntries.userId, scope.userId), eq(memoryEntries.path, path)));
}

/** The file's entries, replaced by its content lines now. */
export async function replaceEntries(
  scope: UserScope,
  tx: Tx,
  path: string,
  sourceType: EntrySourceType,
  body: string,
  at: Date,
): Promise<void> {
  await deleteEntries(scope, tx, path);
  const lines = indexLines(body);
  if (lines.length === 0) return;
  await tx.insert(memoryEntries).values(
    lines.map((l) => ({
      userId: scope.userId,
      path,
      line: l.line,
      section: l.section,
      body: l.body,
      sourceType,
      updatedAt: at,
    })),
  );
}

export async function entriesOf(scope: UserScope, tx: Tx, path: string): Promise<EntryRow[]> {
  return tx
    .select()
    .from(memoryEntries)
    .where(and(eq(memoryEntries.userId, scope.userId), eq(memoryEntries.path, path)))
    .orderBy(asc(memoryEntries.line));
}

export async function allEntries(scope: UserScope, tx: Tx): Promise<EntryRow[]> {
  return tx
    .select()
    .from(memoryEntries)
    .where(eq(memoryEntries.userId, scope.userId))
    .orderBy(asc(memoryEntries.path), asc(memoryEntries.line));
}

/** Entries whose line holds any keyword, MEMORY.md and USER.md first. */
export async function searchEntries(
  scope: UserScope,
  tx: Tx,
  keywords: readonly string[],
  limit = 20,
): Promise<EntryRow[]> {
  const any = or(...keywords.map((k) => ilike(memoryEntries.body, like(k))));
  return tx
    .select()
    .from(memoryEntries)
    .where(and(eq(memoryEntries.userId, scope.userId), any ?? sql`false`))
    .orderBy(asc(memoryEntries.sourceType), desc(memoryEntries.updatedAt))
    .limit(limit);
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
  const p = pageEntryPath(kind, name);
  await replaceEntries(scope, tx, p.path, p.type, body, at);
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
  await deleteEntries(scope, tx, pageEntryPath(kind, name).path);
  return rows.length > 0;
}

// --- claims (ADR 0051): extracted by upkeep; legacy rows from ADR 0048 -------------------------

export type ClaimRow = typeof memoryClaims.$inferSelect;
export type ClaimInsert = Omit<typeof memoryClaims.$inferInsert, 'id' | 'userId'>;

export async function insertClaim(scope: UserScope, tx: Tx, row: ClaimInsert): Promise<string> {
  const rows = await tx
    .insert(memoryClaims)
    .values({ ...row, userId: scope.userId })
    .returning({ id: memoryClaims.id });
  const id = rows[0]?.id;
  if (!id) throw new Error('claim not inserted');
  return id;
}

/** Reinforcing keeps the row: one more time seen, now, and the new evidence added. */
export async function reinforceClaim(
  scope: UserScope,
  tx: Tx,
  id: string,
  at: Date,
  evidence: readonly unknown[],
): Promise<boolean> {
  const rows = await tx
    .select()
    .from(memoryClaims)
    .where(and(eq(memoryClaims.userId, scope.userId), eq(memoryClaims.id, id)))
    .for('update');
  const c = rows[0];
  if (c?.status !== 'active' || c.legacy) return false;
  // Compared by label: jsonb reorders an object's keys, so the stored JSON differs from the new one.
  const key = (e: unknown) => {
    const parsed = evidenceSchema.safeParse(e);
    return parsed.success ? evidenceLabel(parsed.data) : JSON.stringify(e);
  };
  const seen = new Set(c.evidence.map(key));
  const more = evidence.filter((e) => {
    const k = key(e);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  await tx
    .update(memoryClaims)
    .set({ times: c.times + 1, lastAt: at, evidence: [...c.evidence, ...more] })
    .where(and(eq(memoryClaims.userId, scope.userId), eq(memoryClaims.id, id)));
  return true;
}

/**
 * The one way a claim's status changes (ADR 0051): the row is locked, `claimStatusAfter`
 * (packages/domain) decides, retracting blanks the text and the quote. False when not allowed.
 */
export async function changeClaimStatus(
  scope: UserScope,
  tx: Tx,
  id: string,
  change: ClaimChange,
  by: string | null = null,
): Promise<boolean> {
  const rows = await tx
    .select({ status: memoryClaims.status })
    .from(memoryClaims)
    .where(and(eq(memoryClaims.userId, scope.userId), eq(memoryClaims.id, id)))
    .for('update');
  const from = rows[0]?.status;
  if (!from) return false;
  const next = claimStatusAfter(from, change);
  if (!next) return false;
  await tx
    .update(memoryClaims)
    .set({
      status: next.status,
      ...(next.blank ? { text: '', quote: null } : {}),
      ...(change === 'supersede' ? { supersededBy: by } : {}),
    })
    .where(and(eq(memoryClaims.userId, scope.userId), eq(memoryClaims.id, id)));
  return true;
}

/** Claims of these statuses (legacy too unless `fresh`), newest first. */
export async function listClaims(
  scope: UserScope,
  tx: Tx,
  statuses: readonly ClaimRow['status'][],
  o: { readonly limit?: number; readonly fresh?: boolean } = {},
): Promise<ClaimRow[]> {
  const conds: SQL[] = [eq(memoryClaims.userId, scope.userId), inArray(memoryClaims.status, [...statuses])];
  if (o.fresh) conds.push(eq(memoryClaims.legacy, false));
  return tx
    .select()
    .from(memoryClaims)
    .where(and(...conds))
    .orderBy(desc(memoryClaims.lastAt))
    .limit(o.limit ?? 2000);
}

export async function claimsByIds(scope: UserScope, tx: Tx, ids: readonly string[]): Promise<ClaimRow[]> {
  if (ids.length === 0) return [];
  return tx
    .select()
    .from(memoryClaims)
    .where(and(eq(memoryClaims.userId, scope.userId), inArray(memoryClaims.id, [...ids])));
}

export async function claimsOfRuns(scope: UserScope, tx: Tx, runIds: readonly string[]): Promise<ClaimRow[]> {
  if (runIds.length === 0) return [];
  return tx
    .select()
    .from(memoryClaims)
    .where(and(eq(memoryClaims.userId, scope.userId), inArray(memoryClaims.runId, [...runIds])))
    .orderBy(asc(memoryClaims.firstAt));
}

// --- upkeep runs (ADR 0051) ---------------------------------------------------------------------

export type RunRow = typeof memoryRuns.$inferSelect;

export async function insertRun(
  scope: UserScope,
  tx: Tx,
  row: { startedAt: Date; trigger: RunRow['trigger'] },
): Promise<string> {
  const rows = await tx
    .insert(memoryRuns)
    .values({ userId: scope.userId, startedAt: row.startedAt, trigger: row.trigger, status: 'running' })
    .returning({ id: memoryRuns.id });
  const id = rows[0]?.id;
  if (!id) throw new Error('run not inserted');
  return id;
}

export async function finishRun(
  scope: UserScope,
  tx: Tx,
  id: string,
  set: Pick<RunRow, 'status' | 'counts' | 'dropped' | 'error' | 'finishedAt'>,
): Promise<void> {
  await tx
    .update(memoryRuns)
    .set(set)
    .where(and(eq(memoryRuns.userId, scope.userId), eq(memoryRuns.id, id)));
}

export async function runsBetween(scope: UserScope, tx: Tx, from: Date, to: Date): Promise<RunRow[]> {
  return tx
    .select()
    .from(memoryRuns)
    .where(
      and(eq(memoryRuns.userId, scope.userId), gte(memoryRuns.startedAt, from), lt(memoryRuns.startedAt, to)),
    )
    .orderBy(asc(memoryRuns.startedAt));
}

/** The days (Asia/Shanghai) with a run that extracted a claim: each shows its 核实摘录. */
export async function claimDays(scope: UserScope, tx: Tx): Promise<string[]> {
  const day = sql<string>`to_char(${memoryRuns.startedAt} at time zone 'Asia/Shanghai', 'YYYY-MM-DD')`;
  const rows = await tx
    .selectDistinct({ day })
    .from(memoryRuns)
    .innerJoin(memoryClaims, eq(memoryClaims.runId, memoryRuns.id))
    .where(and(eq(memoryRuns.userId, scope.userId), eq(memoryClaims.userId, scope.userId)))
    .orderBy(day);
  return rows.map((r) => r.day);
}

export async function runsByIds(scope: UserScope, tx: Tx, ids: readonly string[]): Promise<RunRow[]> {
  if (ids.length === 0) return [];
  return tx
    .select()
    .from(memoryRuns)
    .where(and(eq(memoryRuns.userId, scope.userId), inArray(memoryRuns.id, [...ids])));
}

/** Trail rows of one file (newest first): what memory_explain shows for a line. */
export async function logOfFile(
  scope: UserScope,
  tx: Tx,
  file: string,
  limit = 200,
): Promise<MemoryLogRow[]> {
  return tx
    .select()
    .from(memoryLog)
    .where(and(eq(memoryLog.userId, scope.userId), eq(memoryLog.file, file)))
    .orderBy(desc(memoryLog.at))
    .limit(limit);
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
  // A retracted claim has no text left, and is never shown (forget).
  const conds: SQL[] = [eq(memoryClaims.userId, scope.userId), sql`${memoryClaims.status} <> 'retracted'`];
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

/**
 * One of the person's own messages, for a claim's evidence (ADR 0051): null when it is not theirs
 * (the user filter and RLS both apply).
 */
export async function messageOf(
  scope: UserScope,
  tx: Tx,
  id: string,
): Promise<{ id: string; direction: 'in' | 'out'; text: string; createdAt: Date } | null> {
  const rows = await tx
    .select({
      id: messages.id,
      direction: messages.direction,
      text: messages.text,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .where(and(eq(messages.userId, scope.userId), eq(messages.id, id)))
    .limit(1);
  return rows[0] ?? null;
}

/** Trail rows whose line or old line holds any keyword, oldest first (the history of lines, ADR 0051). */
export async function searchLog(
  scope: UserScope,
  tx: Tx,
  keywords: readonly string[],
  limit = 200,
): Promise<MemoryLogRow[]> {
  const any = or(...keywords.flatMap((k) => [ilike(memoryLog.line, like(k)), ilike(memoryLog.old, like(k))]));
  return tx
    .select()
    .from(memoryLog)
    .where(and(eq(memoryLog.userId, scope.userId), any ?? sql`false`))
    .orderBy(asc(memoryLog.at))
    .limit(limit);
}

/** Trail rows that replaced or removed one of these lines (as written), oldest first. */
export async function logEnding(scope: UserScope, tx: Tx, olds: readonly string[]): Promise<MemoryLogRow[]> {
  if (olds.length === 0) return [];
  return tx
    .select()
    .from(memoryLog)
    .where(and(eq(memoryLog.userId, scope.userId), inArray(memoryLog.old, [...olds])))
    .orderBy(asc(memoryLog.at));
}
