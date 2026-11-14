import { and, count, desc, eq, gt, gte, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import { attachments, invites, passwordResets, sessions, users } from '../../db/schema.ts';
import type { SystemDb } from '../../platform/db-system.ts';

/**
 * pa_system data access for the identity module (ADR 0015 allowlist).
 * Every function here runs before a session exists (registration, login, session lookup,
 * password reset) or for the admin CLI. Once a user is known, use repo.ts under UserScope.
 * The returned interface hides the SystemDb so callers never hold the bypass handle.
 */
export interface LoginUser {
  readonly id: string;
  readonly passwordHash: string;
}

export interface NewUser {
  readonly loginIdentifier: string;
  readonly identifierKind: 'phone' | 'email';
  readonly passwordHash: string;
  readonly displayName: string | null;
  /** Version of the data notice the student accepted (ADR 0029). */
  readonly dataNoticeVersion: string;
}

/** A shared sign-up code as the admin CLI lists it. The code itself is never stored, only its hash. */
export interface SignupCodeInfo {
  readonly label: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly maxUses: number;
  readonly useCount: number;
  readonly disabledAt: Date | null;
}

export interface NewSession {
  readonly idHash: string;
  readonly expiresAt: Date;
}

export type RegisterResult =
  | { readonly kind: 'ok'; readonly userId: string }
  | { readonly kind: 'invite_invalid' }
  /** A shared code with every use taken (ADR 0029), or the open-registration cap reached (ADR 0038). */
  | { readonly kind: 'invite_full' }
  | { readonly kind: 'identifier_taken' };

export interface RegisterOptions {
  /** A guest's own row to turn into the account, keeping its data (ADR 0038); null = a new row. */
  readonly upgradeUserId: string | null;
  /** Open registration: at most this many accounts in total (ADR 0038); null = no cap. */
  readonly accountCap: number | null;
}

export type GuestResult = { readonly kind: 'ok'; readonly userId: string } | { readonly kind: 'full' };

export interface IdentitySystemRepo {
  findLoginUser(loginIdentifier: string): Promise<LoginUser | null>;
  /**
   * One transaction: consume the invite (if given), create the user or turn the guest into it,
   * create the first session. A guest's earlier sessions end (a new cookie is issued).
   */
  register(
    user: NewUser,
    inviteHash: string | null,
    session: NewSession,
    now: Date,
    opts?: RegisterOptions,
  ): Promise<RegisterResult>;
  /**
   * A guest row and its session (ADR 0038), unless `dailyCap` users were already created since
   * `dayStart` (guests and accounts alike: a conservative guard on public use).
   */
  createGuest(
    session: NewSession,
    now: Date,
    dayStart: Date,
    dailyCap: number,
    dataNoticeVersion: string,
  ): Promise<GuestResult>;
  /** Deletes guests who never signed up and started before `cutoff`, with everything they own. */
  purgeGuests(cutoff: Date): Promise<{ users: number; storageKeys: string[] }>;
  createSession(userId: string, session: NewSession): Promise<void>;
  /** The owner of a live session whose user is not deleted. */
  findSessionUser(idHash: string, now: Date): Promise<string | null>;
  /** One transaction: consume a live reset token, set the new password, end all of that user's sessions. */
  consumeReset(tokenHash: string, newPasswordHash: string, now: Date): Promise<boolean>;
  // Admin CLI
  createInvites(codeHashes: readonly string[], createdBy: string, expiresAt: Date): Promise<void>;
  /** A shared sign-up code (ADR 0029). Returns false if a code with this hash already exists. */
  createSignupCode(codeHash: string, label: string, maxUses: number, expiresAt: Date): Promise<boolean>;
  /** Stops new sign-ups with this code. Returns false if no such code or it is already off. */
  disableSignupCode(codeHash: string, now: Date): Promise<boolean>;
  /** Stops every shared code still on. Returns how many were turned off. */
  disableAllSignupCodes(now: Date): Promise<number>;
  listSignupCodes(): Promise<SignupCodeInfo[]>;
  /** Replaces any unused reset for the user. Returns false if no such (non-deleted) user. */
  createReset(loginIdentifier: string, tokenHash: string, expiresAt: Date, now: Date): Promise<boolean>;
  /**
   * Deletes the account and, by cascade, everything it owns (ADR 0032). Returns the storage keys
   * of its uploaded files, which the caller removes from disk, or null if no such account.
   */
  deleteAccount(loginIdentifier: string): Promise<{ userId: string; storageKeys: string[] } | null>;
}

function isUniqueViolation(err: unknown, constraint: string): boolean {
  let e: unknown = err;
  // drizzle wraps driver errors; walk the cause chain.
  for (let i = 0; i < 3 && e && typeof e === 'object'; i++) {
    const pgErr = e as { code?: string; constraint?: string; cause?: unknown };
    if (pgErr.code === '23505' && pgErr.constraint === constraint) return true;
    e = pgErr.cause;
  }
  return false;
}

class InviteInvalid extends Error {}
class InviteFull extends Error {}

export function createIdentitySystemRepo(db: SystemDb): IdentitySystemRepo {
  return {
    async findLoginUser(loginIdentifier) {
      const rows = await db
        .select({ id: users.id, passwordHash: users.passwordHash })
        .from(users)
        .where(and(eq(users.loginIdentifier, loginIdentifier), isNull(users.deletedAt)))
        .limit(1);
      const row = rows[0];
      return row?.passwordHash ? { id: row.id, passwordHash: row.passwordHash } : null;
    },

    async register(user, inviteHash, session, now, opts) {
      const upgradeUserId = opts?.upgradeUserId ?? null;
      const accountCap = opts?.accountCap ?? null;
      try {
        return await db.transaction(async (tx) => {
          if (inviteHash === null && accountCap !== null) {
            // Serialize open sign-ups so two racing for the last place cannot both pass the cap.
            await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('signup-account-cap', 0))`);
            const n = await tx
              .select({ n: count() })
              .from(users)
              .where(and(isNotNull(users.loginIdentifier), isNull(users.deletedAt)));
            if ((n[0]?.n ?? 0) >= accountCap) throw new InviteFull();
          }
          let inviteId: string | null = null;
          if (inviteHash !== null) {
            // Row lock: two sign-ups racing for the last use of a code are serialized here.
            const rows = await tx
              .select({
                id: invites.id,
                expiresAt: invites.expiresAt,
                disabledAt: invites.disabledAt,
                maxUses: invites.maxUses,
                useCount: invites.useCount,
              })
              .from(invites)
              .where(eq(invites.codeHash, inviteHash))
              .for('update');
            const invite = rows[0];
            if (!invite || invite.disabledAt !== null || invite.expiresAt <= now) throw new InviteInvalid();
            if (invite.useCount >= invite.maxUses) {
              // A used personal invite reads as invalid, as before; a shared code reads as full.
              throw invite.maxUses === 1 ? new InviteInvalid() : new InviteFull();
            }
            inviteId = invite.id;
          }
          let userId: string | undefined;
          if (upgradeUserId !== null) {
            // Only a live guest row can be upgraded; anything else is a plain new account.
            const upgraded = await tx
              .update(users)
              .set({ ...user })
              .where(and(eq(users.id, upgradeUserId), isNull(users.loginIdentifier), isNull(users.deletedAt)))
              .returning({ id: users.id });
            userId = upgraded[0]?.id;
            if (userId) await tx.delete(sessions).where(eq(sessions.userId, userId));
          }
          if (!userId) {
            const inserted = await tx
              .insert(users)
              .values({ ...user, createdAt: now })
              .returning({ id: users.id });
            userId = inserted[0]?.id;
          }
          if (!userId) throw new Error('user insert returned no id');
          if (inviteId !== null) {
            await tx
              .update(invites)
              .set({ usedBy: userId, usedAt: now, useCount: sql`${invites.useCount} + 1` })
              .where(eq(invites.id, inviteId));
          }
          await tx.insert(sessions).values({ ...session, userId, createdAt: now });
          return { kind: 'ok', userId } as const;
        });
      } catch (err) {
        if (err instanceof InviteInvalid) return { kind: 'invite_invalid' };
        if (err instanceof InviteFull) return { kind: 'invite_full' };
        if (isUniqueViolation(err, 'users_login_identifier_unique')) return { kind: 'identifier_taken' };
        throw err;
      }
    },

    async createGuest(session, now, dayStart, dailyCap, dataNoticeVersion) {
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('guest-daily-cap', 0))`);
        const n = await tx.select({ n: count() }).from(users).where(gte(users.createdAt, dayStart));
        if ((n[0]?.n ?? 0) >= dailyCap) return { kind: 'full' } as const;
        const inserted = await tx
          .insert(users)
          .values({ guestSince: now, createdAt: now, dataNoticeVersion })
          .returning({ id: users.id });
        const userId = inserted[0]?.id;
        if (!userId) throw new Error('guest insert returned no id');
        await tx.insert(sessions).values({ ...session, userId, createdAt: now });
        return { kind: 'ok', userId } as const;
      });
    },

    async purgeGuests(cutoff) {
      return db.transaction(async (tx) => {
        const old = await tx
          .select({ id: users.id })
          .from(users)
          .where(and(isNull(users.loginIdentifier), lt(users.guestSince, cutoff)));
        if (old.length === 0) return { users: 0, storageKeys: [] };
        const keys: string[] = [];
        for (const u of old) {
          const files = await tx
            .select({ storageKey: attachments.storageKey })
            .from(attachments)
            .where(eq(attachments.userId, u.id));
          keys.push(...files.map((f) => f.storageKey));
          await tx.delete(users).where(and(eq(users.id, u.id), isNull(users.loginIdentifier)));
        }
        return { users: old.length, storageKeys: keys };
      });
    },

    async createSession(userId, session) {
      await db.insert(sessions).values({ ...session, userId });
    },

    async findSessionUser(idHash, now) {
      const rows = await db
        .select({ userId: sessions.userId })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(and(eq(sessions.idHash, idHash), gt(sessions.expiresAt, now), isNull(users.deletedAt)))
        .limit(1);
      return rows[0]?.userId ?? null;
    },

    async consumeReset(tokenHash, newPasswordHash, now) {
      return db.transaction(async (tx) => {
        const rows = await tx
          .select({ id: passwordResets.id, userId: passwordResets.userId })
          .from(passwordResets)
          .where(
            and(
              eq(passwordResets.tokenHash, tokenHash),
              isNull(passwordResets.usedAt),
              gt(passwordResets.expiresAt, now),
            ),
          )
          .for('update');
        const reset = rows[0];
        if (!reset) return false;
        await tx.update(passwordResets).set({ usedAt: now }).where(eq(passwordResets.id, reset.id));
        await tx.update(users).set({ passwordHash: newPasswordHash }).where(eq(users.id, reset.userId));
        await tx.delete(sessions).where(eq(sessions.userId, reset.userId));
        return true;
      });
    },

    async createInvites(codeHashes, createdBy, expiresAt) {
      if (codeHashes.length === 0) return;
      await db.insert(invites).values(codeHashes.map((codeHash) => ({ codeHash, createdBy, expiresAt })));
    },

    async createSignupCode(codeHash, label, maxUses, expiresAt) {
      const inserted = await db
        .insert(invites)
        .values({ codeHash, createdBy: label, maxUses, expiresAt })
        .onConflictDoNothing({ target: invites.codeHash })
        .returning({ id: invites.id });
      return inserted.length > 0;
    },

    async disableSignupCode(codeHash, now) {
      const updated = await db
        .update(invites)
        .set({ disabledAt: now })
        .where(and(eq(invites.codeHash, codeHash), isNull(invites.disabledAt)))
        .returning({ id: invites.id });
      return updated.length > 0;
    },

    async disableAllSignupCodes(now) {
      const updated = await db
        .update(invites)
        .set({ disabledAt: now })
        .where(and(gt(invites.maxUses, 1), isNull(invites.disabledAt)))
        .returning({ id: invites.id });
      return updated.length;
    },

    async listSignupCodes() {
      const rows = await db
        .select({
          label: invites.createdBy,
          createdAt: invites.createdAt,
          expiresAt: invites.expiresAt,
          maxUses: invites.maxUses,
          useCount: invites.useCount,
          disabledAt: invites.disabledAt,
        })
        .from(invites)
        .where(gt(invites.maxUses, 1))
        .orderBy(desc(invites.createdAt));
      return rows;
    },

    async createReset(loginIdentifier, tokenHash, expiresAt, now) {
      return db.transaction(async (tx) => {
        const found = await tx
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.loginIdentifier, loginIdentifier), isNull(users.deletedAt)))
          .limit(1);
        const userId = found[0]?.id;
        if (!userId) return false;
        await tx
          .update(passwordResets)
          .set({ usedAt: now })
          .where(and(eq(passwordResets.userId, userId), isNull(passwordResets.usedAt)));
        await tx.insert(passwordResets).values({ userId, tokenHash, expiresAt, createdAt: now });
        return true;
      });
    },

    async deleteAccount(loginIdentifier) {
      return db.transaction(async (tx) => {
        const found = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.loginIdentifier, loginIdentifier))
          .limit(1);
        const userId = found[0]?.id;
        if (!userId) return null;
        const files = await tx
          .select({ storageKey: attachments.storageKey })
          .from(attachments)
          .where(eq(attachments.userId, userId));
        await tx.delete(users).where(eq(users.id, userId));
        return { userId, storageKeys: files.map((f) => f.storageKey) };
      });
    },
  };
}
