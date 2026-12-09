import {
  CLAIMS_IN_UPKEEP,
  type ClaimSpeaker,
  citation,
  claimHex,
  dailyPath,
  formatShanghai,
  INDEX_LINES_IN_PROMPT,
  isUuid,
  MEMORY_PATHS,
  type MessageView,
  markExpired,
  memoryLogLine,
  pageIndexBody,
  pagePath,
  pagesNamedIn,
  parseClaimId,
  shanghaiDate,
  shanghaiIso,
  upkeepChanges,
  upkeepReplySchema,
  validateExtraction,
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
// ADR 0051: claims come back with the changes (at most 20, each with a quote and evidence).
const MAX_OUTPUT_TOKENS = 2500;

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
  `[message:${m.id}] ${formatShanghai(new Date(m.createdAt))} ${m.direction === 'in' ? '学生' : '助手'}: ${m.text
    .replace(/\s+/g, ' ')
    .slice(0, 300)}`;

/** A file as upkeep reads it: every line numbered as its citation counts it (ADR 0051). */
const numbered = (body: string) =>
  body.trim() === ''
    ? ''
    : body
        .split('\n')
        .map((l, i) => `[L${i + 1}] ${l}`)
        .join('\n');

/** Message ids the reply's claims cite, as written (objects or `message:<id>`). */
function citedMessageIds(items: readonly unknown[]): string[] {
  const out = new Set<string>();
  for (const it of items) {
    const ev = (it as { evidence?: unknown })?.evidence;
    if (!Array.isArray(ev)) continue;
    for (const e of ev) {
      const id =
        typeof e === 'string'
          ? /^message:\s*(\S+)$/.exec(e.trim())?.[1]
          : (e as { type?: unknown; id?: unknown })?.type === 'message'
            ? String((e as { id: unknown }).id)
            : undefined;
      if (id) out.add(id);
    }
  }
  return [...out];
}

export function createUpkeep(o: {
  readonly appDb: AppDb;
  readonly inbox: Pick<Inbox, 'conversation' | 'get'>;
  readonly memory: Pick<
    Memory,
    | 'list'
    | 'log'
    | 'lastUpkeep'
    | 'upkeepDone'
    | 'remember'
    | 'pages'
    | 'daily'
    | 'startRun'
    | 'finishRun'
    | 'applyClaims'
    | 'activeClaims'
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

    // ADR 0051: every pass is a run, with what it did and what the server refused.
    const runId = await o.memory.startRun(scope, 'quiet');
    const counts: Record<string, number> = {};
    let dropped: readonly unknown[] = [];
    const done = async (r: UpkeepResult, note: string | null) => {
      await o.memory.finishRun(scope, runId, {
        status:
          r.kind !== 'skipped'
            ? 'ok'
            : r.reason === 'budget'
              ? 'skipped_budget'
              : r.reason === 'no_model'
                ? 'skipped_no_model'
                : 'failed',
        counts,
        dropped,
        error: r.kind === 'skipped' && r.reason === 'unusable' ? 'unusable reply' : null,
      });
      await o.memory.upkeepDone(scope, note);
      o.log.info(
        {
          userId: scope.userId,
          runId,
          result: r.kind,
          changed: r.kind === 'done' ? r.changed : 0,
          claims: counts.claimsAdded ?? 0,
          dropped: dropped.length,
        },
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
    const raw = (name: 'memory' | 'user' | 'agents') => files.find((f) => f.name === name)?.body ?? '';
    const body = (name: 'memory' | 'user' | 'agents') => numbered(markExpired(raw(name), day));
    const note = await o.memory.daily(scope, day);
    // File lines as sent, by citation: what a claim's line evidence may point at.
    const lines = new Map<string, string>();
    const keep = (path: string, text: string) =>
      text.split('\n').forEach((l, i) => {
        if (l.trim()) lines.set(citation(path, i + 1), l);
      });
    keep(dailyPath(day), note);
    for (const n of ['memory', 'user', 'agents'] as const) keep(MEMORY_PATHS[n], raw(n));
    const today = (await o.memory.log(scope, 1)).find((d) => d.day === day);
    const recent = turns.slice(-TURNS);
    const conversation = recent.map(turnLine);
    const pages = await o.memory.pages(scope);
    const named = pagesNamedIn(pages, conversation.join('\n'));
    const newWords = recent
      .filter((m) => m.direction === 'in')
      .map((m) => m.text)
      .join('\n');
    const active = await o.memory.activeClaims(scope, newWords, CLAIMS_IN_UPKEEP);
    const user = upkeepUserText({
      nowIso: shanghaiIso(at),
      user: body('user'),
      memory: body('memory'),
      daily: numbered(note),
      pages: [
        pageIndexBody('person', pages, INDEX_LINES_IN_PROMPT),
        pageIndexBody('group', pages, INDEX_LINES_IN_PROMPT),
        ...named.map((p) => `### ${pagePath(p.kind, p.name)}\n${markExpired(p.body, day)}`),
      ].join('\n\n'),
      agents: body('agents'),
      trail: (today?.entries ?? []).map(memoryLogLine),
      conversation,
      claims: active.map(
        (c) =>
          `- ${claimHex(c.id)} [${c.kind}|${c.salience ?? 'medium'}] ${c.text}（${shanghaiDate(new Date(c.firstSeen))}）`,
      ),
    });
    const reply = await call(scope, o.llm, user);
    if (!reply) return done({ kind: 'skipped', reason: 'unusable' }, '这次没整理出结果。');

    // ADR 0051: every claim item is checked by the server before anything is written. Evidence may
    // cite only this person's messages: those read here, or others found under their scope.
    const messages = new Map<string, { speaker: ClaimSpeaker; text: string }>();
    for (const m of turns)
      messages.set(m.id, { speaker: m.direction === 'in' ? 'user' : 'assistant', text: m.text });
    for (const id of citedMessageIds(reply.claims)) {
      if (messages.has(id) || !isUuid(id)) continue;
      const m = await o.inbox.get(scope, id);
      if (m) messages.set(m.id, { speaker: m.direction === 'in' ? 'user' : 'assistant', text: m.text });
    }
    const said = turns.filter((m) => m.direction === 'in').map((m) => m.text);
    const checked = validateExtraction(reply.claims, {
      messages,
      lines,
      active: new Set(active.map((c) => c.id)),
      said,
      today: day,
    });
    dropped = checked.dropped;
    const applied = await o.memory.applyClaims(scope, runId, checked.ops);
    counts.claimsAdded = applied.added;
    counts.claimsReinforced = applied.reinforced;
    counts.claimsSuperseded = applied.superseded;

    let changed = 0;
    counts.linesAdded = 0;
    counts.linesChanged = 0;
    counts.linesDemoted = 0;
    const known = new Set([...active.map((c) => c.id), ...applied.ids.values()]);
    // A relation is written only in words the person said in the conversation read (Muse 1.1).
    for (const c of upkeepChanges(reply)) {
      const claimId =
        typeof c.claim === 'number'
          ? (applied.ids.get(c.claim) ?? null)
          : ((id) => (id && known.has(id) ? id : null))(parseClaimId(c.claim));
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
        { kind: 'upkeep', note: c.why, said, claimId },
      );
      if (r.kind === 'added') counts.linesAdded++;
      if (r.kind === 'replaced' || r.kind === 'removed') counts.linesChanged++;
      if (r.kind === 'added' || r.kind === 'replaced' || r.kind === 'removed') changed++;
    }
    const summary = reply.note?.trim() || null;
    const learned = applied.added + applied.superseded;
    const parts = [
      changed ? `改了 ${changed} 条` : null,
      learned ? `核实了 ${learned} 条` : null,
      applied.reinforced ? `再次确认 ${applied.reinforced} 条` : null,
    ].filter(Boolean);
    return done(
      { kind: 'done', changed },
      parts.length ? `${parts.join('，')}${summary ? `：${summary}` : ''}` : (summary ?? '没有要改的'),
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
