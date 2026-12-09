import {
  ALWAYS_MEMORIES,
  backgroundItems,
  claimsSaved,
  EXPLAIN_NOTHING_REPLY,
  type Extraction,
  explainFallbackReply,
  extractionSchema,
  findTasksReply,
  goalProposalReply,
  itemBriefLine,
  LUCKIN_NO_PRODUCT_REPLY,
  LUCKIN_NO_STORE_REPLY,
  LUCKIN_NO_USUAL_REPLY,
  LUCKIN_NOT_ENABLED_REPLY,
  LUCKIN_UNAVAILABLE_REPLY,
  luckinPreviewReply,
  MEMORY_GET_MISSING_REPLY,
  NOT_SAVED_REPLY,
  normalizeGoalPlan,
  rememberReply,
  SEARCH_MEMORY_FAILED_REPLY,
  searchAnswerSchema,
  searchNothingReply,
  searchQuotedReply,
  searchResultSources,
  searchResultText,
  shanghaiIso,
  shanghaiWindows,
  TOOL_MEMORIES,
  unverifiedQuotes,
  WEATHER_CITY_UNKNOWN_REPLY,
  WEATHER_UNAVAILABLE_REPLY,
  WEB_ANSWER_FAILED_REPLY,
  WEB_SEARCH_NO_RESULT_REPLY,
  WEB_SEARCH_UNAVAILABLE_REPLY,
  type WebAnswer,
  type WriteItem,
  type WriteItemsArgs,
  weatherReply,
  webAnswerSchema,
  webSearchCapReply,
  webSearchReply,
  withoutSaveClaims,
} from '@pa/domain';
import type { Logger } from 'pino';
import type { AppDb } from '../../platform/db.ts';
import {
  estimateCostFen,
  type LlmClient,
  LlmError,
  type LlmRequest,
  type LlmResponse,
  type ModelPricing,
} from '../../platform/llm.ts';
import type { BudgetGuard } from '../../platform/llm-budget.ts';
import { MediaError } from '../../platform/media.ts';
import type { UserScope } from '../../platform/scope.ts';
import {
  finishModelCall,
  recordToolCall,
  reserveModelCall,
  toolCallsSince,
  type UsageLimits,
} from '../../platform/usage.ts';
import type { Agent } from '../agent/index.ts';
import type { Inbox } from '../inbox/index.ts';
import type { Luckin } from '../luckin/index.ts';
import type { Memory } from '../memory/index.ts';
import type { Reminders } from '../reminders/index.ts';
import type { Tasks } from '../tasks/index.ts';
import type { Weather } from '../weather/index.ts';
import type { WebSearch } from '../websearch/index.ts';
import { DOCUMENT_FAILED_REPLY, type DocumentWriter, documentReply } from './document.ts';
import { buildModelInput, type ModelInput } from './input.ts';
import { EXTRACTION_SYSTEM_PROMPT, extractionUserPrompt, parseJsonReply } from './prompt.ts';
import type { Recall } from './recall.ts';
import {
  BUDGET_REPLY,
  FAILED_REPLY,
  GOAL_UNUSABLE_REPLY,
  limitReply,
  NOT_TASK_REPLY,
  skippedPagesNote,
  UNAVAILABLE_REPLY,
} from './replies.ts';
import {
  chatToolsFor,
  EXPLAIN_ANSWER_SYSTEM_PROMPT,
  itemNumberLine,
  parseToolsReplies,
  type RecentTurn,
  SEARCH_ANSWER_SYSTEM_PROMPT,
  searchAnswerUserPrompt,
  type ToolsOutcome,
  toolArgumentKeys,
  toolArgumentShape,
  toolsUserPrompt,
  WEB_ANSWER_SYSTEM_PROMPT,
  webAnswerUserPrompt,
} from './tools.ts';
import { applyWriteItems, type NumberedItem } from './write-items.ts';

/** Context for typed messages: the last few turns of the last two hours (goal questions and answers). */
const RECENT_TURNS = 6;
/** Messages looked at for the student's own words (a relation, Muse 1.1). */
const RECENT_WORDS_TURNS = 30;
const RECENT_WINDOW_MS = 2 * 3_600_000;
/** Saved items of the recent conversation the model sees, numbered, and can change (N17). */
const LISTED_ITEMS = 20;

/** An extraction (files, or the B17 fallback) as one new entry of `write_items`: one door. */
function itemFromExtraction(x: Extraction): WriteItem {
  return {
    kind: x.kind,
    type: x.type,
    title: x.title,
    due_at: x.due_at,
    start_at: x.start_at,
    location: x.location,
    requirements: x.requirements,
    confidence: x.confidence,
    question: x.question,
  };
}

export interface UnderstandingOptions {
  readonly appDb: AppDb;
  readonly inbox: Inbox;
  readonly tasks: Tasks;
  /** The student's default alert, changed in chat through `write_items` (ADR 0035 round 2). */
  readonly reminders?: Pick<Reminders, 'setSettings' | 'hasDevice'> | null;
  /** Real-time weather for the `get_weather` tool; null disables the tool's answer. */
  readonly weather: Weather | null;
  /** Live web search for the `web_search` tool (N15); null means the tool is not offered. */
  readonly webSearch: WebSearch | null;
  /** Guests (ADR 0038) get no web search and no documents. Absent = nobody is a guest. */
  readonly isGuest?: (scope: UserScope) => Promise<boolean>;
  /** Searches per student per day (Asia/Shanghai) and the estimated fee per search. */
  readonly webSearchDailyLimit: number;
  readonly webSearchCostFen: number;
  /** Luckin ordering (LK01); offered only to the students it is enabled for. */
  readonly luckin: Luckin | null;
  /** Memory files; the ones matched to the offered tools are added to the prompt (LK01-E03). */
  readonly memory: Memory | null;
  /** search_memory (ADR 0048); null means the tool is not offered. */
  readonly recall?: Recall | null;
  /** null when no model key is configured. */
  readonly llm: LlmClient | null;
  /** Vision model for messages with images or scanned PDF pages. */
  readonly visionLlm: LlmClient | null;
  readonly budget: BudgetGuard;
  readonly limits: UsageLimits;
  readonly pricing: ModelPricing;
  readonly maxOutputTokens: number;
  /**
   * Agent runtime (ADR 0028) for typed messages; null keeps the one-call chat for everyone.
   * Only the students in `agentUserIds` get it.
   */
  readonly agent?: Pick<Agent, 'startForMessage'> | null;
  readonly agentUserIds?: ReadonlySet<string>;
  /** Libraries documents (write_document); null means the tool is not offered. */
  readonly documents?: DocumentWriter | null;
  /**
   * Students who get their open items as background (the read path, docs/design/agent/memory.md;
   * `PROACTIVE_USER_IDS`). The memory document and `remember` are for everyone (ADR 0043).
   */
  readonly rememberUserIds?: ReadonlySet<string>;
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
  | 'answer'
  /** Items were saved or changed (N17). */
  | 'written'
  /** A document was written and saved to the Libraries tab. */
  | 'document'
  /** Handed to the agent runtime, which replies and finishes the message when its run ends. */
  | 'agent';

type Limited = { readonly limited: 'daily' | 'weekly'; readonly resetsAt: Date };
/** What one reply did so far: whether it had a remember step, and whether one saved. */
interface TurnState {
  readonly remembered: boolean;
  saved: boolean;
}

export interface Understanding {
  /** Idempotent: only a message in `received` is processed. */
  process(scope: UserScope, messageId: string): Promise<ProcessOutcome>;
}

/** Calls the model at most twice (one retry, ADR 0014) and validates the answer. */
const MAX_ATTEMPTS = 2;

/** `write_items` was chosen but its arguments could not be used (B17); see `chooseTool`. */
const TASK_ARGS_UNUSABLE = { kind: 'task_args_unusable' } as const;

export function createUnderstanding(opts: UnderstandingOptions): Understanding {
  const now = opts.now ?? (() => new Date());
  const { inbox, log } = opts;

  /**
   * One metered model call with at most one retry (ADR 0014). `parse` returns null for a reply
   * that cannot be used, which counts as a failed attempt.
   */
  async function callModel<T>(
    scope: UserScope,
    llm: LlmClient,
    messageId: string,
    req: Omit<LlmRequest, 'maxOutputTokens'>,
    parse: (res: LlmResponse) => T | null,
  ): Promise<T | Limited | null> {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const r = await reserveModelCall(scope, opts.appDb, {
        messageId,
        model: llm.model,
        limits: opts.limits,
        now: now(),
      });
      if (!r.ok) return { limited: r.limit, resetsAt: r.resetsAt };
      try {
        const res = await llm.complete({ ...req, maxOutputTokens: opts.maxOutputTokens });
        await finishModelCall(scope, opts.appDb, r.usageId, {
          images: req.images?.length ?? 0,
          status: 'ok',
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          costFen: estimateCostFen(opts.pricing, res.inputTokens, res.outputTokens),
        });
        const parsed = parse(res);
        if (parsed) return parsed;
        // Shape only, never content: which tool, whether there were words, how long the reply was.
        log.warn(
          {
            messageId,
            attempt,
            tool: res.toolCalls?.[0]?.name ?? null,
            argKeys: toolArgumentKeys(res.toolCalls?.[0]?.arguments),
            argShape: toolArgumentShape(res.toolCalls?.[0]?.arguments),
            hasText: res.text.trim().length > 0,
            outputTokens: res.outputTokens,
          },
          'model reply was not usable',
        );
      } catch (err) {
        await finishModelCall(scope, opts.appDb, r.usageId, {
          images: req.images?.length ?? 0,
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

  const extract = (scope: UserScope, llm: LlmClient, messageId: string, input: ModelInput) =>
    callModel<Extraction>(
      scope,
      llm,
      messageId,
      { system: EXTRACTION_SYSTEM_PROMPT, user: input.user, images: input.images },
      (res) => {
        const parsed = extractionSchema.safeParse(parseJsonReply(res.text));
        return parsed.success ? parsed.data : null;
      },
    );

  /**
   * The message with its time, the last few turns and the items those turns saved, numbered
   * (N17: an edit names the item by this number), each inside its own block.
   */
  const typedContext = async (
    scope: UserScope,
    messageId: string,
    text: string,
    at: Date,
  ): Promise<{ user: string; items: NumberedItem[] }> => {
    const turns = (await inbox.conversation(scope, RECENT_TURNS + 1))
      .filter((m) => m.id !== messageId && at.getTime() - Date.parse(m.createdAt) < RECENT_WINDOW_MS)
      .filter((m) => Date.parse(m.createdAt) <= at.getTime())
      .slice(-RECENT_TURNS);
    const recent: RecentTurn[] = turns
      .filter((m) => m.text)
      .map((m) => ({ from: m.direction === 'in' ? 'student' : 'assistant', text: m.text }));
    const ids = [
      ...new Set(
        turns.flatMap((m) => (m.items ? [...m.items.added, ...m.items.changed].map((x) => x.id) : [])),
      ),
    ];
    const open = (await opts.tasks.byIds(scope, ids)).filter((t) =>
      ['planned', 'in_progress', 'follow_up'].includes(t.state),
    );
    const items = open.slice(-LISTED_ITEMS).map((task, i) => ({ n: i + 1, task }));
    const lines = items.map((x) => itemNumberLine(x.n, x.task, (d) => shanghaiIso(d)));
    // Read path v1: every other open item, read-only, so a question without context can be
    // answered from what the app already knows. Fixed rule, no search (memory.md, "Read path").
    const background = opts.rememberUserIds?.has(scope.userId)
      ? backgroundItems(await opts.tasks.list(scope, true), at, new Set(items.map((x) => x.task.id))).map(
          (t) => itemBriefLine(t, at),
        )
      : [];
    return {
      user: toolsUserPrompt({ text, timeIso: shanghaiIso(at), recent, items: lines, background }),
      items,
    };
  };

  /** Typed messages: the model may call a tool (docs/design/agent/tools.md). */
  const chooseTool = async (
    scope: UserScope,
    llm: LlmClient,
    messageId: string,
    user: string,
    search = true,
  ) => {
    const luckin = opts.luckin?.enabledFor(scope) ?? false;
    // ADR 0043: every student has the memory document and remember; the read path stays on the list.
    const remember = Boolean(opts.memory);
    const background = opts.rememberUserIds?.has(scope.userId) ?? false;
    // Memory files are matched to the tools on offer by fixed rules (TOOL_MEMORIES), not by search.
    const memoryNames = [...ALWAYS_MEMORIES, ...(luckin ? (TOOL_MEMORIES.order_luckin ?? []) : [])];
    // The pages of people named in the message or the recent conversation come with it (ADR 0048).
    const memoryContext = opts.memory ? await opts.memory.contextFor(scope, memoryNames, user) : '';
    const selfContext = opts.memory ? (await opts.memory.self(scope)).context : '';
    const guest = (await opts.isGuest?.(scope)) ?? false;
    const { tools, system } = chatToolsFor({
      luckin,
      webSearch: opts.webSearch !== null && !guest,
      documents: Boolean(opts.documents) && !guest,
      remember,
      search: Boolean(opts.recall) && search,
      background,
      memoryContext,
      selfContext,
    });
    return callModel<ToolsOutcome[] | typeof TASK_ARGS_UNUSABLE>(
      scope,
      llm,
      messageId,
      { system, user, tools },
      (res) => {
        const parsed = parseToolsReplies(res);
        if (parsed || res.toolCalls?.length !== 1 || res.toolCalls[0]?.name !== 'write_items') return parsed;
        // B17: the model chose the right tool but its arguments cannot be used. Asking again
        // gives the same reply (temperature 0), so stop here and extract in JSON mode instead.
        const raw = res.toolCalls[0]?.arguments;
        log.warn(
          {
            messageId,
            tool: 'write_items',
            argKeys: toolArgumentKeys(raw),
            argShape: toolArgumentShape(raw),
            outputTokens: res.outputTokens,
          },
          'task arguments were not usable; extracting in JSON mode',
        );
        return TASK_ARGS_UNUSABLE;
      },
    );
  };

  /** The typed message as a notice, through the JSON-mode extraction call (B17 fallback). */
  const extractTyped = (scope: UserScope, llm: LlmClient, messageId: string, text: string, at: Date) =>
    extract(scope, llm, messageId, {
      user: extractionUserPrompt({ text, receivedAt: at }),
      images: [],
      skippedPages: 0,
      kinds: new Set(),
    });

  async function limitedOutcome(scope: UserScope, messageId: string, l: Limited): Promise<ProcessOutcome> {
    const max = l.limited === 'daily' ? opts.limits.daily : opts.limits.weekly;
    await inbox.reply(scope, limitReply(l.limited, max, l.resetsAt), null);
    await inbox.finish(scope, messageId, 'limited');
    return 'limited';
  }

  /**
   * The one write tool (ADR 0039): items with their time are saved at once, through the same door
   * as the form; the reply shows the saved days. Replies; does not finish the message.
   */
  async function writeItems(
    scope: UserScope,
    messageId: string,
    at: Date,
    args: WriteItemsArgs,
    items: readonly NumberedItem[],
  ): Promise<ProcessOutcome> {
    const r = await applyWriteItems(
      { tasks: opts.tasks, inbox, reminders: opts.reminders ?? null },
      scope,
      args,
      { messageId, messageTime: at, items },
    );
    if (!r.shown) {
      await inbox.reply(scope, r.notTask ? NOT_TASK_REPLY : FAILED_REPLY, null);
      return r.notTask ? 'not_task' : 'answer';
    }
    return r.written ? 'written' : 'answer';
  }

  async function processTyped(
    scope: UserScope,
    llm: LlmClient,
    messageId: string,
    text: string,
    at: Date,
  ): Promise<ProcessOutcome> {
    type Chosen = ToolsOutcome | { kind: 'extracted'; extraction: Extraction };
    let chosen: Chosen[] | Limited | null;
    const context = await typedContext(scope, messageId, text, at);
    let picked = await chooseTool(scope, llm, messageId, context.user);
    // ADR 0048: a search that finds nothing is no answer. When it was the reply's only call, the
    // model is asked once more without the tool, told the search came back empty, so a message
    // that told something new is remembered instead ("增肌目标改一下…").
    if (opts.recall && Array.isArray(picked) && picked.length === 1 && picked[0]?.kind === 'search_memory') {
      const found = await opts.recall.search(scope, picked[0].args, messageId);
      if (found.conversation.length === 0 && found.other.length === 0)
        picked = await chooseTool(
          scope,
          llm,
          messageId,
          `${context.user}\n\n(You searched the past conversation and memory for 「${picked[0].args.keywords.join('、')}」 and found nothing. Do not search again: answer this message, or remember what it tells you.)`,
          false,
        );
    }
    if (picked && 'kind' in picked && picked.kind === TASK_ARGS_UNUSABLE.kind) {
      const extraction = await extractTyped(scope, llm, messageId, text, at);
      chosen = extraction && !('limited' in extraction) ? [{ kind: 'extracted', extraction }] : extraction;
    } else {
      chosen = picked as ToolsOutcome[] | Limited | null;
    }
    if (chosen && 'limited' in chosen) return limitedOutcome(scope, messageId, chosen);
    if (!chosen || chosen.length === 0) {
      await inbox.reply(scope, FAILED_REPLY, null);
      await inbox.finish(scope, messageId, 'failed');
      return 'failed';
    }
    // Every request of the message is done, in order (chat round 2). Each step replies; the
    // message is finished once at the end, unless a step already finished it (a limit).
    let outcome: ProcessOutcome = 'answer';
    // Muse 1.3: memory is written before the answer, and the answer may say "saved" only after a
    // save succeeded; remember steps go first, then the rest in the model's order.
    const turn: TurnState = { remembered: chosen.some((c) => c.kind === 'remember'), saved: false };
    const steps = [
      ...chosen.filter((c) => c.kind === 'remember'),
      ...chosen.filter((c) => c.kind !== 'remember'),
    ];
    for (const step of steps) {
      const r = await runStep(scope, llm, messageId, text, at, step, context.items, turn);
      if (r === 'limited' || r === 'document') return r;
      if (r === 'written' || outcome === 'answer') outcome = r;
    }
    await inbox.finish(scope, messageId, 'processed');
    return outcome;
  }

  /** The student's own recent messages: a relation is written only in these words (Muse 1.1). */
  async function recentWords(scope: UserScope): Promise<string[]> {
    const turns = await inbox.conversation(scope, RECENT_WORDS_TURNS);
    return turns.filter((m) => m.direction === 'in' && m.text).map((m) => m.text);
  }

  /** One tool result of a typed message. Replies to the student; does not finish the message. */
  async function runStep(
    scope: UserScope,
    llm: LlmClient,
    messageId: string,
    text: string,
    at: Date,
    chosen: ToolsOutcome | { kind: 'extracted'; extraction: Extraction },
    items: readonly NumberedItem[],
    turn: TurnState = { remembered: false, saved: false },
  ): Promise<ProcessOutcome> {
    const answer = async (reply: string): Promise<ProcessOutcome> => {
      await inbox.reply(scope, reply, null);
      return 'answer';
    };
    switch (chosen.kind) {
      case 'words': {
        // Muse 1.3: no "记下了" unless a save in this reply succeeded.
        if (turn.saved || !claimsSaved(chosen.text)) return answer(chosen.text);
        const rest = withoutSaveClaims(chosen.text);
        if (rest) return answer(rest);
        return turn.remembered ? 'answer' : answer(NOT_SAVED_REPLY);
      }
      case 'write_items':
        return writeItems(scope, messageId, at, chosen.args, items);
      case 'find_my_tasks':
        // Read-only, the student's own tasks; the text comes from our data, not from the model.
        return answer(findTasksReply(chosen.args, await opts.tasks.list(scope, true), now()));
      case 'get_weather': {
        if (!opts.weather) return answer(WEATHER_UNAVAILABLE_REPLY);
        const w = await opts.weather.forecast(chosen.args.city, chosen.args.day, now());
        if (w.ok) return answer(weatherReply(w.value, chosen.args.day));
        return answer(w.error === 'city_unknown' ? WEATHER_CITY_UNKNOWN_REPLY : WEATHER_UNAVAILABLE_REPLY);
      }
      case 'web_search': {
        // Read-only. The answer is written by the model from the results; the sources under it
        // come from the results themselves.
        const search = opts.webSearch;
        if (!search) return answer(WEB_SEARCH_UNAVAILABLE_REPLY);
        const t = now();
        const used = await toolCallsSince(scope, opts.appDb, search.provider, shanghaiWindows(t).dayStart);
        if (used >= opts.webSearchDailyLimit) return answer(webSearchCapReply(opts.webSearchDailyLimit));
        const found = await search.search(chosen.args.query);
        await recordToolCall(scope, opts.appDb, {
          messageId,
          provider: search.provider,
          ok: found.ok && found.results.length > 0,
          costFen: opts.webSearchCostFen,
          now: t,
        });
        if (!found.ok) {
          log.warn({ messageId }, 'web search failed');
          return answer(WEB_SEARCH_UNAVAILABLE_REPLY);
        }
        if (found.results.length === 0) return answer(WEB_SEARCH_NO_RESULT_REPLY);
        const written = await callModel<WebAnswer>(
          scope,
          llm,
          messageId,
          {
            system: WEB_ANSWER_SYSTEM_PROMPT,
            user: webAnswerUserPrompt({
              question: text,
              query: chosen.args.query,
              timeIso: shanghaiIso(at),
              results: found.results,
            }),
          },
          (res) => {
            const parsed = webAnswerSchema.safeParse(parseJsonReply(res.text));
            return parsed.success ? parsed.data : null;
          },
        );
        if (written && 'limited' in written) return limitedOutcome(scope, messageId, written);
        if (!written) return answer(WEB_ANSWER_FAILED_REPLY);
        return answer(webSearchReply(written, found.results));
      }
      case 'order_luckin': {
        // Creates no order: saves Luckin's preview as a card the student confirms with one tap.
        if (!opts.luckin) return answer(LUCKIN_NOT_ENABLED_REPLY);
        const r = await opts.luckin.start(scope, messageId, chosen.args);
        if (r.kind === 'preview') return answer((r.note ?? '') + luckinPreviewReply(r.order.preview));
        if (r.kind === 'no_usual') return answer(LUCKIN_NO_USUAL_REPLY);
        return answer(
          r.kind === 'no_store'
            ? LUCKIN_NO_STORE_REPLY
            : r.kind === 'no_product'
              ? LUCKIN_NO_PRODUCT_REPLY
              : r.kind === 'not_enabled'
                ? LUCKIN_NOT_ENABLED_REPLY
                : LUCKIN_UNAVAILABLE_REPLY,
        );
      }
      case 'write_document': {
        // Saves the student's own document (Libraries); deletable, nothing outside the app changes.
        if (!opts.documents) return answer(DOCUMENT_FAILED_REPLY);
        const r = await opts.documents.write(scope, {
          messageId,
          args: chosen.args,
          at,
          timeIso: shanghaiIso(at),
        });
        if (r.kind === 'limited')
          return limitedOutcome(scope, messageId, { limited: r.limit, resetsAt: r.resetsAt });
        if (r.kind === 'failed') return answer(DOCUMENT_FAILED_REPLY);
        await inbox.reply(scope, documentReply(r.artifact.title, r.searched), null, r.artifact.id);
        await inbox.finish(scope, messageId, 'processed');
        return 'document';
      }
      case 'remember': {
        // ADR 0043: one line in the memory document, written by the server; the reply says what.
        if (!opts.memory) return 'answer';
        const said = [text, ...(await recentWords(scope))];
        const r = await opts.memory.remember(scope, chosen.args, { kind: 'chat', note: text, said });
        if (r.kind === 'added' || r.kind === 'replaced' || r.kind === 'removed') turn.saved = true;
        // A relation the student never said is dropped without a word (Muse 1.1).
        const line = rememberReply(r, r.file);
        return line ? answer(line) : 'answer';
      }
      case 'search_memory': {
        // ADR 0048: read only, the person's own data. A second call answers from the results,
        // quoting their words with the day; it never answers from memory alone.
        if (!opts.recall) return answer(SEARCH_MEMORY_FAILED_REPLY);
        const found = await opts.recall.search(scope, chosen.args, messageId);
        if (found.conversation.length === 0 && found.other.length === 0)
          return answer(searchNothingReply(chosen.args.keywords));
        const written = await callModel<{ answer: string }>(
          scope,
          llm,
          messageId,
          {
            system: SEARCH_ANSWER_SYSTEM_PROMPT,
            user: searchAnswerUserPrompt({
              question: text,
              timeIso: shanghaiIso(at),
              results: searchResultText(found),
            }),
          },
          (res) => {
            const parsed = searchAnswerSchema.safeParse(parseJsonReply(res.text));
            return parsed.success ? parsed.data : null;
          },
        );
        if (written && 'limited' in written) return limitedOutcome(scope, messageId, written);
        if (!written) return answer(SEARCH_MEMORY_FAILED_REPLY);
        // Muse P3: every quote must be word for word in the results; otherwise the hits are shown
        // as they are instead of the written answer.
        const off = unverifiedQuotes(written.answer, [...searchResultSources(found), text]);
        if (off.length) {
          log.warn({ messageId, quotes: off.length }, 'search answer quoted words not in the results');
          return answer(searchQuotedReply(found));
        }
        return answer(written.answer);
      }
      case 'memory_explain':
      case 'memory_get': {
        // ADR 0051: read only, the person's own memory. A second call answers from what was found,
        // quoting their words with the day; a quote not in it falls back to what was found.
        if (!opts.memory) return answer(SEARCH_MEMORY_FAILED_REPLY);
        const got =
          chosen.kind === 'memory_explain'
            ? await opts.memory.explain(scope, chosen.args)
            : await opts.memory.get(scope, chosen.args);
        if (!got)
          return answer(chosen.kind === 'memory_explain' ? EXPLAIN_NOTHING_REPLY : MEMORY_GET_MISSING_REPLY);
        const found = typeof got === 'string' ? got : got.text;
        const written = await callModel<{ answer: string }>(
          scope,
          llm,
          messageId,
          {
            system: EXPLAIN_ANSWER_SYSTEM_PROMPT,
            user: searchAnswerUserPrompt({
              question: text,
              timeIso: shanghaiIso(at),
              results: `<found>\n${found}\n</found>`,
            }),
          },
          (res) => {
            const parsed = searchAnswerSchema.safeParse(parseJsonReply(res.text));
            return parsed.success ? parsed.data : null;
          },
        );
        if (written && 'limited' in written) return limitedOutcome(scope, messageId, written);
        // memory_get's numbered lines are plain enough to show as they are.
        const fallback = typeof got === 'string' ? got : explainFallbackReply(got);
        if (!written) return answer(fallback);
        const off = unverifiedQuotes(written.answer, [found, text]);
        if (off.length) {
          log.warn({ messageId, quotes: off }, 'explain answer quoted words not in what was found');
          return answer(fallback);
        }
        return answer(written.answer);
      }
      case 'propose_goal': {
        // Creates no task: saves the plan as a card the student confirms (ADR 0024).
        const plan = normalizeGoalPlan(chosen.args, at);
        if (!plan) return answer(GOAL_UNUSABLE_REPLY);
        await opts.tasks.createGoalProposal(scope, { messageId, plan });
        return answer(goalProposalReply(plan));
      }
      case 'extracted': {
        if (!chosen.extraction.is_task) return answer(NOT_TASK_REPLY);
        return writeItems(scope, messageId, at, { items: [itemFromExtraction(chosen.extraction)] }, items);
      }
    }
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
    let hasFiles = false;
    try {
      const files = await inbox.messageAttachments(scope, messageId);
      hasFiles = files.length > 0;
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

    // Typed text may be a question, a weather lookup, a task, or an answer to a card's question:
    // the model picks the tools and sees the waiting cards (chat round 2). Files keep the
    // notice-extraction path.
    if (!hasFiles) {
      if (opts.agent && opts.agentUserIds?.has(scope.userId)) {
        // The run replies and finishes the message itself; here we only start it.
        await opts.agent.startForMessage(scope, {
          messageId,
          input: (await typedContext(scope, messageId, message.text, message.createdAt)).user,
        });
        return 'agent';
      }
      return processTyped(scope, llm, messageId, message.text, message.createdAt);
    }

    const extraction = await extract(scope, llm, messageId, input);
    const note = input.skippedPages > 0 ? skippedPagesNote(input.skippedPages) : '';
    if (extraction && 'limited' in extraction) return limitedOutcome(scope, messageId, extraction);
    if (!extraction) {
      await inbox.reply(scope, FAILED_REPLY, null);
      await inbox.finish(scope, messageId, 'failed');
      return 'failed';
    }
    if (!extraction.is_task) {
      await inbox.reply(scope, NOT_TASK_REPLY + note, null);
      await inbox.finish(scope, messageId, 'processed');
      return 'not_task';
    }
    // A notice in a file goes through the same door as typed items (ADR 0039).
    const outcome = await writeItems(
      scope,
      messageId,
      message.createdAt,
      { items: [itemFromExtraction(extraction)] },
      [],
    );
    if (note) await inbox.reply(scope, note.trim(), null);
    await inbox.finish(scope, messageId, 'processed');
    return outcome;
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
