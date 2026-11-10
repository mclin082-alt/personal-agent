import { type AgentEvent, type AgentTrigger, agentEventSchema } from '@pa/domain';
import { and, asc, eq } from 'drizzle-orm';
import { agentEvents, agentRuns } from '../../db/schema.ts';
import type { Tx } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';

// Data access for agent runs and their log. UserScope first; RLS enforces the same filter.
// The log is append-only: there is no update or delete here, and pa_app has no such grant.

export type RunRow = typeof agentRuns.$inferSelect;

export async function insertRun(
  scope: UserScope,
  tx: Tx,
  input: { trigger: AgentTrigger; messageId: string | null; now: Date },
): Promise<RunRow> {
  const rows = await tx
    .insert(agentRuns)
    .values({
      userId: scope.userId,
      trigger: input.trigger,
      messageId: input.messageId,
      status: 'running',
      createdAt: input.now,
      updatedAt: input.now,
    })
    .returning();
  const row = rows[0];
  if (!row) throw new Error('run insert returned no row');
  return row;
}

export async function getRun(scope: UserScope, tx: Tx, runId: string): Promise<RunRow | null> {
  const rows = await tx
    .select()
    .from(agentRuns)
    .where(and(eq(agentRuns.userId, scope.userId), eq(agentRuns.id, runId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function updateRun(
  scope: UserScope,
  tx: Tx,
  runId: string,
  set: Partial<Pick<RunRow, 'status' | 'endReason' | 'modelCalls' | 'inputTokens' | 'outputTokens'>> & {
    updatedAt: Date;
  },
): Promise<void> {
  await tx
    .update(agentRuns)
    .set(set)
    .where(and(eq(agentRuns.userId, scope.userId), eq(agentRuns.id, runId)));
}

/** The whole log in order. A stored payload that no longer validates is a bug, not user input. */
export async function listEvents(scope: UserScope, tx: Tx, runId: string): Promise<AgentEvent[]> {
  const rows = await tx
    .select({ payload: agentEvents.payload })
    .from(agentEvents)
    .where(and(eq(agentEvents.userId, scope.userId), eq(agentEvents.runId, runId)))
    .orderBy(asc(agentEvents.seq));
  return rows.map((r) => agentEventSchema.parse(r.payload));
}

/** Another worker already wrote this step. */
export class SeqConflict extends Error {
  override readonly name = 'SeqConflict';
}

/** Appends one event at `seq`. The unique index on (run_id, seq) is the lock between workers. */
export async function appendEvent(
  scope: UserScope,
  tx: Tx,
  runId: string,
  seq: number,
  event: AgentEvent,
  now: Date,
): Promise<void> {
  const rows = await tx
    .insert(agentEvents)
    .values({ userId: scope.userId, runId, seq, kind: event.kind, payload: event, createdAt: now })
    .onConflictDoNothing({ target: [agentEvents.runId, agentEvents.seq] })
    .returning({ id: agentEvents.id });
  if (rows.length === 0) throw new SeqConflict(`seq ${seq} already written`);
}
