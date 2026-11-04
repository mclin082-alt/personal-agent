import { createHash } from 'node:crypto';
import { type MessageView, normalizeMessageText } from '@pa/domain';
import { type AppDb, withUserScope } from '../../platform/db.ts';
import type { JobSender } from '../../platform/jobs.ts';
import type { UserScope } from '../../platform/scope.ts';
import type { Tasks } from '../tasks/index.ts';
import * as repo from './repo.ts';

export const UNDERSTANDING_QUEUE = 'understanding-process';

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

export interface Inbox {
  send(scope: UserScope, text: string): Promise<{ message: MessageView; duplicate: boolean }>;
  reprocess(scope: UserScope, messageId: string): Promise<boolean>;
  conversation(scope: UserScope, limit?: number): Promise<MessageView[]>;
  // For understanding:
  get(scope: UserScope, messageId: string): Promise<repo.MessageRow | null>;
  claim(scope: UserScope, messageId: string): Promise<boolean>;
  finish(
    scope: UserScope,
    messageId: string,
    status: Exclude<InboundStatus, 'received' | 'processing'>,
  ): Promise<void>;
  reply(scope: UserScope, text: string, proposalId: string | null): Promise<void>;
}

export function contentHash(text: string): string {
  return createHash('sha256').update(normalizeMessageText(text)).digest('hex');
}

export function createInbox(opts: { appDb: AppDb; tasks: Tasks; jobs: JobSender; now?: () => Date }): Inbox {
  const db = opts.appDb;
  const now = opts.now ?? (() => new Date());

  const enqueue = (scope: UserScope, messageId: string) =>
    opts.jobs.send(UNDERSTANDING_QUEUE, { userId: scope.userId, messageId } satisfies UnderstandingJob);

  async function views(scope: UserScope, rows: repo.MessageRow[]): Promise<MessageView[]> {
    const proposals = await opts.tasks.proposalViews(
      scope,
      rows.flatMap((r) => (r.proposalId ? [r.proposalId] : [])),
    );
    return rows.map((r) => ({
      id: r.id,
      direction: r.direction,
      text: r.text,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      proposal: r.proposalId ? (proposals.get(r.proposalId) ?? null) : null,
    }));
  }

  return {
    async send(scope, text) {
      const hash = contentHash(text);
      const at = now();
      const existing = await withUserScope(db, scope, (tx) =>
        repo.findRecentInboundByHash(scope, tx, hash, new Date(at.getTime() - DEDUP_WINDOW_MS)),
      );
      if (existing) return { message: (await views(scope, [existing]))[0] as MessageView, duplicate: true };

      const question = await opts.tasks.openQuestion(scope, new Date(at.getTime() - QUESTION_WINDOW_MS));
      const row = await withUserScope(db, scope, (tx) =>
        repo.insertMessage(scope, tx, {
          direction: 'in',
          channel: 'webapp',
          contentHash: hash,
          text: text.trim(),
          status: 'received',
          contextMessageId: question?.messageId ?? null,
          createdAt: at,
        }),
      );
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

    get: (scope, id) => withUserScope(db, scope, (tx) => repo.getMessage(scope, tx, id)),

    claim: (scope, id) =>
      withUserScope(db, scope, (tx) => repo.moveStatus(scope, tx, id, ['received'], 'processing')),

    async finish(scope, id, status) {
      await withUserScope(db, scope, (tx) => repo.moveStatus(scope, tx, id, ['processing'], status));
    },

    async reply(scope, text, proposalId) {
      await withUserScope(db, scope, (tx) =>
        repo.insertMessage(scope, tx, {
          direction: 'out',
          channel: 'webapp',
          text,
          status: null,
          proposalId,
          createdAt: now(),
        }),
      );
    },
  };
}
