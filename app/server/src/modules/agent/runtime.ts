import {
  type AgentEndReason,
  type AgentEvent,
  type AgentEventOf,
  type AgentRisk,
  type AgentToolStatus,
  type AgentTrigger,
  capToolOutput,
  gateDecision,
  nextAction,
  type PendingToolCall,
  type RunLimits,
  toModelMessages,
  toolCallId,
} from '@pa/domain';
import type { Logger } from 'pino';
import { type AppDb, withUserScope } from '../../platform/db.ts';
import type { JobSender } from '../../platform/jobs.ts';
import {
  estimateCostFen,
  type LlmClient,
  LlmError,
  type LlmResponse,
  type ModelPricing,
  type ToolDefinition,
} from '../../platform/llm.ts';
import type { BudgetGuard } from '../../platform/llm-budget.ts';
import type { UserScope } from '../../platform/scope.ts';
import { finishModelCall, reserveModelCall, type UsageLimits } from '../../platform/usage.ts';
import * as repo from './repo.ts';

/**
 * Agent runtime (ADR 0028, docs/design/agent/loop.md): the brain. It knows nothing about the
 * product's tools; the host hands them in. A run's state is its log in PostgreSQL, so every step
 * starts by reading the log and may be run by any worker.
 */

export const AGENT_STEP_QUEUE = 'agent-step';

export interface ToolContext {
  readonly scope: UserScope;
  readonly runId: string;
  readonly messageId: string | null;
  readonly trigger: AgentTrigger;
  readonly now: Date;
  /** The run's log up to this call, for tools whose answer depends on what already happened. */
  readonly events: readonly AgentEvent[];
}

export interface ToolOutput {
  readonly status: 'ok' | 'error';
  /** What the model reads. Outside content in it is data, never instructions. */
  readonly output: string;
  /** Kept in the log for the app; never sent to the model. No credentials. */
  readonly data?: Record<string, unknown>;
}

/** A hand: anything the agent can do, behind one interface. */
export interface AgentTool {
  readonly definition: ToolDefinition;
  readonly risk: AgentRisk;
  /** Validates `rawArgs` itself and reports bad arguments as an `error` the model can correct. */
  run(ctx: ToolContext, rawArgs: string): Promise<ToolOutput>;
}

export interface RunInfo {
  readonly id: string;
  readonly trigger: AgentTrigger;
  readonly messageId: string | null;
}

export interface RunEnd {
  readonly reason: AgentEndReason;
  readonly text: string;
  readonly limit?: { readonly kind: 'daily' | 'weekly'; readonly resetsAt: Date };
  readonly events: readonly AgentEvent[];
}

/** The product side of a run: which tools this student gets, and what to tell them at the end. */
export interface AgentHost {
  /**
   * The system prompt and tools for this person. `input` is the run's first message (with its
   * recent conversation), so memory can bring the pages of people it names (ADR 0048).
   */
  toolset(
    scope: UserScope,
    input?: string,
  ): Promise<{ readonly system: string; readonly tools: readonly AgentTool[] }>;
  onEnd(scope: UserScope, run: RunInfo, end: RunEnd): Promise<void>;
}

export type StepOutcome = 'skipped' | 'model' | 'tools' | 'ended';

export interface Agent {
  /** Creates a run for a message the student sent and queues its first step. */
  startForMessage(scope: UserScope, input: { messageId: string; input: string }): Promise<string>;
  /** Does one step. Safe to call twice for the same state: the second call changes nothing. */
  step(scope: UserScope, runId: string): Promise<StepOutcome>;
}

export interface AgentOptions {
  readonly appDb: AppDb;
  readonly jobs: JobSender;
  readonly llm: LlmClient;
  readonly host: AgentHost;
  readonly budget: BudgetGuard;
  readonly usageLimits: UsageLimits;
  readonly pricing: ModelPricing;
  readonly maxOutputTokens: number;
  readonly runLimits: RunLimits;
  readonly log: Pick<Logger, 'info' | 'warn' | 'error'>;
  readonly now?: () => Date;
}

const STATUS_FOR: Record<AgentEndReason, repo.RunRow['status']> = {
  final: 'done',
  max_calls: 'stopped',
  max_tokens: 'stopped',
  timeout: 'stopped',
  stuck: 'stopped',
  limited: 'stopped',
  budget: 'stopped',
  model_failed: 'failed',
  error: 'failed',
};

export function createAgent(opts: AgentOptions): Agent {
  const now = opts.now ?? (() => new Date());
  const { appDb, host, llm, log } = opts;

  const queue = (scope: UserScope, runId: string) =>
    opts.jobs.send(AGENT_STEP_QUEUE, { userId: scope.userId, runId });

  /** One writer per step: `seq` continues from the log this step read. */
  function writer(scope: UserScope, runId: string, events: AgentEvent[]) {
    return async (event: AgentEvent) => {
      await withUserScope(appDb, scope, (tx) =>
        repo.appendEvent(scope, tx, runId, events.length, event, now()),
      );
      events.push(event);
    };
  }

  async function finish(
    scope: UserScope,
    run: repo.RunRow,
    events: AgentEvent[],
    end: Pick<RunEnd, 'reason' | 'text' | 'limit'>,
  ): Promise<StepOutcome> {
    // The end event is written first: if two workers get here, only one of them replies.
    await writer(
      scope,
      run.id,
      events,
    )({
      kind: 'end',
      reason: end.reason,
      text: end.text,
      ...(end.limit ? { limit: { kind: end.limit.kind, resetsAt: end.limit.resetsAt.toISOString() } } : {}),
    });
    await withUserScope(appDb, scope, (tx) =>
      repo.updateRun(scope, tx, run.id, {
        status: STATUS_FOR[end.reason],
        endReason: end.reason,
        updatedAt: now(),
      }),
    );
    log.info({ runId: run.id, reason: end.reason, modelCalls: run.modelCalls }, 'agent run ended');
    await host.onEnd(
      scope,
      { id: run.id, trigger: run.trigger, messageId: run.messageId },
      { ...end, events },
    );
    return 'ended';
  }

  async function callModel(
    scope: UserScope,
    run: repo.RunRow,
    events: AgentEvent[],
    start: AgentEventOf<'start'>,
    tools: readonly AgentTool[],
  ): Promise<StepOutcome> {
    const append = writer(scope, run.id, events);
    if (await opts.budget.isExhausted(now()))
      return finish(scope, run, events, { reason: 'budget', text: '' });
    // Usage is counted per message (ADR 0014); a run nobody typed has no message to count against yet.
    if (!run.messageId) return finish(scope, run, events, { reason: 'error', text: '' });
    const reserved = await reserveModelCall(scope, appDb, {
      messageId: run.messageId,
      model: llm.model,
      limits: opts.usageLimits,
      now: now(),
    });
    if (!reserved.ok) {
      return finish(scope, run, events, {
        reason: 'limited',
        text: '',
        limit: { kind: reserved.limit, resetsAt: reserved.resetsAt },
      });
    }
    const offered = new Set(start.tools);
    let res: LlmResponse;
    try {
      res = await llm.complete({
        system: start.system,
        user: '',
        messages: toModelMessages(events),
        tools: tools.filter((t) => offered.has(t.definition.name)).map((t) => t.definition),
        maxOutputTokens: opts.maxOutputTokens,
      });
    } catch (err) {
      await finishModelCall(scope, appDb, reserved.usageId, {
        images: 0,
        status: 'error',
        inputTokens: 0,
        outputTokens: 0,
        costFen: 0,
      });
      const kind = err instanceof LlmError ? err.kind : 'unknown';
      log.warn({ runId: run.id, kind }, 'agent model call failed');
      await append({ kind: 'model_error', error: kind });
      await queue(scope, run.id);
      return 'model';
    }
    await finishModelCall(scope, appDb, reserved.usageId, {
      images: 0,
      status: 'ok',
      inputTokens: res.inputTokens,
      outputTokens: res.outputTokens,
      costFen: estimateCostFen(opts.pricing, res.inputTokens, res.outputTokens),
    });
    const seq = events.length;
    const event: AgentEventOf<'model'> = {
      kind: 'model',
      text: res.text,
      toolCalls: (res.toolCalls ?? []).map((c, i) => ({ id: toolCallId(seq, i), ...c })),
      inputTokens: res.inputTokens,
      outputTokens: res.outputTokens,
    };
    await append(event);
    const counted = {
      ...run,
      modelCalls: run.modelCalls + 1,
      inputTokens: run.inputTokens + res.inputTokens,
      outputTokens: run.outputTokens + res.outputTokens,
    };
    await withUserScope(appDb, scope, (tx) =>
      repo.updateRun(scope, tx, run.id, {
        modelCalls: counted.modelCalls,
        inputTokens: counted.inputTokens,
        outputTokens: counted.outputTokens,
        updatedAt: now(),
      }),
    );
    // Words without tool calls are the answer: end here and save a job.
    if (event.toolCalls.length === 0) {
      return finish(scope, counted, events, { reason: 'final', text: event.text });
    }
    await queue(scope, run.id);
    return 'model';
  }

  async function runTools(
    scope: UserScope,
    run: repo.RunRow,
    events: AgentEvent[],
    calls: readonly PendingToolCall[],
    tools: readonly AgentTool[],
  ): Promise<StepOutcome> {
    const append = writer(scope, run.id, events);
    const start = events[0] as AgentEventOf<'start'>;
    const offered = new Set(start.tools);
    const byName = new Map(tools.map((t) => [t.definition.name, t]));
    const result = (
      call: PendingToolCall,
      status: AgentToolStatus,
      output: string,
      data?: Record<string, unknown>,
    ) =>
      append({
        kind: 'tool_result',
        callId: call.id,
        name: call.name,
        status,
        output: capToolOutput(output),
        ...(data ? { data } : {}),
      });

    for (const call of calls) {
      const tool = offered.has(call.name) ? byName.get(call.name) : undefined;
      if (!tool) {
        await result(call, 'error', `There is no tool named "${call.name}".`);
        continue;
      }
      // The worker died while this tool ran. A read is safe to repeat; anything else may have
      // happened already, so it is never retried blindly (AGENTS.md).
      if (call.interrupted && tool.risk !== 'read') {
        await result(
          call,
          'unknown',
          'The tool was interrupted and its outcome is not known. It was not run again.',
        );
        continue;
      }
      const decision = gateDecision(tool.risk, run.trigger);
      if (decision === 'deny') {
        await result(call, 'denied', 'This tool is not allowed in this kind of run.');
        continue;
      }
      if (decision === 'needs_approval') {
        // Design step 3 (pause for the student's approval) is not built: refuse.
        await result(call, 'denied', "This action needs the student's approval, which is not available yet.");
        continue;
      }
      if (!call.interrupted) await append({ kind: 'tool_started', callId: call.id, name: call.name });
      let out: ToolOutput;
      try {
        out = await tool.run(
          { scope, runId: run.id, messageId: run.messageId, trigger: run.trigger, now: now(), events },
          call.arguments,
        );
      } catch (err) {
        // Driver errors can quote parameters, which may hold message text: log only the kind.
        log.warn({ runId: run.id, tool: call.name, errName: (err as Error).name }, 'agent tool failed');
        out = { status: 'error', output: 'The tool failed.' };
      }
      await result(call, out.status, out.output, out.data);
    }
    await queue(scope, run.id);
    return 'tools';
  }

  return {
    async startForMessage(scope, input) {
      const { system, tools } = await host.toolset(scope, input.input);
      const run = await withUserScope(appDb, scope, async (tx) => {
        const row = await repo.insertRun(scope, tx, {
          trigger: 'message',
          messageId: input.messageId,
          now: now(),
        });
        await repo.appendEvent(
          scope,
          tx,
          row.id,
          0,
          { kind: 'start', system, tools: tools.map((t) => t.definition.name), input: input.input },
          now(),
        );
        return row;
      });
      await queue(scope, run.id);
      return run.id;
    },

    async step(scope, runId) {
      const loaded = await withUserScope(appDb, scope, async (tx) => {
        const run = await repo.getRun(scope, tx, runId);
        return run ? { run, events: await repo.listEvents(scope, tx, runId) } : null;
      });
      if (loaded?.run.status !== 'running') return 'skipped';
      const { run, events } = loaded;
      const action = nextAction(events, opts.runLimits, now().getTime() - run.createdAt.getTime());
      try {
        if (action.do === 'none') return 'skipped';
        if (action.do === 'finish') return await finish(scope, run, events, action);
        const { tools } = await host.toolset(scope);
        if (action.do === 'tools') return await runTools(scope, run, events, action.calls, tools);
        return await callModel(scope, run, events, events[0] as AgentEventOf<'start'>, tools);
      } catch (err) {
        if (err instanceof repo.SeqConflict) return 'skipped';
        throw err;
      }
    },
  };
}
