import { type LimitWindows, shanghaiWindows } from '@pa/domain';
import { and, countDistinct, eq, gte, isNotNull, sql } from 'drizzle-orm';
import { llmUsage, users } from '../db/schema.ts';
import { type AppDb, type Tx, withUserScope } from './db.ts';
import type { UserScope } from './scope.ts';

/**
 * Per-student usage metering and caps (ADR 0014, F13), under RLS.
 * A message counts once, when its first model call is reserved; retries and later calls
 * for the same message do not count again.
 */
export interface UsageLimits {
  readonly daily: number;
  readonly weekly: number;
}

export type Reservation =
  | { readonly ok: true; readonly usageId: string }
  | { readonly ok: false; readonly limit: 'daily' | 'weekly'; readonly resetsAt: Date };

/** Last reset card (ADR 0030), or null. Read under RLS: a student sees only their own row. */
async function resetFloor(tx: Tx, scope: UserScope): Promise<Date | null> {
  const rows = await tx
    .select({ at: users.usageResetAt })
    .from(users)
    .where(eq(users.id, scope.userId))
    .limit(1);
  return rows[0]?.at ?? null;
}

/** Counts messages since the window start, or since the last reset card if that is later. */
async function countSince(tx: Tx, scope: UserScope, windowStart: Date, floor: Date | null): Promise<number> {
  const since = floor && floor > windowStart ? floor : windowStart;
  const rows = await tx
    .select({ n: countDistinct(llmUsage.messageId) })
    .from(llmUsage)
    .where(and(eq(llmUsage.userId, scope.userId), gte(llmUsage.at, since), isNotNull(llmUsage.messageId)));
  return rows[0]?.n ?? 0;
}

export interface ReserveInput {
  readonly messageId: string;
  readonly model: string;
  readonly limits: UsageLimits;
  readonly now: Date;
}

export async function reserveModelCall(
  scope: UserScope,
  db: AppDb,
  input: ReserveInput,
): Promise<Reservation> {
  return withUserScope(db, scope, async (tx) => {
    // Serialize reservations per student so two parallel messages cannot both take the last slot.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${scope.userId}, 0))`);
    const already = await tx
      .select({ id: llmUsage.id })
      .from(llmUsage)
      .where(and(eq(llmUsage.userId, scope.userId), eq(llmUsage.messageId, input.messageId)))
      .limit(1);
    if (already.length === 0) {
      const w = shanghaiWindows(input.now);
      const floor = await resetFloor(tx, scope);
      if ((await countSince(tx, scope, w.weekStart, floor)) >= input.limits.weekly) {
        return { ok: false, limit: 'weekly', resetsAt: w.nextWeek };
      }
      if ((await countSince(tx, scope, w.dayStart, floor)) >= input.limits.daily) {
        return { ok: false, limit: 'daily', resetsAt: w.nextDay };
      }
    }
    const inserted = await tx
      .insert(llmUsage)
      .values({
        userId: scope.userId,
        messageId: input.messageId,
        model: input.model,
        status: 'started',
        at: input.now,
      })
      .returning({ id: llmUsage.id });
    const usageId = inserted[0]?.id;
    if (!usageId) throw new Error('usage insert returned no id');
    return { ok: true, usageId };
  });
}

export interface CallOutcome {
  readonly status: 'ok' | 'error';
  readonly images: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costFen: number;
}

export async function finishModelCall(
  scope: UserScope,
  db: AppDb,
  usageId: string,
  o: CallOutcome,
): Promise<void> {
  await withUserScope(db, scope, async (tx) => {
    await tx
      .update(llmUsage)
      .set({
        status: o.status,
        images: o.images,
        inputTokens: o.inputTokens,
        outputTokens: o.outputTokens,
        estimatedCostFen: o.costFen.toFixed(4),
      })
      .where(and(eq(llmUsage.id, usageId), eq(llmUsage.userId, scope.userId)));
  });
}

export interface UsageSummary {
  readonly day: { readonly used: number; readonly limit: number; readonly resetsAt: Date };
  readonly week: { readonly used: number; readonly limit: number; readonly resetsAt: Date };
}

export async function usageSummary(
  scope: UserScope,
  db: AppDb,
  limits: UsageLimits,
  now: Date,
): Promise<UsageSummary> {
  const w: LimitWindows = shanghaiWindows(now);
  return withUserScope(db, scope, async (tx) => {
    const floor = await resetFloor(tx, scope);
    return {
      day: { used: await countSince(tx, scope, w.dayStart, floor), limit: limits.daily, resetsAt: w.nextDay },
      week: {
        used: await countSince(tx, scope, w.weekStart, floor),
        limit: limits.weekly,
        resetsAt: w.nextWeek,
      },
    };
  });
}

/**
 * Paid tool calls (web search, N15) are recorded in the same table, with `model` set to the
 * provider, so the monthly budget breaker sees their cost. They belong to a message that has
 * already been counted, so they never count as an extra message.
 */
export async function toolCallsSince(
  scope: UserScope,
  db: AppDb,
  provider: string,
  since: Date,
): Promise<number> {
  return withUserScope(db, scope, async (tx) => {
    const rows = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(llmUsage)
      .where(and(eq(llmUsage.userId, scope.userId), eq(llmUsage.model, provider), gte(llmUsage.at, since)));
    return rows[0]?.n ?? 0;
  });
}

export async function recordToolCall(
  scope: UserScope,
  db: AppDb,
  input: {
    readonly messageId: string;
    readonly provider: string;
    readonly ok: boolean;
    readonly costFen: number;
    readonly now: Date;
  },
): Promise<void> {
  await withUserScope(db, scope, async (tx) => {
    await tx.insert(llmUsage).values({
      userId: scope.userId,
      messageId: input.messageId,
      model: input.provider,
      status: input.ok ? 'ok' : 'error',
      estimatedCostFen: (input.ok ? input.costFen : 0).toFixed(4),
      at: input.now,
    });
  });
}

/**
 * A model call that belongs to no message: background work such as the proactive loop (ADR 0041).
 * It counts toward the monthly budget (cost), never toward the student's message limits.
 */
export async function recordBackgroundCall(
  scope: UserScope,
  db: AppDb,
  input: {
    readonly model: string;
    readonly ok: boolean;
    readonly inputTokens: number;
    readonly outputTokens: number;
    readonly costFen: number;
    readonly now: Date;
  },
): Promise<void> {
  await withUserScope(db, scope, async (tx) => {
    await tx.insert(llmUsage).values({
      userId: scope.userId,
      messageId: null,
      model: input.model,
      status: input.ok ? 'ok' : 'error',
      inputTokens: input.inputTokens,
      outputTokens: input.outputTokens,
      estimatedCostFen: input.costFen.toFixed(4),
      at: input.now,
    });
  });
}
