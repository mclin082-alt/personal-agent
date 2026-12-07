import { createHash } from 'node:crypto';
import {
  type AttachmentView,
  type ConversationHit,
  type ConversationTurn,
  type ItemReport,
  itemReportSchema,
  keywordScore,
  type MessageView,
  normalizeMessageText,
  rankHits,
  snippet,
} from '@pa/domain';
import { type AppDb, withUserScope } from '../../platform/db.ts';
import type { JobSender } from '../../platform/jobs.ts';
import type { UserScope } from '../../platform/scope.ts';
import type { Storage } from '../../platform/storage.ts';
import type { Artifacts } from '../artifacts/index.ts';
import type { Tasks } from '../tasks/index.ts';
import * as repo from './repo.ts';
import type { PreparedFile } from './uploads.ts';

export const UNDERSTANDING_QUEUE = 'understanding-process';

/** Replies to a message that came in through an outside channel are sent from this queue. */
export const CHANNEL_DELIVER_QUEUE = 'channel-deliver';

export interface ChannelDeliverJob {
  readonly userId: string;
  /** The stored reply (direction out) to send. */
  readonly messageId: string;
}

/** Where an inbound message came from when it was not typed in the App (ADR 0031). */
export interface ChannelOrigin {
  readonly channel: 'wechat';
  /** The channel's own id for the message; the same id is stored once. */
  readonly externalMessageId: string;
}

/** Job payload: ids only, never message text (architecture §3). */
export interface UnderstandingJob {
  readonly userId: string;
  readonly messageId: string;
}

/** Same text from the same student within this window is the same message (F06). */
const DEDUP_WINDOW_MS = 7 * 86_400_000;
/** A follow-up answer links to a question asked within this window. */
const QUESTION_WINDOW_MS = 24 * 3_600_000;

export type InboundStatus = NonNullable<repo.MessageRow['status']>;

export interface StoredAttachment {
  readonly row: repo.AttachmentRow;
  readonly bytes: Buffer;
}

export interface Inbox {
  /** Text, files, or both. Files must come from prepareFiles. */
  send(
    scope: UserScope,
    text: string,
    files?: readonly PreparedFile[],
    origin?: ChannelOrigin,
  ): Promise<{ message: MessageView; duplicate: boolean; redelivered?: boolean }>;
  /** An attachment and its bytes, only if it belongs to the scoped student. */
  readAttachment(scope: UserScope, attachmentId: string): Promise<StoredAttachment | null>;
  /** The student's files, newest first, without their bytes (Library → 媒体, ADR 0044). */
  listAttachments(scope: UserScope, limit?: number): Promise<repo.AttachmentRow[]>;
  /**
   * Stores a reply. It goes out through the channel the student used last: a reply to a WeChat
   * message is also queued for delivery to WeChat (architecture §8). `artifactId` attaches a Libraries document the reply presents.
   */
  reply(
    scope: UserScope,
    text: string,
    proposalId: string | null,
    artifactId?: string | null,
    /** N17: what the student's message wrote; the web draws its days from the saved rows. */
    items?: ItemReport | null,
  ): Promise<void>;
  /**
   * A message the student did not ask for (proactive loop, ADR 0041). App only, never WeChat: an
   * unasked WeChat message needs a reply context the channel may not have. Returns its id.
   */
  post(scope: UserScope, text: string, proactiveRunId: string): Promise<string>;
  /** All attachments of a message with their bytes, in upload order (for understanding). */
  messageAttachments(scope: UserScope, messageId: string): Promise<StoredAttachment[]>;
  reprocess(scope: UserScope, messageId: string): Promise<boolean>;
  conversation(scope: UserScope, limit?: number): Promise<MessageView[]>;
  /**
   * ADR 0048: the person's own messages holding the keywords (search_memory), best first, each
   * with the turn before and after it. Proactive messages are left out.
   */
  search(
    scope: UserScope,
    keywords: readonly string[],
    range: { readonly from: Date | null; readonly to: Date | null },
    limit: number,
    /** The message being answered, which is not its own source. */
    excludeId?: string | null,
  ): Promise<ConversationHit[]>;
  // For understanding:
  get(scope: UserScope, messageId: string): Promise<repo.MessageRow | null>;
  claim(scope: UserScope, messageId: string): Promise<boolean>;
  finish(
    scope: UserScope,
    messageId: string,
    status: Exclude<InboundStatus, 'received' | 'processing'>,
  ): Promise<void>;
}

/** Dedup hash over the normalized text and the files' content hashes, in order. */
export function contentHash(text: string, fileHashes: readonly string[] = []): string {
  const h = createHash('sha256').update(normalizeMessageText(text));
  for (const f of fileHashes) h.update(`\nfile:${f}`);
  return h.digest('hex');
}

function attachmentView(a: repo.AttachmentRow): AttachmentView {
  return { id: a.id, kind: a.kind, mime: a.mime, size: a.size, name: a.name, pages: a.pages };
}

export function createInbox(opts: {
  appDb: AppDb;
  tasks: Tasks;
  /** Summaries of the documents replies present; without it replies show no document card. */
  artifacts?: Pick<Artifacts, 'summaries'>;
  jobs: JobSender;
  storage: Storage;
  now?: () => Date;
}): Inbox {
  const db = opts.appDb;
  const now = opts.now ?? (() => new Date());

  const enqueue = (scope: UserScope, messageId: string) =>
    opts.jobs.send(UNDERSTANDING_QUEUE, { userId: scope.userId, messageId } satisfies UnderstandingJob);

  async function views(scope: UserScope, rows: repo.MessageRow[]): Promise<MessageView[]> {
    const proposals = await opts.tasks.proposalViews(
      scope,
      rows.flatMap((r) => (r.proposalId ? [r.proposalId] : [])),
    );
    const files = await withUserScope(db, scope, (tx) =>
      repo.attachmentsOf(
        scope,
        tx,
        rows.filter((r) => r.direction === 'in').map((r) => r.id),
      ),
    );
    const reports = rows.flatMap((r) => {
      const p = r.items ? itemReportSchema.safeParse(r.items) : null;
      return p?.success ? [{ id: r.id, report: p.data }] : [];
    });
    const items = await opts.tasks.replyItems(scope, reports);
    const artifactIds = rows.flatMap((r) => (r.artifactId ? [r.artifactId] : []));
    const docs =
      opts.artifacts && artifactIds.length ? await opts.artifacts.summaries(scope, artifactIds) : new Map();
    return rows.map((r) => ({
      id: r.id,
      direction: r.direction,
      text: r.text,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      attachments: files.filter((f) => f.messageId === r.id).map(attachmentView),
      proposal: r.proposalId ? (proposals.get(r.proposalId) ?? null) : null,
      artifact: r.artifactId ? (docs.get(r.artifactId) ?? null) : null,
      items: items.get(r.id) ?? null,
      proactiveRunId: r.proactiveRunId,
    }));
  }

  return {
    async send(scope, text, files = [], origin) {
      if (origin) {
        const seen = await withUserScope(db, scope, (tx) =>
          repo.findByExternalId(scope, tx, origin.channel, origin.externalMessageId),
        );
        if (seen) {
          return {
            message: (await views(scope, [seen]))[0] as MessageView,
            duplicate: true,
            redelivered: true,
          };
        }
      }
      const hash = contentHash(
        text,
        files.map((f) => f.sha256),
      );
      const at = now();
      const existing = await withUserScope(db, scope, (tx) =>
        repo.findRecentInboundByHash(scope, tx, hash, new Date(at.getTime() - DEDUP_WINDOW_MS)),
      );
      if (existing) return { message: (await views(scope, [existing]))[0] as MessageView, duplicate: true };

      const question = await opts.tasks.openQuestion(scope, new Date(at.getTime() - QUESTION_WINDOW_MS));
      // Bytes first, rows second; if the rows fail, the stored bytes are removed again.
      const keys: string[] = [];
      let row: repo.MessageRow;
      try {
        for (const f of files) keys.push(await opts.storage.put(f.bytes));
        row = await withUserScope(db, scope, async (tx) => {
          const m = await repo.insertMessage(scope, tx, {
            direction: 'in',
            channel: origin?.channel ?? 'webapp',
            externalMessageId: origin?.externalMessageId ?? null,
            contentHash: hash,
            text: text.trim(),
            status: 'received',
            contextMessageId: question?.messageId ?? null,
            createdAt: at,
          });
          await repo.insertAttachments(
            scope,
            tx,
            files.map((f, i) => ({
              messageId: m.id,
              kind: f.kind,
              mime: f.mime,
              size: f.bytes.length,
              name: f.name,
              pages: f.pages,
              storageKey: keys[i] as string,
              sha256: f.sha256,
              position: i,
              createdAt: at,
            })),
          );
          return m;
        });
      } catch (err) {
        await Promise.all(keys.map((k) => opts.storage.delete(k).catch(() => undefined)));
        throw err;
      }
      await enqueue(scope, row.id);
      return { message: (await views(scope, [row]))[0] as MessageView, duplicate: false };
    },

    async reprocess(scope, messageId) {
      const moved = await withUserScope(db, scope, (tx) =>
        repo.moveStatus(scope, tx, messageId, ['received', 'limited', 'failed'], 'received'),
      );
      if (moved) await enqueue(scope, messageId);
      return moved;
    },

    async conversation(scope, limit = 100) {
      return views(scope, await withUserScope(db, scope, (tx) => repo.latestMessages(scope, tx, limit)));
    },

    async search(scope, keywords, range, limit, excludeId = null) {
      return withUserScope(db, scope, async (tx) => {
        const turn = (m: repo.MessageRow): ConversationTurn => ({
          at: m.createdAt.toISOString(),
          from: m.direction === 'in' ? 'student' : 'assistant',
          text: snippet(m.text, keywords),
        });
        const found = rankHits(
          (await repo.searchMessages(scope, tx, keywords, range, 200, excludeId)).map((m) => ({
            m,
            at: m.createdAt.toISOString(),
            score: keywordScore(m.text, keywords),
          })),
        ).slice(0, limit);
        const out: ConversationHit[] = [];
        for (const { m, score } of found) {
          const before = await repo.neighbour(scope, tx, m.seq, 'before');
          const after = await repo.neighbour(scope, tx, m.seq, 'after');
          out.push({
            hit: turn(m),
            before: before?.text ? turn(before) : null,
            after: after?.text ? turn(after) : null,
            score,
          });
        }
        return out;
      });
    },

    listAttachments: (scope, limit = 200) =>
      withUserScope(db, scope, (tx) => repo.listAttachments(scope, tx, limit)),

    async readAttachment(scope, attachmentId) {
      const row = await withUserScope(db, scope, (tx) => repo.getAttachment(scope, tx, attachmentId));
      return row ? { row, bytes: await opts.storage.get(row.storageKey) } : null;
    },

    async messageAttachments(scope, messageId) {
      const rows = await withUserScope(db, scope, (tx) => repo.attachmentsOf(scope, tx, [messageId]));
      return Promise.all(rows.map(async (row) => ({ row, bytes: await opts.storage.get(row.storageKey) })));
    },

    get: (scope, id) => withUserScope(db, scope, (tx) => repo.getMessage(scope, tx, id)),

    claim: (scope, id) =>
      withUserScope(db, scope, (tx) => repo.moveStatus(scope, tx, id, ['received'], 'processing')),

    async finish(scope, id, status) {
      await withUserScope(db, scope, (tx) => repo.moveStatus(scope, tx, id, ['processing'], status));
    },

    async post(scope, text, proactiveRunId) {
      const row = await withUserScope(db, scope, (tx) =>
        repo.insertMessage(scope, tx, {
          direction: 'out',
          channel: 'webapp',
          text,
          status: null,
          proactiveRunId,
          createdAt: now(),
        }),
      );
      return row.id;
    },

    async reply(scope, text, proposalId, artifactId = null, items = null) {
      const row = await withUserScope(db, scope, async (tx) => {
        const last = await repo.latestInbound(scope, tx);
        return repo.insertMessage(scope, tx, {
          direction: 'out',
          channel: last?.channel ?? 'webapp',
          text,
          status: null,
          proposalId,
          artifactId,
          items,
          createdAt: now(),
        });
      });
      if (row.channel !== 'webapp') {
        await opts.jobs.send(CHANNEL_DELIVER_QUEUE, {
          userId: scope.userId,
          messageId: row.id,
        } satisfies ChannelDeliverJob);
      }
    },
  };
}
