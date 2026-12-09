import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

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
    /**
     * Normalized phone (11 digits, no +86) or lowercase email. Unverified in the first release (ADR 0013).
     * Null for a guest (ADR 0038): login name, kind and password are all set or all null.
     */
    loginIdentifier: text('login_identifier').unique(),
    identifierKind: text('identifier_kind', { enum: ['phone', 'email'] }),
    identifierVerifiedAt: timestamp('identifier_verified_at', { withTimezone: true }),
    passwordHash: text('password_hash'),
    /**
     * Guest trial (ADR 0038): when this row started as a guest. A guest has no login name; after
     * sign-up the login name is set and this stays, so "started as a guest" can be counted.
     */
    guestSince: timestamp('guest_since', { withTimezone: true }),
    /** Version of the data notice accepted at sign-up (ADR 0029); null for accounts created before it. */
    dataNoticeVersion: text('data_notice_version'),
    /**
     * Reset cards (ADR 0030): the daily and weekly counters only count messages after this time.
     * Set by `pnpm admin reset-card`; null = never reset.
     */
    usageResetAt: timestamp('usage_reset_at', { withTimezone: true }),
    /** How many reset cards this account has been given (payment comes after 1 or 2). */
    usageResetsGranted: integer('usage_resets_granted').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    check('users_identifier_kind_check', sql`${t.identifierKind} in ('phone', 'email')`),
    check(
      'users_account_or_guest_check',
      sql`(${t.loginIdentifier} is null) = (${t.passwordHash} is null) and (${t.loginIdentifier} is null) = (${t.identifierKind} is null) and (${t.loginIdentifier} is not null or ${t.guestSince} is not null)`,
    ),
  ],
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
 * Invite codes (F12) and shared sign-up codes (ADR 0029). Not user data: only pa_system can read
 * or write it (pre-registration path). `created_by` is a free-text admin label, not a user id.
 * A code is usable while not disabled, not expired and `use_count < max_uses`.
 * `used_by` / `used_at` record the last use (for a single-use code, the only one).
 */
export const invites = pgTable(
  'invites',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    codeHash: text('code_hash').notNull().unique(),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedBy: uuid('used_by').references(() => users.id, { onDelete: 'set null' }),
    usedAt: timestamp('used_at', { withTimezone: true }),
    /** 1 for a personal invite; the cap (e.g. 100) for a shared sign-up code. */
    maxUses: integer('max_uses').notNull().default(1),
    useCount: integer('use_count').notNull().default(0),
    /** Set by `pnpm admin signup-code off`; a disabled code accepts no new sign-ups. */
    disabledAt: timestamp('disabled_at', { withTimezone: true }),
  },
  (t) => [
    check('invites_max_uses_check', sql`${t.maxUses} >= 1`),
    check('invites_use_count_check', sql`${t.useCount} >= 0 and ${t.useCount} <= ${t.maxUses}`),
  ],
);

// ---------------------------------------------------------------------------
// S2: conversation, proposals, tasks, usage. All user data, all under RLS.
// ---------------------------------------------------------------------------

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Insertion order; createdAt can tie. */
    seq: bigint('seq', { mode: 'number' }).generatedAlwaysAsIdentity(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    direction: text('direction', { enum: ['in', 'out'] }).notNull(),
    channel: text('channel', { enum: ['webapp', 'wechat'] }).notNull(),
    /** The channel's own message id (WeChat); a redelivered message is stored once. */
    externalMessageId: text('external_message_id'),
    /** sha256 of the normalized text; inbound only (message-level dedup, F06). */
    contentHash: text('content_hash'),
    text: text('text').notNull(),
    /** Inbound only: received → processing → processed | limited | failed. */
    status: text('status', { enum: ['received', 'processing', 'processed', 'limited', 'failed'] }),
    /** Inbound answer to a question: the earlier message it adds detail to. */
    contextMessageId: uuid('context_message_id'),
    /** Outbound only: the proposal this reply presents. */
    proposalId: uuid('proposal_id'),
    /** Outbound only: the artifact (Libraries document) this reply presents. */
    artifactId: uuid('artifact_id'),
    /** Outbound only: what the student's message wrote or changed (N17, domain itemReportSchema). */
    items: jsonb('items'),
    /** Outbound only: the proactive look that sent this unasked message (ADR 0041). */
    proactiveRunId: uuid('proactive_run_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('messages_user_created_idx').on(t.userId, t.createdAt),
    index('messages_user_hash_idx').on(t.userId, t.contentHash),
    uniqueIndex('messages_user_external_idx').on(t.userId, t.channel, t.externalMessageId),
  ],
);

/**
 * A student's connection to an outside channel (WeChat; PRD F03, ADR 0031). The credential is
 * the login the channel issued when the student scanned the QR code: stored only as ciphertext,
 * opened only inside the channels module, never logged and never shown to the model.
 */
export const channelConnections = pgTable(
  'channel_connections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channel: text('channel', { enum: ['wechat'] }).notNull(),
    /** active → expired (the channel ended it) | disconnected (the student ended it). */
    status: text('status', { enum: ['active', 'expired', 'disconnected'] }).notNull(),
    credentialCiphertext: text('credential_ciphertext'),
    /** The channel's id for this connection (not a secret; for support and dedup). */
    externalAccountRef: text('external_account_ref').notNull(),
    /** The channel's id of the person who scanned; only their messages are accepted. */
    externalUserRef: text('external_user_ref').notNull(),
    /** Where the receive loop continues after a restart. */
    syncCursor: text('sync_cursor'),
    /** Needed to answer the latest message; encrypted like the credential. */
    replyContextCiphertext: text('reply_context_ciphertext'),
    connectedAt: timestamp('connected_at', { withTimezone: true }).notNull().defaultNow(),
    lastInboundAt: timestamp('last_inbound_at', { withTimezone: true }),
    disconnectedAt: timestamp('disconnected_at', { withTimezone: true }),
  },
  (t) => [
    index('channel_connections_user_idx').on(t.userId, t.connectedAt),
    // One live connection per student and channel.
    uniqueIndex('channel_connections_active_idx').on(t.userId, t.channel).where(sql`${t.status} = 'active'`),
  ],
);

/**
 * Goals (ADR 0024): a plan the student confirmed, made into ordinary tasks. The plan is kept as
 * validated JSON (domain goalPlanSchema); progress is counted from the tasks, not stored.
 */
export const goals = pgTable(
  'goals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The student's message the plan came from (the card shows under the reply to it). */
    messageId: uuid('message_id').references(() => messages.id, { onDelete: 'set null' }),
    plan: jsonb('plan').notNull(),
    status: text('status', { enum: ['proposed', 'active', 'done', 'dropped', 'rejected'] }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('goals_user_idx').on(t.userId, t.createdAt),
    // At most one plan per message, so a reprocessed message cannot propose twice.
    uniqueIndex('goals_message_idx').on(t.messageId),
  ],
);

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type', { enum: ['submit', 'attend', 'collect', 'other'] }).notNull(),
    title: text('title').notNull(),
    /** Deadline, or the end of an appointment when start_at is set. */
    dueAt: timestamp('due_at', { withTimezone: true }),
    /** Appointment start (ADR 0024). */
    startAt: timestamp('start_at', { withTimezone: true }),
    /** The goal this task was made for (ADR 0024). */
    goalId: uuid('goal_id').references(() => goals.id, { onDelete: 'set null' }),
    /** Display label of the goal item's repeat rule, e.g. 每天. */
    repeatLabel: text('repeat_label'),
    location: text('location'),
    requirements: text('requirements'),
    state: text('state', {
      enum: ['planned', 'in_progress', 'follow_up', 'completed', 'failed', 'archived', 'cancelled'],
    }).notNull(),
    evidenceLevel: text('evidence_level', { enum: ['verified', 'user_confirmed', 'unverified'] }),
    sourceMessageId: uuid('source_message_id').references(() => messages.id, { onDelete: 'set null' }),
    /** When to notify, minutes before the start or deadline (ADR 0035 round 2); null = off. */
    alertMinutes: integer('alert_minutes'),
    /** A second alert, minutes before (N17); null = none. */
    alertMinutes2: integer('alert_minutes_2'),
    /** Event: all day. Task: date only, due 23:59 (N17). */
    allDay: boolean('all_day').notNull().default(false),
    /** The repeat rule the item was made from (N17); each occurrence is its own row. */
    repeatRule: jsonb('repeat_rule'),
    /** Occurrences made by one repeat rule share this id. */
    seriesId: uuid('series_id'),
    dedupeKey: text('dedupe_key').notNull(),
    open: text('open').generatedAlwaysAs(
      sql`case when state in ('planned', 'in_progress', 'follow_up') then 'open' else null end`,
    ),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('tasks_user_due_idx').on(t.userId, t.dueAt),
    index('tasks_goal_idx').on(t.goalId),
    // One open task per dedup key per student (F06); closed tasks do not block a new one.
    uniqueIndex('tasks_user_open_dedupe_idx').on(t.userId, t.dedupeKey, t.open),
  ],
);

export const taskProposals = pgTable(
  'task_proposals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    messageId: uuid('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    /** Order of the card within its message: one message can hold several new items (chat round 2). */
    seq: smallint('seq').notNull().default(0),
    /** Validated TaskFields as proposed (model output after domain rules). */
    extracted: jsonb('extracted').notNull(),
    fieldConfidence: jsonb('field_confidence').notNull(),
    needsInfo: text('needs_info', { enum: ['yes', 'no'] }).notNull(),
    question: text('question'),
    status: text('status', {
      enum: ['pending', 'accepted', 'edited', 'rejected', 'duplicate', 'superseded'],
    }).notNull(),
    targetTaskId: uuid('target_task_id').references(() => tasks.id, { onDelete: 'set null' }),
    /** The task created or updated on confirmation. */
    taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
  },
  (t) => [
    index('task_proposals_user_idx').on(t.userId, t.createdAt),
    uniqueIndex('task_proposals_message_seq_idx').on(t.messageId, t.seq),
  ],
);

export const taskEvents = pgTable(
  'task_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    actor: text('actor', { enum: ['user', 'system'] }).notNull(),
    event: text('event').notNull(),
    fromState: text('from_state'),
    toState: text('to_state').notNull(),
    /** Which hand (N17): the chat message the change came from; null = the form, or the system. */
    sourceMessageId: uuid('source_message_id').references(() => messages.id, { onDelete: 'set null' }),
    /** An edit's changes as product text, old → new. */
    changes: jsonb('changes'),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('task_events_task_idx').on(t.taskId, t.at),
    index('task_events_source_message_idx').on(t.sourceMessageId),
  ],
);

/**
 * One row per model call (ADR 0014). No message text, ever. When an account is deleted the row
 * stays with `user_id` null, so this month's spend and the budget breaker stay right (ADR 0032).
 */
export const llmUsage = pgTable(
  'llm_usage',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    messageId: uuid('message_id').references(() => messages.id, { onDelete: 'set null' }),
    model: text('model').notNull(),
    status: text('status', { enum: ['started', 'ok', 'error'] }).notNull(),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    images: integer('images').notNull().default(0),
    estimatedCostFen: numeric('estimated_cost_fen', { precision: 12, scale: 4 }).notNull().default('0'),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('llm_usage_user_at_idx').on(t.userId, t.at), index('llm_usage_at_idx').on(t.at)],
);

/** S3: files attached to an inbound message (ADR 0017). Bytes live in platform/storage. */
export const attachments = pgTable(
  'attachments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    messageId: uuid('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['image', 'pdf'] }).notNull(),
    mime: text('mime').notNull(),
    size: integer('size').notNull(),
    /** Display name only (sanitized); never used as a path. */
    name: text('name').notNull(),
    pages: integer('pages'),
    storageKey: text('storage_key').notNull().unique(),
    /** sha256 of the stored bytes, for message-level dedup. */
    sha256: text('sha256').notNull(),
    position: integer('position').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('attachments_message_idx').on(t.messageId, t.position),
    index('attachments_user_idx').on(t.userId),
  ],
);

/**
 * LK01: Luckin orders (docs/experiments/LK01-luckin-mcp-order.md). One row per chat message that
 * asked for a drink. `request` holds the exact createOrder arguments shown on the preview card;
 * confirming sends only these. Status moves previewed → creating → created | unknown | failed,
 * and only one request can move it out of `previewed`.
 */
export const luckinOrders = pgTable(
  'luckin_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    messageId: uuid('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    status: text('status', { enum: ['previewed', 'creating', 'created', 'unknown', 'failed'] }).notNull(),
    request: jsonb('request').notNull(),
    preview: jsonb('preview').notNull(),
    previewedAt: timestamp('previewed_at', { withTimezone: true }).notNull(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    luckinOrderId: text('luckin_order_id'),
    payUrl: text('pay_url'),
    payQrUrl: text('pay_qr_url'),
    orderStatusCode: integer('order_status_code'),
    orderStatusName: text('order_status_name'),
    failure: text('failure'),
    /** Set once when this paid order was added to the coffee memory file (LK01-E03). */
    rememberedAt: timestamp('remembered_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('luckin_orders_message_idx').on(t.messageId),
    index('luckin_orders_user_idx').on(t.userId, t.createdAt),
  ],
);

/**
 * LK01-E03: memory files, one per user and topic (`name`, e.g. `coffee`). `body` is the text the
 * user and the model read; `data` holds the exact ids the server uses. Written only from evidence.
 */
export const memories = pgTable(
  'memories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    body: text('body').notNull(),
    data: jsonb('data').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('memories_user_name_idx').on(t.userId, t.name)],
);

/**
 * The memory trail (ADR 0046): one row for every change to the memory document and the
 * assistant's own files, with where it came from. Shown as memory/changes/YYYY-MM-DD.md (ADR 0050).
 */
export const memoryLog = pgTable(
  'memory_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
    file: text('file').notNull(),
    kind: text('kind', { enum: ['added', 'replaced', 'removed', 'edited', 'upkeep'] }).notNull(),
    line: text('line'),
    old: text('old'),
    source: text('source', { enum: ['chat', 'you', 'upkeep'] }).notNull(),
    /** The person's words (chat) or the pass's reason (upkeep); at most 200 characters. */
    note: text('note'),
    /** The claim an upkeep change consolidated (ADR 0051), for memory_explain. */
    claimId: uuid('claim_id'),
  },
  (t) => [index('memory_log_user_at_idx').on(t.userId, t.at)],
);

/**
 * ADR 0048: pages of the identity and synthesis layers. `person` and `group`: one page per person
 * or group in the user's life (memory/people/<name>.md); `dream`: the night's reflection, name =
 * the day (dreams/YYYY-MM-DD.md); `alignment`: the synthesis of who they are and how to act for
 * them (dreams/alignment/ALIGNMENT_SYNTHESIS.md), name = 'ALIGNMENT_SYNTHESIS'.
 */
export const memoryPages = pgTable(
  'memory_pages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // daily: one note per Shanghai day, named YYYY-MM-DD (ADR 0050).
    kind: text('kind', { enum: ['person', 'group', 'dream', 'alignment', 'daily'] }).notNull(),
    name: text('name').notNull(),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('memory_pages_user_kind_name_idx').on(t.userId, t.kind, t.name)],
);

/**
 * Claims (ADR 0051, memory spec 2.2): what upkeep learned from a message or a note, with the words
 * it rests on (quote, speaker) and its evidence, written only after the server checked it. Status
 * changes only through `claimStatusAfter` in packages/domain. Rows from the ADR 0048 per-line
 * model are `legacy` (owner, Q1): searchable history, never in the bank; only they use file, page,
 * section and source, and only they may be `removed`.
 */
export const memoryClaims = pgTable(
  'memory_claims',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The upkeep run that made it. */
    runId: uuid('run_id').references(() => memoryRuns.id, { onDelete: 'set null' }),
    /** event, fact, preference, boundary, correction; legacy rows: world, experience, opinions, reflections. */
    kind: text('kind').notNull(),
    salience: text('salience', { enum: ['low', 'medium', 'high'] }),
    /** One sentence in Chinese, third person; blanked when retracted. */
    text: text('text').notNull(),
    /** Verbatim words from the cited message, at most 120 characters; blanked when retracted. */
    quote: text('quote'),
    speaker: text('speaker', { enum: ['user', 'assistant'] }),
    /** [{type: 'message', id} | {type: 'line', path, line}], at least one for a new claim. */
    evidence: jsonb('evidence').$type<unknown[]>().notNull().default([]),
    /** The claim this one replaces, and (kept on the old row) the one that replaced it. */
    supersedes: uuid('supersedes'),
    supersededBy: uuid('superseded_by'),
    status: text('status', { enum: ['active', 'superseded', 'expired', 'retracted', 'removed'] }).notNull(),
    confidence: numeric('confidence', { precision: 3, scale: 2, mode: 'number' }).notNull(),
    times: integer('times').notNull().default(1),
    /** First seen; last reinforced. */
    firstAt: timestamp('first_at', { withTimezone: true }).notNull().defaultNow(),
    lastAt: timestamp('last_at', { withTimezone: true }).notNull().defaultNow(),
    validUntil: date('valid_until', { mode: 'string' }),
    legacy: boolean('legacy').notNull().default(false),
    // Legacy rows only (ADR 0048): where the line was and who wrote it.
    file: text('file'),
    page: text('page'),
    section: text('section'),
    source: text('source'),
  },
  (t) => [
    index('memory_claims_user_status_idx').on(t.userId, t.status, t.lastAt),
    index('memory_claims_user_file_idx').on(t.userId, t.file, t.page),
    index('memory_claims_user_run_idx').on(t.userId, t.runId),
  ],
);

/**
 * The entry index (ADR 0051, memory spec 2.1): one row per content line of a memory file
 * (MEMORY.md, USER.md, AGENTS.md, people and group pages, daily notes, dreams, the synthesis),
 * rebuilt per file in the transaction that changes it. Citation: `path#L<line>`.
 */
export const memoryEntries = pgTable(
  'memory_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    path: text('path').notNull(),
    line: integer('line').notNull(),
    section: text('section'),
    body: text('body').notNull(),
    sourceType: text('source_type', {
      enum: ['memory', 'user', 'agents', 'page', 'daily', 'dream', 'synthesis'],
    }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('memory_entries_user_path_line_idx').on(t.userId, t.path, t.line)],
);

/** One row per upkeep run (ADR 0051, memory spec 2.3): what it did, and what it dropped and why. */
export const memoryRuns = pgTable(
  'memory_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    trigger: text('trigger', { enum: ['quiet', 'hourly', 'manual'] }).notNull(),
    /** Claims added, reinforced, superseded; lines added, changed, demoted. */
    counts: jsonb('counts').$type<Record<string, number>>().notNull().default({}),
    /** Items the server refused: [{index, op, reason}]. */
    dropped: jsonb('dropped').$type<unknown[]>().notNull().default([]),
    status: text('status', {
      enum: ['running', 'ok', 'skipped_budget', 'skipped_no_model', 'failed'],
    }).notNull(),
    error: text('error'),
  },
  (t) => [index('memory_runs_user_started_idx').on(t.userId, t.startedAt)],
);

/**
 * Agent runs (ADR 0028). A run is the unit of agent work: one trigger, many steps. Its state is
 * these rows, not a process, so a worker can die and another can continue.
 */
export const agentRuns = pgTable(
  'agent_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    trigger: text('trigger', { enum: ['message', 'timer', 'event'] }).notNull(),
    /** The inbound message this run answers; null for runs nobody typed. */
    messageId: uuid('message_id').references(() => messages.id, { onDelete: 'set null' }),
    status: text('status', { enum: ['running', 'waiting_user', 'done', 'stopped', 'failed'] }).notNull(),
    endReason: text('end_reason'),
    modelCalls: integer('model_calls').notNull().default(0),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('agent_runs_user_created_idx').on(t.userId, t.createdAt)],
);

/**
 * The run log: append-only (pa_app may only select and insert). `(run_id, seq)` being unique is
 * what stops two workers from writing the same step. Payloads follow domain `agentEventSchema`.
 */
export const agentEvents = pgTable(
  'agent_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    runId: uuid('run_id')
      .notNull()
      .references(() => agentRuns.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    kind: text('kind').notNull(),
    payload: jsonb('payload').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('agent_events_run_seq_idx').on(t.runId, t.seq)],
);

/**
 * Artifacts (Libraries tab): documents the assistant wrote for the student, e.g. a short research
 * report. `body` is Markdown in the domain subset (parseMarkdown); `sources` are the web results
 * the document cites, kept as the search returned them.
 */
export const artifacts = pgTable(
  'artifacts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The student's message the document was written for. */
    messageId: uuid('message_id').references(() => messages.id, { onDelete: 'set null' }),
    kind: text('kind', { enum: ['report'] }).notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    sources: jsonb('sources').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('artifacts_user_created_idx').on(t.userId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Reminders (ADR 0035, docs/design/features/notifications.md). RLS in migration 0014.
// ---------------------------------------------------------------------------

/** One phone or tablet that receives reminders (a Web Push subscription). */
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    /** e.g. "iPhone · iOS 18.1"; shown in Settings. */
    label: text('label').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastSentAt: timestamp('last_sent_at', { withTimezone: true }),
    /** Set when the push service says the subscription is gone (404 / 410). */
    disabledAt: timestamp('disabled_at', { withTimezone: true }),
  },
  (t) => [uniqueIndex('push_subscriptions_user_endpoint_idx').on(t.userId, t.endpoint)],
);

/** The student's default timings; no row = DEFAULT_REMINDER_SETTINGS. Null minutes = off. */
export const reminderSettings = pgTable('reminder_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** Minutes before, for new items (ADR 0035 round 2); null = new items get no notification. */
  defaultAlertMinutes: integer('default_alert_minutes'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** One row per reminder sent (or tried): the claim that stops a second send, and the record. */
export const reminders = pgTable(
  'reminders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    slot: text('slot', {
      enum: ['alert', 'alert2', 'event_before', 'deadline_eve', 'deadline_soon', 'custom'],
    }).notNull(),
    /** The start or deadline it pointed at; a new time or a new alert gives a new row. */
    anchorAt: timestamp('anchor_at', { withTimezone: true }).notNull(),
    sendAt: timestamp('send_at', { withTimezone: true }).notNull(),
    state: text('state', { enum: ['sending', 'sent', 'failed', 'no_device'] }).notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    /** HTTP status of the best push answer (201 = accepted). */
    pushStatus: integer('push_status'),
    openedAt: timestamp('opened_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('reminders_task_slot_anchor_send_idx').on(t.taskId, t.slot, t.anchorAt, t.sendAt),
    index('reminders_user_created_idx').on(t.userId, t.createdAt),
  ],
);

/** Proactive loop settings (ADR 0041), one row per student; no row = the defaults. */
export const proactiveSettings = pgTable('proactive_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  off: boolean('off').notNull().default(false),
  pausedUntil: timestamp('paused_until', { withTimezone: true }),
  /** Which daily looks run: morning, afternoon, evening. */
  looks: text('looks').array().notNull(),
  afterConversations: boolean('after_conversations').notNull().default(true),
  /** The student's own words: what they want to hear about and what not. */
  preferences: text('preferences').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One row per proactive look (ADR 0041): the claim that stops a second run of the same slot, and
 * the decision log. A skipped look keeps what was prepared, so the student can see what was held back.
 */
export const proactiveRuns = pgTable(
  'proactive_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    trigger: text('trigger', {
      enum: ['morning', 'afternoon', 'evening', 'after_conversation', 'manual'],
    }).notNull(),
    /** `morning:2026-12-02`, `after:<message id>`, `manual:<uuid>`: one run per key. */
    slotKey: text('slot_key').notNull(),
    decision: text('decision', { enum: ['running', 'send', 'skip', 'blocked', 'failed'] }).notNull(),
    reasonCode: text('reason_code'),
    reason: text('reason'),
    title: text('title'),
    body: text('body'),
    whyNow: text('why_now'),
    messageId: uuid('message_id').references(() => messages.id, { onDelete: 'set null' }),
    /** sent, no_device, failed or off (push not configured). */
    pushStatus: text('push_status'),
    openedAt: timestamp('opened_at', { withTimezone: true }),
    feedback: text('feedback', { enum: ['useful', 'not_useful'] }),
    feedbackAt: timestamp('feedback_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('proactive_runs_user_slot_idx').on(t.userId, t.slotKey),
    index('proactive_runs_user_created_idx').on(t.userId, t.createdAt),
  ],
);
