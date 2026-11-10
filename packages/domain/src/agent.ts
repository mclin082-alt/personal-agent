import { z } from 'zod';

/**
 * Agent runtime rules (ADR 0028, docs/design/agent-runtime.md). Pure: what a run's log looks
 * like, what the gate allows, and what the next step must do, decided from the log alone.
 */

// ---------------------------------------------------------------------------
// Gate
// ---------------------------------------------------------------------------

/**
 * read: reads the student's own data or public information.
 * propose: prepares a card the student must confirm.
 * act: changes something outside without a card.
 */
export const AGENT_RISKS = ['read', 'propose', 'act'] as const;
export type AgentRisk = (typeof AGENT_RISKS)[number];

export const AGENT_TRIGGERS = ['message', 'timer', 'event'] as const;
export type AgentTrigger = (typeof AGENT_TRIGGERS)[number];

export type GateDecision = 'allow' | 'needs_approval' | 'deny';

/**
 * The model cannot change this table. A card is only useful when the student started the run
 * and is there to see it; an act always needs the student's approval.
 */
export function gateDecision(risk: AgentRisk, trigger: AgentTrigger): GateDecision {
  if (risk === 'read') return 'allow';
  if (risk === 'propose') return trigger === 'message' ? 'allow' : 'deny';
  return 'needs_approval';
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export const AGENT_END_REASONS = [
  'final',
  'max_calls',
  'max_tokens',
  'timeout',
  'stuck',
  'model_failed',
  'limited',
  'budget',
  'error',
] as const;
export type AgentEndReason = (typeof AGENT_END_REASONS)[number];

export const AGENT_TOOL_STATUSES = ['ok', 'error', 'denied', 'unknown'] as const;
export type AgentToolStatus = (typeof AGENT_TOOL_STATUSES)[number];

const toolCallSchema = z.object({
  /** Assigned by the runtime when the model event is written; unique within the run. */
  id: z.string().min(1),
  name: z.string(),
  /** Raw JSON text as the model wrote it; the tool validates it. */
  arguments: z.string(),
});
export type AgentToolCall = z.infer<typeof toolCallSchema>;

export const agentEventSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('start'),
    /** Fixed for the whole run, so the prompt prefix stays cacheable. */
    system: z.string(),
    tools: z.array(z.string()),
    input: z.string(),
  }),
  z.object({
    kind: z.literal('model'),
    text: z.string(),
    toolCalls: z.array(toolCallSchema),
    inputTokens: z.number().int().nonnegative(),
    outputTokens: z.number().int().nonnegative(),
  }),
  z.object({ kind: z.literal('model_error'), error: z.string() }),
  z.object({ kind: z.literal('tool_started'), callId: z.string(), name: z.string() }),
  z.object({
    kind: z.literal('tool_result'),
    callId: z.string(),
    name: z.string(),
    status: z.enum(AGENT_TOOL_STATUSES),
    /** What the model reads. */
    output: z.string(),
    /** For the app only (for example search results for the source list); never sent to the model. */
    data: z.record(z.string(), z.unknown()).optional(),
  }),
  z.object({
    kind: z.literal('end'),
    reason: z.enum(AGENT_END_REASONS),
    text: z.string(),
    /** Only for reason `limited`. */
    limit: z.object({ kind: z.enum(['daily', 'weekly']), resetsAt: z.string() }).optional(),
  }),
]);
export type AgentEvent = z.infer<typeof agentEventSchema>;
export type AgentEventOf<K extends AgentEvent['kind']> = Extract<AgentEvent, { kind: K }>;

// ---------------------------------------------------------------------------
// What the next step must do
// ---------------------------------------------------------------------------

export interface RunLimits {
  /** Model calls per run. */
  readonly maxModelCalls: number;
  /** Input plus output tokens per run. */
  readonly maxTokens: number;
  readonly maxMs: number;
}

export const DEFAULT_RUN_LIMITS: RunLimits = { maxModelCalls: 8, maxTokens: 60_000, maxMs: 120_000 };

/** Model failures in a row that end the run. */
export const MAX_MODEL_ERRORS = 2;
/** The same tool calls repeated this many times in a row end the run. */
export const STUCK_REPEATS = 3;

export interface PendingToolCall extends AgentToolCall {
  /** A `tool_started` exists without a result: the worker died while the tool ran. */
  readonly interrupted: boolean;
}

export type NextAction =
  | { readonly do: 'none' }
  | { readonly do: 'tools'; readonly calls: readonly PendingToolCall[] }
  | { readonly do: 'model' }
  | { readonly do: 'finish'; readonly reason: AgentEndReason; readonly text: string };

const signature = (calls: readonly AgentToolCall[]) =>
  calls.map((c) => `${c.name}\u0000${c.arguments}`).join('\u0001');

export function nextAction(events: readonly AgentEvent[], limits: RunLimits, elapsedMs: number): NextAction {
  if (events.some((e) => e.kind === 'end')) return { do: 'none' };
  if (events[0]?.kind !== 'start') return { do: 'finish', reason: 'error', text: '' };

  const models = events.filter((e): e is AgentEventOf<'model'> => e.kind === 'model');
  const last = models.at(-1);
  if (last) {
    const lastIndex = events.lastIndexOf(last);
    const after = events.slice(lastIndex + 1);
    const done = new Set(after.flatMap((e) => (e.kind === 'tool_result' ? [e.callId] : [])));
    const started = new Set(after.flatMap((e) => (e.kind === 'tool_started' ? [e.callId] : [])));
    const pending = last.toolCalls
      .filter((c) => !done.has(c.id))
      .map((c) => ({ ...c, interrupted: started.has(c.id) }));
    // Results the model asked for come first: the caps never leave a tool call unanswered.
    if (pending.length > 0) return { do: 'tools', calls: pending };
    if (last.toolCalls.length === 0) return { do: 'finish', reason: 'final', text: last.text };
  }

  let errors = 0;
  for (let i = events.length - 1; i >= 0 && events[i]?.kind === 'model_error'; i--) errors++;
  if (errors >= MAX_MODEL_ERRORS) return { do: 'finish', reason: 'model_failed', text: '' };

  const recent = models.slice(-STUCK_REPEATS);
  if (
    recent.length === STUCK_REPEATS &&
    recent.every(
      (m) => m.toolCalls.length > 0 && signature(m.toolCalls) === signature(recent[0]?.toolCalls ?? []),
    )
  ) {
    return { do: 'finish', reason: 'stuck', text: '' };
  }
  if (models.length >= limits.maxModelCalls) return { do: 'finish', reason: 'max_calls', text: '' };
  const tokens = models.reduce((n, m) => n + m.inputTokens + m.outputTokens, 0);
  if (tokens >= limits.maxTokens) return { do: 'finish', reason: 'max_tokens', text: '' };
  if (elapsedMs >= limits.maxMs) return { do: 'finish', reason: 'timeout', text: '' };
  return { do: 'model' };
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

export type AgentMessage =
  | { readonly role: 'user'; readonly content: string }
  | { readonly role: 'assistant'; readonly content: string; readonly toolCalls: readonly AgentToolCall[] }
  | { readonly role: 'tool'; readonly toolCallId: string; readonly content: string };

/** Longest tool result kept in the log, in characters. */
export const MAX_TOOL_OUTPUT_CHARS = 4000;

export function capToolOutput(text: string, max = MAX_TOOL_OUTPUT_CHARS): string {
  return text.length <= max ? text : `${text.slice(0, max)}\n[cut: ${text.length - max} more characters]`;
}

const STATUS_PREFIX: Record<AgentToolStatus, string> = {
  ok: '',
  error: 'ERROR: ',
  denied: 'DENIED: ',
  unknown: 'UNKNOWN OUTCOME: ',
};

/**
 * The model's view of a run: the log in order, nothing edited (an append-only context keeps the
 * provider's prompt cache usable). Bookkeeping events are left out.
 */
export function toModelMessages(events: readonly AgentEvent[]): AgentMessage[] {
  const out: AgentMessage[] = [];
  for (const e of events) {
    if (e.kind === 'start') out.push({ role: 'user', content: e.input });
    else if (e.kind === 'model') out.push({ role: 'assistant', content: e.text, toolCalls: e.toolCalls });
    else if (e.kind === 'tool_result') {
      out.push({ role: 'tool', toolCallId: e.callId, content: STATUS_PREFIX[e.status] + e.output });
    }
  }
  return out;
}

/** Ids for the tool calls of the model event written at `seq`. */
export function toolCallId(seq: number, index: number): string {
  return `c${seq}_${index}`;
}
