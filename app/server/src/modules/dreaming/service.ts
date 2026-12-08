import {
  currentLines,
  dreamReplySchema,
  formatShanghai,
  INDEX_LINES_IN_PROMPT,
  type MessageView,
  pageIndexBody,
  shanghaiDate,
} from '@pa/domain';
import type { Logger } from 'pino';
import type { AppDb } from '../../platform/db.ts';
import { estimateCostFen, type LlmClient, type ModelPricing } from '../../platform/llm.ts';
import type { BudgetGuard } from '../../platform/llm-budget.ts';
import type { UserScope } from '../../platform/scope.ts';
import { recordBackgroundCall } from '../../platform/usage.ts';
import { scopeForTrustedJob } from '../identity/index.ts';
import type { Inbox } from '../inbox/index.ts';
import type { Memory } from '../memory/index.ts';
import { DREAMING_SYSTEM_PROMPT, dreamingUserText } from './prompts.ts';

/**
 * Dreaming (ADR 0048): once a night, for a listed person who said something in the last day, one
 * metered model call reviews the day's conversation with what memory holds, and writes the
 * night's reflection (dreams/YYYY-MM-DD.md, its items as claims of kind reflections) and the new
 * synthesis (ALIGNMENT_SYNTHESIS.md), which goes with every message after. Logs hold ids and
 * counts only, never text. No chat message.
 */
export interface Dreaming {
  /** Worker, nightly: a pass for every listed person who talked today. */
  tick(): Promise<{ passes: number }>;
  /** One person (tests call it with a fixed time). */
  tickFor(scope: UserScope): Promise<DreamingResult>;
}

export type DreamingResult =
  | { readonly kind: 'not_due' }
  | { readonly kind: 'skipped'; readonly reason: 'budget' | 'no_model' | 'unusable' }
  | { readonly kind: 'done'; readonly day: string; readonly items: number; readonly synthesis: boolean };

const HOUR = 3_600_000;
const WINDOW_MS = 24 * HOUR;
/** At most one pass in this time, so a retried job does not dream twice. */
const EVERY_MS = 20 * HOUR;
const TURNS = 60;
const MAX_OUTPUT_TOKENS = 1800;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const a = text.indexOf('{');
    const b = text.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    try {
      return JSON.parse(text.slice(a, b + 1));
    } catch {
      return null;
    }
  }
}

const turnLine = (m: MessageView) =>
  `${formatShanghai(new Date(m.createdAt))} ${m.direction === 'in' ? '学生' : '助手'}: ${m.text
    .replace(/\s+/g, ' ')
    .slice(0, 400)}`;

export function createDreaming(o: {
  readonly appDb: AppDb;
  readonly inbox: Pick<Inbox, 'conversation'>;
  readonly memory: Pick<
    Memory,
    'list' | 'pages' | 'alignment' | 'dreams' | 'lastDream' | 'saveDream' | 'daily'
  >;
  readonly llm: LlmClient | null;
  readonly budget: BudgetGuard;
  readonly pricing: ModelPricing;
  /** `PROACTIVE_USER_IDS`: nobody else dreams. */
  readonly userIds: ReadonlySet<string>;
  readonly log: Pick<Logger, 'info' | 'warn'>;
  readonly now?: () => Date;
}): Dreaming {
  const now = o.now ?? (() => new Date());

  async function call(scope: UserScope, llm: LlmClient, user: string) {
    try {
      const res = await llm.complete({
        system: DREAMING_SYSTEM_PROMPT,
        user,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        output: 'json',
      });
      await recordBackgroundCall(scope, o.appDb, {
        model: llm.model,
        ok: true,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        costFen: estimateCostFen(o.pricing, res.inputTokens, res.outputTokens),
        now: now(),
      });
      const parsed = dreamReplySchema.safeParse(parseJson(res.text));
      return parsed.success ? parsed.data : null;
    } catch (err) {
      await recordBackgroundCall(scope, o.appDb, {
        model: llm.model,
        ok: false,
        inputTokens: 0,
        outputTokens: 0,
        costFen: 0,
        now: now(),
      });
      o.log.warn({ userId: scope.userId, errName: (err as Error).name }, 'dreaming model call failed');
      return null;
    }
  }

  async function tickFor(scope: UserScope): Promise<DreamingResult> {
    if (!o.userIds.has(scope.userId)) return { kind: 'not_due' };
    const at = now();
    const last = await o.memory.lastDream(scope);
    if (last && at.getTime() - last.getTime() < EVERY_MS) return { kind: 'not_due' };
    const turns = (await o.inbox.conversation(scope, 120)).filter(
      (m) => m.text && at.getTime() - Date.parse(m.createdAt) < WINDOW_MS,
    );
    if (!turns.some((m) => m.direction === 'in')) return { kind: 'not_due' };
    if (!o.llm) return { kind: 'skipped', reason: 'no_model' };
    if (await o.budget.isExhausted(at)) return { kind: 'skipped', reason: 'budget' };

    // The working day runs 04:00 to 04:00, so a pass at 03:40 reviews the day that is ending.
    const day = shanghaiDate(new Date(at.getTime() - 4 * HOUR));
    const files = await o.memory.list(scope);
    const body = (name: string) =>
      currentLines(files.find((f) => f.name === name)?.body ?? '', shanghaiDate(at));
    const pages = await o.memory.pages(scope);
    const user = dreamingUserText({
      day,
      user: body('user'),
      memory: body('memory'),
      daily: await o.memory.daily(scope, day),
      agents: body('agents'),
      people: [
        pageIndexBody('person', pages, INDEX_LINES_IN_PROMPT),
        pageIndexBody('group', pages, INDEX_LINES_IN_PROMPT),
      ].join('\n\n'),
      synthesis: await o.memory.alignment(scope),
      reflections: (await o.memory.dreams(scope, 3)).map((d) => d.body),
      conversation: turns.slice(-TURNS).map(turnLine),
    });
    const reply = await call(scope, o.llm, user);
    if (!reply) return { kind: 'skipped', reason: 'unusable' };
    await o.memory.saveDream(scope, day, reply);
    const items =
      reply.worked.length + reply.ruptured.length + reply.repairs.length + (reply.becoming ? 1 : 0);
    o.log.info({ userId: scope.userId, items, synthesis: reply.synthesis !== null }, 'memory dreaming');
    return { kind: 'done', day, items, synthesis: reply.synthesis !== null };
  }

  return {
    tickFor,
    async tick() {
      let passes = 0;
      for (const id of o.userIds) {
        try {
          const r = await tickFor(scopeForTrustedJob(id));
          if (r.kind !== 'not_due') passes++;
        } catch (err) {
          o.log.warn({ userId: id, errName: (err as Error).name }, 'memory dreaming failed');
        }
      }
      return { passes };
    },
  };
}
