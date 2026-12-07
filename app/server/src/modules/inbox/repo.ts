import { and, asc, desc, eq, gt, gte, ilike, inArray, isNull, lt, ne, or, type SQL } from 'drizzle-orm';
import { attachments, messages } from '../../db/schema.ts';
import type { Tx } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';

// Messages of one student's conversation. UserScope first; RLS enforces the same filter.

export type MessageRow = typeof messages.$inferSelect;
type Status = NonNullable<MessageRow['status']>;

export async function findRecentInboundByHash(
  scope: UserScope,
  tx: Tx,
  contentHash: string,
  since: Date,
): Promise<MessageRow | null> {
  const rows = await tx
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.userId, scope.userId),
        eq(messages.direction, 'in'),
        eq(messages.contentHash, contentHash),
        gte(messages.createdAt, since),
      ),
    )
    .orderBy(desc(messages.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

export async function findByExternalId(
  scope: UserScope,
  tx: Tx,
  channel: MessageRow['channel'],
  externalMessageId: string,
): Promise<MessageRow | null> {
  const rows = await tx
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.userId, scope.userId),
        eq(messages.channel, channel),
        eq(messages.externalMessageId, externalMessageId),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

/** The student's most recent message; a reply goes out through its channel. */
export async function latestInbound(scope: UserScope, tx: Tx): Promise<MessageRow | null> {
  const rows = await tx
    .select()
    .from(messages)
    .where(and(eq(messages.userId, scope.userId), eq(messages.direction, 'in')))
    .orderBy(desc(messages.seq))
    .limit(1);
  return rows[0] ?? null;
}

export async function insertMessage(
  scope: UserScope,
  tx: Tx,
  v: Omit<typeof messages.$inferInsert, 'id' | 'userId'>,
): Promise<MessageRow> {
  const rows = await tx
    .insert(messages)
    .values({ ...v, userId: scope.userId })
    .returning();
  const row = rows[0];
  if (!row) throw new Error('message insert returned no row');
  return row;
}

export async function getMessage(scope: UserScope, tx: Tx, id: string): Promise<MessageRow | null> {
  const rows = await tx
    .select()
    .from(messages)
    .where(and(eq(messages.userId, scope.userId), eq(messages.id, id)))
    .limit(1);
  return rows[0] ?? null;
}

/** Atomic status change; returns false when the message was not in one of `from`. */
export async function moveStatus(
  scope: UserScope,
  tx: Tx,
  id: string,
  from: Status[],
  to: Status,
): Promise<boolean> {
  const rows = await tx
    .update(messages)
    .set({ status: to })
    .where(and(eq(messages.userId, scope.userId), eq(messages.id, id), inArray(messages.status, from)))
    .returning({ id: messages.id });
  return rows.length > 0;
}

export async function latestMessages(scope: UserScope, tx: Tx, limit: number): Promise<MessageRow[]> {
  const rows = await tx
    .select()
    .from(messages)
    .where(eq(messages.userId, scope.userId))
    .orderBy(desc(messages.seq))
    .limit(limit);
  return rows.reverse();
}

/**
 * ADR 0048: messages holding any keyword (case ignored), newest first, not those a proactive look
 * sent. Keywords carry no LIKE wildcards (the domain schema strips them).
 */
export async function searchMessages(
  scope: UserScope,
  tx: Tx,
  keywords: readonly string[],
  range: { readonly from: Date | null; readonly to: Date | null },
  limit: number,
  excludeId: string | null,
): Promise<MessageRow[]> {
  const conds: SQL[] = [eq(messages.userId, scope.userId), isNull(messages.proactiveRunId)];
  if (excludeId) conds.push(ne(messages.id, excludeId));
  const any = or(...keywords.map((k) => ilike(messages.text, `%${k}%`)));
  if (any) conds.push(any);
  if (range.from) conds.push(gte(messages.createdAt, range.from));
  if (range.to) conds.push(lt(messages.createdAt, range.to));
  return tx
    .select()
    .from(messages)
    .where(and(...conds))
    .orderBy(desc(messages.seq))
    .limit(limit);
}

/** The message just before or after `seq` in the conversation (with text), or null. */
export async function neighbour(
  scope: UserScope,
  tx: Tx,
  seq: number,
  side: 'before' | 'after',
): Promise<MessageRow | null> {
  const rows = await tx
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.userId, scope.userId),
        side === 'before' ? lt(messages.seq, seq) : gt(messages.seq, seq),
      ),
    )
    .orderBy(side === 'before' ? desc(messages.seq) : asc(messages.seq))
    .limit(1);
  return rows[0] ?? null;
}

export type AttachmentRow = typeof attachments.$inferSelect;

export async function insertAttachments(
  scope: UserScope,
  tx: Tx,
  rows: readonly Omit<typeof attachments.$inferInsert, 'id' | 'userId'>[],
): Promise<void> {
  if (rows.length === 0) return;
  await tx.insert(attachments).values(rows.map((r) => ({ ...r, userId: scope.userId })));
}

export async function attachmentsOf(
  scope: UserScope,
  tx: Tx,
  messageIds: readonly string[],
): Promise<AttachmentRow[]> {
  if (messageIds.length === 0) return [];
  return tx
    .select()
    .from(attachments)
    .where(and(eq(attachments.userId, scope.userId), inArray(attachments.messageId, [...messageIds])))
    .orderBy(attachments.messageId, attachments.position);
}

/** The student's files, newest first (Library → 媒体, ADR 0044). */
export async function listAttachments(scope: UserScope, tx: Tx, limit: number): Promise<AttachmentRow[]> {
  return tx
    .select()
    .from(attachments)
    .where(eq(attachments.userId, scope.userId))
    .orderBy(desc(attachments.createdAt), attachments.position)
    .limit(limit);
}

export async function getAttachment(scope: UserScope, tx: Tx, id: string): Promise<AttachmentRow | null> {
  const rows = await tx
    .select()
    .from(attachments)
    .where(and(eq(attachments.userId, scope.userId), eq(attachments.id, id)))
    .limit(1);
  return rows[0] ?? null;
}
