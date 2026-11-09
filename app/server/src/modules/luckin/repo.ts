import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { luckinOrders } from '../../db/schema.ts';
import type { Tx } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';

// Data access for Luckin orders. UserScope first; RLS enforces the same filter.

export type LuckinOrderRow = typeof luckinOrders.$inferSelect;
type NewRow = Omit<typeof luckinOrders.$inferInsert, 'userId' | 'id'>;

export async function insertOrder(scope: UserScope, tx: Tx, row: NewRow): Promise<LuckinOrderRow | null> {
  const rows = await tx
    .insert(luckinOrders)
    .values({ ...row, userId: scope.userId })
    .onConflictDoNothing({ target: luckinOrders.messageId })
    .returning();
  return rows[0] ?? null;
}

export async function getOrder(scope: UserScope, tx: Tx, id: string): Promise<LuckinOrderRow | null> {
  const rows = await tx
    .select()
    .from(luckinOrders)
    .where(and(eq(luckinOrders.userId, scope.userId), eq(luckinOrders.id, id)))
    .limit(1);
  return rows[0] ?? null;
}

export async function recentOrders(scope: UserScope, tx: Tx, limit: number): Promise<LuckinOrderRow[]> {
  return tx
    .select()
    .from(luckinOrders)
    .where(eq(luckinOrders.userId, scope.userId))
    .orderBy(desc(luckinOrders.createdAt))
    .limit(limit);
}

/**
 * previewed → creating, only for a fresh preview. One statement, so of two concurrent confirms
 * exactly one gets the row back; the other sees no row and must not call createOrder.
 */
export async function claimForCreate(
  scope: UserScope,
  tx: Tx,
  id: string,
  freshAfter: Date,
  at: Date,
): Promise<LuckinOrderRow | null> {
  const rows = await tx
    .update(luckinOrders)
    .set({ status: 'creating', confirmedAt: at, updatedAt: at })
    .where(
      and(
        eq(luckinOrders.userId, scope.userId),
        eq(luckinOrders.id, id),
        eq(luckinOrders.status, 'previewed'),
        gt(luckinOrders.previewedAt, freshAfter),
      ),
    )
    .returning();
  return rows[0] ?? null;
}

export async function updateOrder(
  scope: UserScope,
  tx: Tx,
  id: string,
  set: Partial<Omit<typeof luckinOrders.$inferInsert, 'userId' | 'id'>>,
  onlyIfStatus?: LuckinOrderRow['status'],
): Promise<LuckinOrderRow | null> {
  const rows = await tx
    .update(luckinOrders)
    .set(set)
    .where(
      and(
        eq(luckinOrders.userId, scope.userId),
        eq(luckinOrders.id, id),
        ...(onlyIfStatus ? [eq(luckinOrders.status, onlyIfStatus)] : []),
      ),
    )
    .returning();
  return rows[0] ?? null;
}

/** Marks the order as added to memory; only the first caller gets the row back. */
export async function claimRemember(
  scope: UserScope,
  tx: Tx,
  id: string,
  at: Date,
): Promise<LuckinOrderRow | null> {
  const rows = await tx
    .update(luckinOrders)
    .set({ rememberedAt: at })
    .where(
      and(eq(luckinOrders.userId, scope.userId), eq(luckinOrders.id, id), isNull(luckinOrders.rememberedAt)),
    )
    .returning();
  return rows[0] ?? null;
}
