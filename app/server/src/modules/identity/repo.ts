import { and, count, eq } from 'drizzle-orm';
import { messages, sessions, users } from '../../db/schema.ts';
import { type AppDb, withUserScope } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';

// pa_app data access: every function takes UserScope first and runs under RLS (ADR 0015).
// The where clauses are the application-level line of defense; RLS is the second.

export interface Profile {
  readonly id: string;
  readonly displayName: string | null;
  /** Null for a guest (ADR 0038). */
  readonly loginIdentifier: string | null;
  readonly identifierKind: 'phone' | 'email' | null;
  readonly identifierVerifiedAt: Date | null;
}

export async function getProfile(scope: UserScope, db: AppDb): Promise<Profile | null> {
  return withUserScope(db, scope, async (tx) => {
    const rows = await tx
      .select({
        id: users.id,
        displayName: users.displayName,
        loginIdentifier: users.loginIdentifier,
        identifierKind: users.identifierKind,
        identifierVerifiedAt: users.identifierVerifiedAt,
      })
      .from(users)
      .where(eq(users.id, scope.userId))
      .limit(1);
    return rows[0] ?? null;
  });
}

/** Logout: deletes one of the scoped user's own sessions; another user's session hash matches nothing. */
export async function deleteSession(scope: UserScope, db: AppDb, idHash: string): Promise<void> {
  await withUserScope(db, scope, async (tx) => {
    await tx.delete(sessions).where(and(eq(sessions.idHash, idHash), eq(sessions.userId, scope.userId)));
  });
}

/** Messages the student sent (any channel); a guest's trial counts these (ADR 0038). */
export async function countSentMessages(scope: UserScope, db: AppDb): Promise<number> {
  return withUserScope(db, scope, async (tx) => {
    const rows = await tx
      .select({ n: count() })
      .from(messages)
      .where(and(eq(messages.userId, scope.userId), eq(messages.direction, 'in')));
    return rows[0]?.n ?? 0;
  });
}
