import { buildProposalDraft, type Extraction, extractionSchema } from '@pa/domain';
import type { Logger } from 'pino';
import type { AppDb } from '../../platform/db.ts';
import { estimateCostFen, type LlmClient, LlmError, type ModelPricing } from '../../platform/llm.ts';
import type { BudgetGuard } from '../../platform/llm-budget.ts';
import { MediaError } from '../../platform/media.ts';
import type { UserScope } from '../../platform/scope.ts';
import { finishModelCall, reserveModelCall, type UsageLimits } from '../../platform/usage.ts';
import type { Inbox } from '../inbox/index.ts';
import type { Tasks } from '../tasks/index.ts';
import { buildModelInput, type ModelInput } from './input.ts';
import { EXTRACTION_SYSTEM_PROMPT, parseJsonReply } from './prompt.ts';
import {
  BUDGET_REPLY,
  FAILED_REPLY,
  limitReply,
  NOT_TASK_REPLY,
  proposalReply,
  skippedPagesNote,
  UNAVAILABLE_REPLY,
} from './replies.ts';

export interface UnderstandingOptions {
  readonly appDb: AppDb;
  readonly inbox: Inbox;
  readonly tasks: Tasks;
  /** null when no model key is configured. */
  readonly llm: LlmClient | null;
  /** Vision model for messages with images or scanned PDF pages. */
  readonly visionLlm: LlmClient | null;
  readonly budget: BudgetGuard;
  readonly limits: UsageLimits;
  readonly pricing: ModelPricing;
  readonly maxOutputTokens: number;
  readonly log: Pick<Logger, 'info' | 'warn' | 'error'>;
  readonly now?: () => Date;
}

export type ProcessOutcome =
  | 'skipped'
  | 'unavailable'
  | 'budget'
  | 'limited'
  | 'failed'
  | 'not_task'
  | 'proposal';

export interface Understanding {
  /** Idempotent: only a message in `received` is processed. */
  process(scope: UserScope, messageId: string): Promise<ProcessOutcome>;
}

/** Calls the model at most twice (one retry, ADR 0014) and validates the answer. */
const MAX_ATTEMPTS = 2;

export function createUnderstanding(opts: UnderstandingOptions): Understanding {
  const now = opts.now ?? (() => new Date());
  const { inbox, log } = opts;

  type Limited = { readonly limited: 'daily' | 'weekly'; readonly resetsAt: Date };

  async function extract(
    scope: UserScope,
    llm: LlmClient,
    messageId: string,
    input: ModelInput,
  ): Promise<Extraction | Limited | null> {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const r = await reserveModelCall(scope, opts.appDb, {
        messageId,
        model: llm.model,
        limits: opts.limits,
        now: now(),
      });
      if (!r.ok) return { limited: r.limit, resetsAt: r.resetsAt };
      try {
        const res = await llm.complete({
          system: EXTRACTION_SYSTEM_PROMPT,
          user: input.user,
          images: input.images,
          maxOutputTokens: opts.maxOutputTokens,
        });
        await finishModelCall(scope, opts.appDb, r.usageId, {
          images: input.images.length,
          status: 'ok',
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          costFen: estimateCostFen(opts.pricing, res.inputTokens, res.outputTokens),
        });
        const parsed = extractionSchema.safeParse(parseJsonReply(res.text));
        if (parsed.success) return parsed.data;
        log.warn({ messageId, attempt }, 'model reply did not match the extraction schema');
      } catch (err) {
        await finishModelCall(scope, opts.appDb, r.usageId, {
          images: input.images.length,
          status: 'error',
          inputTokens: 0,
          outputTokens: 0,
          costFen: 0,
        });
        const kind = err instanceof LlmError ? err.kind : 'unknown';
        log.warn(
          { messageId, attempt, kind, status: err instanceof LlmError ? err.status : undefined },
          'model call failed',
        );
      }
    }
    return null;
  }

  async function processClaimed(scope: UserScope, messageId: string): Promise<ProcessOutcome> {
    const message = await inbox.get(scope, messageId);
    if (!message) return 'skipped';
    // An answer to an earlier question is understood together with that notice.
    const question = message.contextMessageId
      ? await opts.tasks
          .openQuestion(scope, new Date(0))
          .then((q) => (q?.messageId === message.contextMessageId ? q : null))
      : null;
    const earlierMessage = question ? await inbox.get(scope, question.messageId) : null;
    const earlierProposal = question
      ? (await opts.tasks.proposalViews(scope, [question.proposalId])).get(question.proposalId)
      : null;

    let input: ModelInput;
    try {
      const files = await inbox.messageAttachments(scope, messageId);
      input = await buildModelInput({
        text: message.text,
        receivedAt: message.createdAt,
        attachments: files.map((f) => ({ kind: f.row.kind, name: f.row.name, bytes: f.bytes })),
        earlier: earlierMessage
          ? { text: earlierMessage.text, question: earlierProposal?.question ?? null }
          : null,
      });
    } catch (err) {
      if (!(err instanceof MediaError)) throw err;
      log.warn({ messageId, kind: err.kind }, 'attachment could not be read for the model');
      await inbox.reply(scope, FAILED_REPLY, null);
      await inbox.finish(scope, messageId, 'failed');
      return 'failed';
    }

    // Images (and scanned PDF pages) go to the vision model; text alone to the text model.
    const llm = input.images.length > 0 ? opts.visionLlm : opts.llm;
    if (!llm) {
      log.warn({ messageId }, 'no model configured; message saved unprocessed');
      await inbox.reply(scope, UNAVAILABLE_REPLY, null);
      await inbox.finish(scope, messageId, 'failed');
      return 'unavailable';
    }
    if (await opts.budget.isExhausted(now())) {
      await inbox.reply(scope, BUDGET_REPLY, null);
      await inbox.finish(scope, messageId, 'limited');
      return 'budget';
    }

    const extraction = await extract(scope, llm, messageId, input);
    const note = input.skippedPages > 0 ? skippedPagesNote(input.skippedPages) : '';
    if (extraction && 'limited' in extraction) {
      const max = extraction.limited === 'daily' ? opts.limits.daily : opts.limits.weekly;
      await inbox.reply(scope, limitReply(extraction.limited, max, extraction.resetsAt), null);
      await inbox.finish(scope, messageId, 'limited');
      return 'limited';
    }
    if (!extraction) {
      await inbox.reply(scope, FAILED_REPLY, null);
      await inbox.finish(scope, messageId, 'failed');
      return 'failed';
    }
    const draft = buildProposalDraft(extraction, message.createdAt);
    if (draft.kind === 'not_task') {
      await inbox.reply(scope, NOT_TASK_REPLY + note, null);
      await inbox.finish(scope, messageId, 'processed');
      return 'not_task';
    }
    const proposal = await opts.tasks.createProposal(scope, {
      messageId,
      draft,
      supersedes: question && extraction.answers_previous ? question.proposalId : null,
    });
    await inbox.reply(scope, proposalReply(proposal) + note, proposal.id);
    await inbox.finish(scope, messageId, 'processed');
    return 'proposal';
  }

  return {
    async process(scope, messageId) {
      if (!(await inbox.claim(scope, messageId))) return 'skipped';
      try {
        return await processClaimed(scope, messageId);
      } catch (err) {
        // Infrastructure failure: tell the student and leave the message reprocessable.
        // Driver errors quote query parameters, which can include message text: log only the kind.
        const code = (err as { cause?: { code?: string } }).cause?.code;
        log.error({ messageId, errName: (err as Error).name, pgCode: code }, 'understanding failed');
        await inbox.reply(scope, FAILED_REPLY, null).catch(() => undefined);
        await inbox.finish(scope, messageId, 'failed').catch(() => undefined);
        return 'failed';
      }
    },
  };
}
