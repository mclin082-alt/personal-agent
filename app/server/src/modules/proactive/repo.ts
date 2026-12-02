import {
  DEFAULT_PROACTIVE_SETTINGS,
  LOOK_SLOTS,
  type LookSlot,
  type ProactiveSettings,
  type ProactiveTrigger,
} from '@pa/domain';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { proactiveRuns, proactiveSettings } from '../../db/schema.ts';
import type { Tx } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';

// Data access for the proactive loop (ADR 0041). UserScope first; RLS enforces the same filter.

export type RunRow = typeof proactiveRuns.$inferSelect;

const isSlot = (s: string): s is LookSlot => (LOOK_SLOTS as readonly string[]).includes(s);

export async function getSettings(scope: UserScope, tx: Tx): Promise<ProactiveSettings> {
  const rows = await tx
    .select()
    .from(proactiveSettings)
    .where(eq(proactiveSettings.userId, scope.userId))
    .limit(1);
  const r = rows[0];
  if (!r) return DEFAULT_PROACTIVE_SETTINGS;
  return {
    off: r.off,
    pausedUntil: r.pausedUntil ? r.pausedUntil.toISOString() : null,
    looks: r.looks.filter(isSlot),
    afterConversations: r.afterConversations,
    preferences: r.preferences,
  };
}

export async function putSettings(scope: UserScope, tx: Tx, s: ProactiveSettings, at: Date): Promise<void> {
  const values = {
    off: s.off,
    pausedUntil: s.pausedUntil ? new Date(s.pausedUntil) : null,
    looks: [...new Set(s.looks)],
    afterConversations: s.afterConversations,
    preferences: s.preferences.trim(),
    updatedAt: at,
  };
  await tx
    .insert(proactiveSettings)
    .values({ userId: scope.userId, ...values })
    .onConflictDoUpdate({ target: proactiveSettings.userId, set: values });
}

/** Claims a slot: one run per student and key, so two workers never run the same look. */
export async function claimRun(
  scope: UserScope,
  tx: Tx,
  v: { trigger: ProactiveTrigger; slotKey: string; at: Date },
): Promise<RunRow | null> {
  const rows = await tx
    .insert(proactiveRuns)
    .values({
      userId: scope.userId,
      trigger: v.trigger,
      slotKey: v.slotKey,
      decision: 'running',
      createdAt: v.at,
    })
    .onConflictDoNothing({ target: [proactiveRuns.userId, proactiveRuns.slotKey] })
    .returning();
  return rows[0] ?? null;
}

export async function getRun(scope: UserScope, tx: Tx, id: string): Promise<RunRow | null> {
  const rows = await tx
    .select()
    .from(proactiveRuns)
    .where(and(eq(proactiveRuns.userId, scope.userId), eq(proactiveRuns.id, id)))
    .limit(1);
  return rows[0] ?? null;
}

export async function finishRun(
  scope: UserScope,
  tx: Tx,
  id: string,
  set: Partial<
    Pick<
      RunRow,
      | 'decision'
      | 'reasonCode'
      | 'reason'
      | 'title'
      | 'body'
      | 'whyNow'
      | 'messageId'
      | 'pushStatus'
      | 'finishedAt'
    >
  >,
): Promise<void> {
  await tx
    .update(proactiveRuns)
    .set(set)
    .where(and(eq(proactiveRuns.userId, scope.userId), eq(proactiveRuns.id, id)));
}

/** Runs claimed since `since`, newest first (slot keys, triggers, decisions; for what is due today). */
export async function runsSince(scope: UserScope, tx: Tx, since: Date): Promise<RunRow[]> {
  return tx
    .select()
    .from(proactiveRuns)
    .where(and(eq(proactiveRuns.userId, scope.userId), gte(proactiveRuns.createdAt, since)))
    .orderBy(desc(proactiveRuns.createdAt));
}

export async function latestRuns(scope: UserScope, tx: Tx, limit: number): Promise<RunRow[]> {
  return tx
    .select()
    .from(proactiveRuns)
    .where(eq(proactiveRuns.userId, scope.userId))
    .orderBy(desc(proactiveRuns.createdAt))
    .limit(limit);
}

export async function markOpened(scope: UserScope, tx: Tx, id: string, at: Date): Promise<boolean> {
  const rows = await tx
    .update(proactiveRuns)
    .set({ openedAt: sql`coalesce(${proactiveRuns.openedAt}, ${at.toISOString()}::timestamptz)` })
    .where(
      and(
        eq(proactiveRuns.userId, scope.userId),
        eq(proactiveRuns.id, id),
        eq(proactiveRuns.decision, 'send'),
      ),
    )
    .returning({ id: proactiveRuns.id });
  return rows.length > 0;
}

export async function setFeedback(
  scope: UserScope,
  tx: Tx,
  id: string,
  feedback: 'useful' | 'not_useful',
  at: Date,
): Promise<boolean> {
  const rows = await tx
    .update(proactiveRuns)
    .set({ feedback, feedbackAt: at })
    .where(
      and(
        eq(proactiveRuns.userId, scope.userId),
        eq(proactiveRuns.id, id),
        eq(proactiveRuns.decision, 'send'),
      ),
    )
    .returning({ id: proactiveRuns.id });
  return rows.length > 0;
}
