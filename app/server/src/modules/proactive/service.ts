import { randomUUID } from 'node:crypto';
import {
  BLOCK_REASON_TEXT,
  dueLook,
  formatShanghai,
  gateReplySchema,
  handoffExpired,
  handoffMessageText,
  hardGate,
  hasNoEnd,
  kindOf,
  LOOK_TIME_TEXT,
  MANUAL_DAILY,
  type MessageView,
  type ProactiveRunView,
  type ProactiveSettings,
  type ProactiveState,
  type ProactiveTrigger,
  prepareReplySchema,
  shanghaiIso,
  shanghaiWindows,
  type TaskView,
} from '@pa/domain';
import type { Logger } from 'pino';
import type { z } from 'zod';
import { type AppDb, type Tx, withUserScope } from '../../platform/db.ts';
import type { JobSender } from '../../platform/jobs.ts';
import { estimateCostFen, type LlmClient, type ModelPricing } from '../../platform/llm.ts';
import type { BudgetGuard } from '../../platform/llm-budget.ts';
import type { UserScope } from '../../platform/scope.ts';
import { recordBackgroundCall } from '../../platform/usage.ts';
import { scopeForTrustedJob } from '../identity/index.ts';
import type { Inbox } from '../inbox/index.ts';
import type { Memory } from '../memory/index.ts';
import type { Reminders } from '../reminders/index.ts';
import type { Tasks } from '../tasks/index.ts';
import {
  contextText,
  GATE_SYSTEM_PROMPT,
  gateUserText,
  type LookContext,
  PREPARE_SYSTEM_PROMPT,
} from './prompts.ts';
import * as repo from './repo.ts';

/**
 * The proactive loop (ADR 0041, docs/design/agent/proactive.md). Every 5 minutes the worker asks,
 * for each student on the list, whether a look is due; a due look is claimed (one per slot), goes
 * through the hard gates in code, then a prepare call and a gate call, and ends as one decision
 * row: send, skip, blocked or failed. Logs hold ids, triggers and codes only, never text.
 */
export interface Proactive {
  state(scope: UserScope): Promise<ProactiveState>;
  setSettings(scope: UserScope, s: ProactiveSettings): Promise<ProactiveState | 'not_enabled'>;
  /** 「现在回看一次」: claims a manual look and queues it for the worker. */
  requestLook(scope: UserScope): Promise<'queued' | 'off' | 'limit' | 'not_enabled'>;
  /** Worker: runs a claimed manual look. */
  runQueued(scope: UserScope, runId: string): Promise<void>;
  /** Worker, every 5 minutes: due looks of every student on the list. */
  tick(): Promise<{ looks: number }>;
  /** One student's tick (tests call it with a fixed time). */
  tickFor(scope: UserScope): Promise<ProactiveRunView | null>;
  opened(scope: UserScope, runId: string): Promise<boolean>;
  feedback(scope: UserScope, runId: string, value: 'useful' | 'not_useful'): Promise<boolean>;
}

export const PROACTIVE_LOOK_QUEUE = 'proactive-look';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
const HOUR = 3_600_000;
/** A run still `running` after this was cut off by a crash. */
const STALE_RUN_MS = 15 * 60_000;
const RUNS_SHOWN = 15;
const ITEMS_SHOWN = 20;
const TURNS_SHOWN = 16;
const MAX_OUTPUT_TOKENS = 1200;
/** A model call is tried at most twice (one retry, as ADR 0014). */
const MAX_ATTEMPTS = 2;

function view(r: repo.RunRow): ProactiveRunView {
  return {
    id: r.id,
    trigger: r.trigger,
    decision: r.decision,
    reasonCode: r.reasonCode,
    reason: r.reason,
    title: r.title,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    openedAt: r.openedAt ? r.openedAt.toISOString() : null,
    feedback: r.feedback,
  };
}

/** JSON text a model wrote: plain, or the object inside surrounding text. */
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

/** One open item as the model reads it: kind, title, time, and what the student already wrote. */
export function itemLine(t: TaskView, now: Date): string {
  const kind = kindOf(t);
  const at = (v: string | null) => (v ? formatShanghai(new Date(v)) : '');
  const time =
    kind === 'event'
      ? `开始 ${at(t.startAt)}${hasNoEnd(t) ? '' : `，结束 ${at(t.dueAt)}`}`
      : `截止 ${at(t.dueAt)}${t.dueAt && Date.parse(t.dueAt) < now.getTime() ? '（已过期）' : ''}`;
  return [
    kind === 'event' ? '日程' : '待办',
    t.title.slice(0, 60),
    time,
    t.location ? `地点 ${t.location.slice(0, 40)}` : null,
    t.requirements ? `要求 ${t.requirements.slice(0, 80)}` : null,
  ]
    .filter(Boolean)
    .join(' | ');
}

/** Open items worth knowing about now: overdue up to a week, or starting or due in the next 72 hours. */
export function itemsInView(tasks: readonly TaskView[], now: Date): TaskView[] {
  const t0 = now.getTime();
  return tasks
    .filter((t) => {
      const kind = kindOf(t);
      const anchor = kind === 'event' ? t.startAt : t.dueAt;
      if (!anchor) return false;
      const a = Date.parse(anchor);
      return a <= t0 + 72 * HOUR && a >= t0 - (kind === 'event' ? 2 * HOUR : 7 * 24 * HOUR);
    })
    .sort((x, y) => Date.parse(x.startAt ?? x.dueAt ?? '') - Date.parse(y.startAt ?? y.dueAt ?? ''))
    .slice(0, ITEMS_SHOWN);
}

function turnLine(m: MessageView): string {
  const who = m.direction === 'in' ? '学生' : m.proactiveRunId ? '助手（主动）' : '助手';
  return `${formatShanghai(new Date(m.createdAt))} ${who}: ${m.text.replace(/\s+/g, ' ').slice(0, 300)}`;
}

export function createProactive(o: {
  readonly appDb: AppDb;
  readonly inbox: Pick<Inbox, 'conversation' | 'post'>;
  readonly tasks: Pick<Tasks, 'list'>;
  readonly memory: Pick<Memory, 'contextFor'>;
  readonly reminders: Pick<Reminders, 'notify'> | null;
  readonly jobs: JobSender;
  /** null when no model key is configured: due looks are logged as blocked. */
  readonly llm: LlmClient | null;
  readonly budget: BudgetGuard;
  readonly pricing: ModelPricing;
  /** `PROACTIVE_USER_IDS`: nobody else gets any of this. */
  readonly userIds: ReadonlySet<string>;
  readonly log: Pick<Logger, 'info' | 'warn'>;
  readonly now?: () => Date;
}): Proactive {
  const db = o.appDb;
  const now = o.now ?? (() => new Date());
  const enabled = (scope: UserScope) => o.userIds.has(scope.userId);
  const inScope = <T>(scope: UserScope, fn: (tx: Tx) => Promise<T>) => withUserScope(db, scope, fn);

  async function stateOf(scope: UserScope): Promise<ProactiveState> {
    const [settings, runs] = await inScope(scope, async (tx) => [
      await repo.getSettings(scope, tx),
      await repo.latestRuns(scope, tx, RUNS_SHOWN),
    ]);
    return { enabled: enabled(scope), settings, runs: runs.map(view), lookTimes: LOOK_TIME_TEXT };
  }

  const finish = (scope: UserScope, id: string, set: Parameters<typeof repo.finishRun>[3]) =>
    inScope(scope, (tx) => repo.finishRun(scope, tx, id, { ...set, finishedAt: now() }));

  /** One metered JSON call, at most twice. Null when no usable reply came back. */
  async function callJson<S extends z.ZodType>(
    scope: UserScope,
    llm: LlmClient,
    system: string,
    user: string,
    schema: S,
  ): Promise<z.output<S> | null> {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const res = await llm.complete({ system, user, maxOutputTokens: MAX_OUTPUT_TOKENS, output: 'json' });
        await recordBackgroundCall(scope, db, {
          model: llm.model,
          ok: true,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          costFen: estimateCostFen(o.pricing, res.inputTokens, res.outputTokens),
          now: now(),
        });
        const parsed = schema.safeParse(parseJson(res.text));
        if (parsed.success) return parsed.data;
        o.log.warn(
          { userId: scope.userId, attempt, outputTokens: res.outputTokens },
          'proactive reply not usable',
        );
      } catch (err) {
        await recordBackgroundCall(scope, db, {
          model: llm.model,
          ok: false,
          inputTokens: 0,
          outputTokens: 0,
          costFen: 0,
          now: now(),
        });
        o.log.warn(
          { userId: scope.userId, attempt, errName: (err as Error).name },
          'proactive model call failed',
        );
      }
    }
    return null;
  }

  /** Everything the two calls see: the same state, read once. */
  async function gather(scope: UserScope, trigger: ProactiveTrigger, at: Date): Promise<LookContext> {
    const settings = await inScope(scope, (tx) => repo.getSettings(scope, tx));
    const memory = await o.memory.contextFor(scope, ['about', 'status', 'open_loops', 'preferences']);
    const items = itemsInView(await o.tasks.list(scope, true), at).map((t) => itemLine(t, at));
    const window = (trigger === 'after_conversation' ? 3 : 24) * HOUR;
    const conversation = (await o.inbox.conversation(scope, 40))
      .filter((m) => m.text && at.getTime() - Date.parse(m.createdAt) < window)
      .slice(-TURNS_SHOWN)
      .map(turnLine);
    const sentRows = await inScope(scope, (tx) =>
      repo.runsSince(scope, tx, new Date(at.getTime() - 7 * 24 * HOUR)),
    );
    const sent = sentRows
      .filter((r) => r.decision === 'send')
      .map((r) =>
        [
          formatShanghai(r.createdAt),
          r.title ?? '',
          (r.body ?? '').replace(/\s+/g, ' ').slice(0, 160),
          r.feedback === 'useful' ? '学生说有用' : r.feedback === 'not_useful' ? '学生说没用' : null,
        ]
          .filter(Boolean)
          .join(' | '),
      );
    const weekday = WEEKDAYS[new Date(at.getTime() + 8 * HOUR).getUTCDay()] ?? '';
    return {
      nowIso: shanghaiIso(at),
      weekday,
      trigger,
      memory: memory.trim(),
      preferences: settings.preferences,
      items,
      conversation,
      sent,
    };
  }

  /** A claimed run, from the hard gates to its decision row. */
  async function judge(scope: UserScope, run: repo.RunRow): Promise<repo.RunRow['decision']> {
    const at = now();
    const { settings, sentToday } = await inScope(scope, async (tx) => ({
      settings: await repo.getSettings(scope, tx),
      sentToday: (await repo.runsSince(scope, tx, shanghaiWindows(at).dayStart)).filter(
        (r) => r.decision === 'send',
      ).length,
    }));
    const blocked = hardGate({
      settings,
      trigger: run.trigger,
      now: at,
      sentToday,
      budgetExhausted: await o.budget.isExhausted(at),
      hasModel: o.llm !== null,
    });
    const done = (decision: repo.RunRow['decision'], reasonCode: string) => {
      o.log.info(
        { userId: scope.userId, runId: run.id, trigger: run.trigger, decision, reasonCode },
        'proactive look',
      );
      return decision;
    };
    if (blocked || !o.llm) {
      const code = blocked ?? 'no_model';
      await finish(scope, run.id, { decision: 'blocked', reasonCode: code, reason: BLOCK_REASON_TEXT[code] });
      return done('blocked', code);
    }
    const ctx = await gather(scope, run.trigger, at);
    const prep = await callJson(scope, o.llm, PREPARE_SYSTEM_PROMPT, contextText(ctx), prepareReplySchema);
    if (!prep) {
      await finish(scope, run.id, {
        decision: 'failed',
        reasonCode: 'prepare_unusable',
        reason: '这次没整理出结果。',
      });
      return done('failed', 'prepare_unusable');
    }
    const h = prep.handoff;
    if (!h) {
      await finish(scope, run.id, {
        decision: 'skip',
        reasonCode: 'nothing',
        reason: prep.note ?? '现在没有值得说的事。',
      });
      return done('skip', 'nothing');
    }
    const prepared = { title: h.title, body: h.body, whyNow: h.why_now };
    if (handoffExpired(h.expires_at, now())) {
      await finish(scope, run.id, {
        decision: 'skip',
        reasonCode: 'expired',
        reason: '准备好时已经过时了。',
        ...prepared,
      });
      return done('skip', 'expired');
    }
    const gate = await callJson(scope, o.llm, GATE_SYSTEM_PROMPT, gateUserText(ctx, h), gateReplySchema);
    if (!gate) {
      await finish(scope, run.id, {
        decision: 'failed',
        reasonCode: 'gate_unusable',
        reason: '这次没能判断要不要发。',
        ...prepared,
      });
      return done('failed', 'gate_unusable');
    }
    if (gate.decision === 'skip') {
      await finish(scope, run.id, {
        decision: 'skip',
        reasonCode: gate.reasonCode,
        reason: gate.reason,
        ...prepared,
      });
      return done('skip', gate.reasonCode);
    }
    // Another look may have sent in the meantime: the cap is checked again right before sending.
    if (run.trigger !== 'manual') {
      const sentNow = (
        await inScope(scope, (tx) => repo.runsSince(scope, tx, shanghaiWindows(now()).dayStart))
      ).filter((r) => r.decision === 'send').length;
      if (
        hardGate({
          settings,
          trigger: run.trigger,
          now: now(),
          sentToday: sentNow,
          budgetExhausted: false,
          hasModel: true,
        })
      ) {
        await finish(scope, run.id, {
          decision: 'blocked',
          reasonCode: 'daily_cap',
          reason: BLOCK_REASON_TEXT.daily_cap,
          ...prepared,
        });
        return done('blocked', 'daily_cap');
      }
    }
    const messageId = await o.inbox.post(scope, handoffMessageText(h), run.id);
    const push = o.reminders
      ? await o.reminders.notify(
          scope,
          {
            title: h.title,
            body: h.body.replace(/\s+/g, ' ').slice(0, 120),
            url: `/?proactive=${run.id}`,
            tag: `proactive-${run.id}`,
          },
          3600,
        )
      : 'off';
    const pushStatus = push === 'off' || push === 'no_device' ? push : push.sent > 0 ? 'sent' : 'failed';
    await finish(scope, run.id, {
      decision: 'send',
      reasonCode: gate.reasonCode,
      reason: gate.reason,
      ...prepared,
      messageId,
      pushStatus,
    });
    return done('send', gate.reasonCode);
  }

  async function tickFor(scope: UserScope): Promise<ProactiveRunView | null> {
    if (!enabled(scope)) return null;
    const at = now();
    const { settings, runs } = await inScope(scope, async (tx) => {
      const recent = await repo.runsSince(
        scope,
        tx,
        new Date(shanghaiWindows(at).dayStart.getTime() - 24 * HOUR),
      );
      // A run left `running` by a crash is closed, so the log does not show it as running forever.
      for (const r of recent) {
        if (r.decision === 'running' && at.getTime() - r.createdAt.getTime() > STALE_RUN_MS) {
          await repo.finishRun(scope, tx, r.id, {
            decision: 'failed',
            reasonCode: 'interrupted',
            reason: '这次回看中断了。',
            finishedAt: at,
          });
        }
      }
      return { settings: await repo.getSettings(scope, tx), runs: recent };
    });
    const lastIn = (await o.inbox.conversation(scope, 20)).findLast((m) => m.direction === 'in');
    const dayStart = shanghaiWindows(at).dayStart.getTime();
    const due = dueLook(
      settings,
      {
        doneKeys: new Set(runs.map((r) => r.slotKey)),
        afterRunsToday: runs.filter(
          (r) => r.trigger === 'after_conversation' && r.createdAt.getTime() >= dayStart,
        ).length,
        lastInbound: lastIn ? { id: lastIn.id, at: new Date(lastIn.createdAt) } : null,
        lastRunAt: runs[0]?.createdAt ?? null,
      },
      at,
    );
    if (!due) return null;
    const run = await inScope(scope, (tx) =>
      repo.claimRun(scope, tx, { trigger: due.trigger, slotKey: due.slotKey, at }),
    );
    if (!run) return null;
    await judge(scope, run);
    const row = await inScope(scope, (tx) => repo.getRun(scope, tx, run.id));
    return row ? view(row) : null;
  }

  return {
    state: stateOf,

    async setSettings(scope, s) {
      if (!enabled(scope)) return 'not_enabled';
      await inScope(scope, (tx) => repo.putSettings(scope, tx, s, now()));
      return stateOf(scope);
    },

    async requestLook(scope) {
      if (!enabled(scope)) return 'not_enabled';
      const at = now();
      const r = await inScope(scope, async (tx) => {
        if ((await repo.getSettings(scope, tx)).off) return 'off' as const;
        const today = await repo.runsSince(scope, tx, shanghaiWindows(at).dayStart);
        if (today.filter((x) => x.trigger === 'manual').length >= MANUAL_DAILY) return 'limit' as const;
        return repo.claimRun(scope, tx, { trigger: 'manual', slotKey: `manual:${randomUUID()}`, at });
      });
      if (r === 'off' || r === 'limit' || r === null) return r ?? 'limit';
      await o.jobs.send(PROACTIVE_LOOK_QUEUE, { userId: scope.userId, runId: r.id });
      return 'queued';
    },

    async runQueued(scope, runId) {
      const run = await inScope(scope, (tx) => repo.getRun(scope, tx, runId));
      if (run?.decision !== 'running') return;
      await judge(scope, run);
    },

    async tick() {
      let looks = 0;
      for (const userId of o.userIds) {
        try {
          if (await tickFor(scopeForTrustedJob(userId))) looks++;
        } catch (err) {
          // One student's failure must not stop the others' looks.
          o.log.warn({ userId, errName: (err as Error).name }, 'proactive tick failed for a student');
        }
      }
      return { looks };
    },

    tickFor,

    opened: (scope, runId) => inScope(scope, (tx) => repo.markOpened(scope, tx, runId, now())),

    feedback: (scope, runId, value) =>
      inScope(scope, (tx) => repo.setFeedback(scope, tx, runId, value, now())),
  };
}
