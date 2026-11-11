import { and, desc, eq } from 'drizzle-orm';
import { channelConnections } from '../../db/schema.ts';
import type { Tx } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';

// One student's channel connections. UserScope first; RLS enforces the same filter.

export type ConnectionRow = typeof channelConnections.$inferSelect;

const mine = (scope: UserScope) =>
  and(eq(channelConnections.userId, scope.userId), eq(channelConnections.channel, 'wechat'));

export async function latest(scope: UserScope, tx: Tx): Promise<ConnectionRow | null> {
  const rows = await tx
    .select()
    .from(channelConnections)
    .where(mine(scope))
    .orderBy(desc(channelConnections.connectedAt))
    .limit(1);
  return rows[0] ?? null;
}

export async function active(scope: UserScope, tx: Tx): Promise<ConnectionRow | null> {
  const rows = await tx
    .select()
    .from(channelConnections)
    .where(and(mine(scope), eq(channelConnections.status, 'active')))
    .limit(1);
  return rows[0] ?? null;
}

/** Ends the live connection, if any, and removes everything that could still use it. */
export async function end(
  scope: UserScope,
  tx: Tx,
  status: 'expired' | 'disconnected',
  at: Date,
): Promise<boolean> {
  const rows = await tx
    .update(channelConnections)
    .set({
      status,
      credentialCiphertext: null,
      replyContextCiphertext: null,
      syncCursor: null,
      disconnectedAt: at,
    })
    .where(and(mine(scope), eq(channelConnections.status, 'active')))
    .returning({ id: channelConnections.id });
  return rows.length > 0;
}

export async function insertActive(
  scope: UserScope,
  tx: Tx,
  v: { credentialCiphertext: string; externalAccountRef: string; externalUserRef: string; connectedAt: Date },
): Promise<void> {
  await tx
    .insert(channelConnections)
    .values({ ...v, userId: scope.userId, channel: 'wechat', status: 'active' });
}

/** Progress of the receive loop; only while the connection is still the live one. */
export async function saveProgress(
  scope: UserScope,
  tx: Tx,
  id: string,
  v: { syncCursor: string; replyContextCiphertext?: string; lastInboundAt?: Date },
): Promise<void> {
  await tx
    .update(channelConnections)
    .set(v)
    .where(and(mine(scope), eq(channelConnections.id, id), eq(channelConnections.status, 'active')));
}
