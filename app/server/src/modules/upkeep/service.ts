import {
  formatShanghai,
  INDEX_LINES_IN_PROMPT,
  type MessageView,
  markExpired,
  memoryLogLine,
  pageIndexBody,
  pagePath,
  pagesNamedIn,
  shanghaiDate,
  shanghaiIso,
  upkeepChanges,
  upkeepReplySchema,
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
import { UPKEEP_SYSTEM_PROMPT, upkeepUserText } from './prompts.ts';

/**
 * The upkeep pass (ADR 0046): when a conversation of a listed person has gone quiet, one bounded
 * model call reads it with MEMORY.md, AGENTS.md and today's trail, and returns a few one-line
 * changes, applied through the same door as `remember` and written to the trail with their
 * reasons. Logs hold ids and counts only, never text.
 */
export interface Upkeep {
  /** Worker, every 10 minutes: a pass for every listed person whose conversation went quiet. */
  tick(): Promise<{ passes: number }>;
  /** One person (tests call it with a fixed time). */
  tickFor(scope: UserScope): Promise<UpkeepResult>;
}

export type UpkeepResult =
  | { readonly kind: 'not_due' }
  | { readonly kind: 'skipped'; readonly reason: 'budget' | 'no_model' | 'unusable' }
  | { readonly kind: 'done'; readonly changed: number };

const MIN = 60_000;
/** A conversation counts as quiet after this. */
export const UPKEEP_QUIET_MS = 20 * MIN;
/** At most one pass an hour. */
export const UPKEEP_EVERY_MS = 60 * MIN;
const WINDOW_MS = 24 * 60 * MIN;
const TURNS = 40;
const MAX_OUTPUT_TOKENS = 1000;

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
    .slice(0, 300)}`;

export function createUpkeep(o: {
  readonly appDb: AppDb;
  readonly inbox: Pick<Inbox, 'conversation'>;
  readonly memory: Pick<
    Memory,
    'list' | 'log' | 'lastUpkeep' | 'upkeepDone' | 'remember' | 'pages' | 'daily'
  >;
  readonly llm: LlmClient | null;
  readonly budget: BudgetGuard;
  readonly pricing: ModelPricing;
  /** `PROACTIVE_USER_IDS`: nobody else gets a pass. */
  readonly userIds: ReadonlySet<string>;
  readonly log: Pick<Logger, 'info' | 'warn'>;
  readonly now?: () => Date;
}): Upkeep {
  const now = o.now ?? (() => new Date());

  /** One metered JSON call. Null when no usable reply came back. */
  async function call(scope: UserScope, llm: LlmClient, user: string) {
    try {
      const res = await llm.complete({
        system: UPKEEP_SYSTEM_PROMPT,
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
      const parsed = upkeepReplySchema.safeParse(parseJson(res.text));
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
      o.log.warn({ userId: scope.userId, errName: (err as Error).name }, 'upkeep model call failed');
      return null;
    }
  }

  async function tickFor(scope: UserScope): Promise<UpkeepResult> {
    if (!o.userIds.has(scope.userId)) return { kind: 'not_due' };
    const at = now();
    const last = await o.memory.lastUpkeep(scope);
    if (last && at.getTime() - last.getTime() < UPKEEP_EVERY_MS) return { kind: 'not_due' };
    const since = Math.max(last?.getTime() ?? 0, at.getTime() - WINDOW_MS);
    const turns = (await o.inbox.conversation(scope, 80)).filter(
      (m) => m.text && Date.parse(m.createdAt) > since,
    );
    // New signal: something the person said since the last pass; and the conversation is quiet.
    if (!turns.some((m) => m.direction === 'in')) return { kind: 'not_due' };
    const newest = Math.max(...turns.map((m) => Date.parse(m.createdAt)));
    if (at.getTime() - newest < UPKEEP_QUIET_MS) return { kind: 'not_due' };

    const done = async (r: UpkeepResult, note: string | null) => {
      await o.memory.upkeepDone(scope, note);
      o.log.info(
        { userId: scope.userId, result: r.kind, changed: r.kind === 'done' ? r.changed : 0 },
        'memory upkeep',
      );
      return r;
    };
    // Marked as a pass even when skipped, so a spent budget is not asked again every 10 minutes.
    if (!o.llm) return done({ kind: 'skipped', reason: 'no_model' }, '没有可用的模型，这次没整理。');
    if (await o.budget.isExhausted(at))
      return done({ kind: 'skipped', reason: 'budget' }, '今天的额度用完了，这次没整理。');

    const files = await o.memory.list(scope);
    // Muse 1.2: scoped lines past their last day are marked, so the pass removes them.
    const day = shanghaiDate(at);
    const body = (name: string) => markExpired(files.find((f) => f.name === name)?.body ?? '', day);
    const today = (await o.memory.log(scope, 1)).find((d) => d.day === day);
    const conversation = turns.slice(-TURNS).map(turnLine);
    const pages = await o.memory.pages(scope);
    const named = pagesNamedIn(pages, conversation.join('\n'));
    const user = upkeepUserText({
      nowIso: shanghaiIso(at),
      user: body('user'),
      memory: body('memory'),
      daily: await o.memory.daily(scope, day),
      pages: [
        pageIndexBody('person', pages, INDEX_LINES_IN_PROMPT),
        pageIndexBody('group', pages, INDEX_LINES_IN_PROMPT),
        ...named.map((p) => `### ${pagePath(p.kind, p.name)}\n${markExpired(p.body, day)}`),
      ].join('\n\n'),
      agents: body('agents'),
      trail: (today?.entries ?? []).map(memoryLogLine),
      conversation,
    });
    const reply = await call(scope, o.llm, user);
    if (!reply) return done({ kind: 'skipped', reason: 'unusable' }, '这次没整理出结果。');

    let changed = 0;
    // A relation is written only in words the person said in the conversation read (Muse 1.1).
    const said = turns.filter((m) => m.direction === 'in').map((m) => m.text);
    for (const c of upkeepChanges(reply)) {
      const r = await o.memory.remember(
        scope,
        {
          file: c.file,
          name: c.name,
          add: c.add,
          section: c.section,
          replace: c.replace,
          scope: c.scope,
          until: c.until,
        },
        { kind: 'upkeep', note: c.why, said },
      );
      if (r.kind === 'added' || r.kind === 'replaced' || r.kind === 'removed') changed++;
    }
    const note = reply.note?.trim() || null;
    return done(
      { kind: 'done', changed },
      changed ? `改了 ${changed} 条${note ? `：${note}` : ''}` : (note ?? '没有要改的'),
    );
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
          o.log.warn({ userId: id, errName: (err as Error).name }, 'memory upkeep failed');
        }
      }
      return { passes };
    },
  };
}
