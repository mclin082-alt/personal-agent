import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * System table (no user_id): records process heartbeats only and holds no user data.
 */
export const systemHeartbeats = pgTable('system_heartbeats', {
  name: text('name').primaryKey(),
  beatAt: timestamp('beat_at', { withTimezone: true }).notNull(),
});

// ---------------------------------------------------------------------------
// User-data tables (S1). Every one of them has RLS enabled and forced in the same
// migration (ADR 0015); the isolation tests fail if a user table lacks a policy.
// `users` is keyed by `id`; every other user table carries `user_id`.
// ---------------------------------------------------------------------------

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    displayName: text('display_name'),
    /** Normalized phone (11 digits, no +86) or lowercase email. Unverified in the first release (ADR 0013). */
    loginIdentifier: text('login_identifier').notNull().unique(),
    identifierKind: text('identifier_kind', { enum: ['phone', 'email'] }).notNull(),
    identifierVerifiedAt: timestamp('identifier_verified_at', { withTimezone: true }),
    passwordHash: text('password_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [check('users_identifier_kind_check', sql`${t.identifierKind} in ('phone', 'email')`)],
);

export const sessions = pgTable(
  'sessions',
  {
    /** sha256 of the session token; the token itself exists only in the student's cookie. */
    idHash: text('id_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('sessions_user_id_idx').on(t.userId)],
);

export const passwordResets = pgTable(
  'password_resets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
  },
  (t) => [index('password_resets_user_id_idx').on(t.userId)],
);

/**
 * Invite codes (F12). Not user data: only pa_system can read or write it (pre-registration path).
 * `created_by` is a free-text admin label, not a user id.
 */
export const invites = pgTable('invites', {
  id: uuid('id').primaryKey().defaultRandom(),
  codeHash: text('code_hash').notNull().unique(),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedBy: uuid('used_by').references(() => users.id, { onDelete: 'set null' }),
  usedAt: timestamp('used_at', { withTimezone: true }),
});
