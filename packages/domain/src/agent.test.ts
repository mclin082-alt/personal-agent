import { describe, expect, it } from 'vitest';
import {
  type AgentEvent,
  agentEventSchema,
  capToolOutput,
  DEFAULT_RUN_LIMITS,
  gateDecision,
  nextAction,
  toModelMessages,
} from './agent.ts';

const start: AgentEvent = { kind: 'start', system: 'sys', tools: ['find_my_tasks'], input: 'hello' };
const model = (text: string, calls: { id: string; name: string; arguments?: string }[] = []): AgentEvent => ({
  kind: 'model',
  text,
  toolCalls: calls.map((c) => ({ arguments: '{}', ...c })),
  inputTokens: 1000,
  outputTokens: 100,
});
const result = (callId: string, status: 'ok' | 'error' = 'ok'): AgentEvent => ({
  kind: 'tool_result',
  callId,
  name: 'find_my_tasks',
  status,
  output: 'out',
});
const next = (events: AgentEvent[], elapsedMs = 0) => nextAction(events, DEFAULT_RUN_LIMITS, elapsedMs);

describe('gate', () => {
  it('lets reads through for every trigger', () => {
    expect(gateDecision('read', 'message')).toBe('allow');
    expect(gateDecision('read', 'timer')).toBe('allow');
  });
  it('shows cards only when the student started the run', () => {
    expect(gateDecision('propose', 'message')).toBe('allow');
    expect(gateDecision('propose', 'timer')).toBe('deny');
    expect(gateDecision('propose', 'event')).toBe('deny');
  });
  it('never lets an act run without approval', () => {
    expect(gateDecision('act', 'message')).toBe('needs_approval');
    expect(gateDecision('act', 'timer')).toBe('needs_approval');
  });
});

describe('nextAction', () => {
  it('calls the model first', () => {
    expect(next([start])).toEqual({ do: 'model' });
  });
  it('refuses a log that does not begin with start', () => {
    expect(next([])).toEqual({ do: 'finish', reason: 'error', text: '' });
  });
  it('finishes when the model answers in words', () => {
    expect(next([start, model('好的')])).toEqual({ do: 'finish', reason: 'final', text: '好的' });
  });
  it('runs the tool calls that have no result yet', () => {
    const events = [
      start,
      model('', [
        { id: 'a', name: 'x' },
        { id: 'b', name: 'y' },
      ]),
      result('a'),
    ];
    expect(next(events)).toEqual({
      do: 'tools',
      calls: [{ id: 'b', name: 'y', arguments: '{}', interrupted: false }],
    });
  });
  it('marks a tool that was started but never returned', () => {
    const events: AgentEvent[] = [
      start,
      model('', [{ id: 'a', name: 'x' }]),
      { kind: 'tool_started', callId: 'a', name: 'x' },
    ];
    const action = next(events);
    expect(action.do === 'tools' && action.calls[0]?.interrupted).toBe(true);
  });
  it('goes back to the model once every call has a result', () => {
    expect(next([start, model('', [{ id: 'a', name: 'x' }]), result('a')])).toEqual({ do: 'model' });
  });
  it('does nothing after the end', () => {
    expect(next([start, model('hi'), { kind: 'end', reason: 'final', text: 'hi' }])).toEqual({ do: 'none' });
  });
  it('stops at the model-call cap, but only after pending tools are answered', () => {
    const events: AgentEvent[] = [start];
    for (let i = 0; i < DEFAULT_RUN_LIMITS.maxModelCalls; i++) {
      events.push(model('', [{ id: `c${i}`, name: 'x', arguments: `{"n":${i}}` }]));
      if (i < DEFAULT_RUN_LIMITS.maxModelCalls - 1) events.push(result(`c${i}`));
    }
    expect(next(events).do).toBe('tools');
    events.push(result(`c${DEFAULT_RUN_LIMITS.maxModelCalls - 1}`));
    expect(next(events)).toEqual({ do: 'finish', reason: 'max_calls', text: '' });
  });
  it('stops at the token cap', () => {
    const big: AgentEvent = { ...model('', [{ id: 'a', name: 'x' }]), inputTokens: 70_000 } as AgentEvent;
    expect(next([start, big, result('a')])).toEqual({ do: 'finish', reason: 'max_tokens', text: '' });
  });
  it('stops when the run has taken too long', () => {
    expect(next([start], DEFAULT_RUN_LIMITS.maxMs)).toEqual({ do: 'finish', reason: 'timeout', text: '' });
  });
  it('retries one model failure and stops at two in a row', () => {
    const err: AgentEvent = { kind: 'model_error', error: 'http' };
    expect(next([start, err])).toEqual({ do: 'model' });
    expect(next([start, err, err])).toEqual({ do: 'finish', reason: 'model_failed', text: '' });
  });
  it('stops when the model repeats the same call three times', () => {
    const events: AgentEvent[] = [start];
    for (const id of ['a', 'b', 'c'])
      events.push(model('', [{ id, name: 'x', arguments: '{"q":1}' }]), result(id));
    expect(next(events)).toEqual({ do: 'finish', reason: 'stuck', text: '' });
  });
});

describe('context', () => {
  it('replays the log in order and leaves bookkeeping out', () => {
    const events: AgentEvent[] = [
      start,
      { kind: 'model_error', error: 'timeout' },
      model('', [{ id: 'a', name: 'x' }]),
      { kind: 'tool_started', callId: 'a', name: 'x' },
      result('a', 'error'),
      model('done'),
    ];
    expect(toModelMessages(events)).toEqual([
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: '', toolCalls: [{ id: 'a', name: 'x', arguments: '{}' }] },
      { role: 'tool', toolCallId: 'a', content: 'ERROR: out' },
      { role: 'assistant', content: 'done', toolCalls: [] },
    ]);
  });
  it('never sends app-only data to the model', () => {
    const withData: AgentEvent = { ...result('a'), data: { results: ['secret'] } } as AgentEvent;
    expect(
      JSON.stringify(toModelMessages([start, model('', [{ id: 'a', name: 'x' }]), withData])),
    ).not.toContain('secret');
  });
  it('cuts long tool output and says so', () => {
    expect(capToolOutput('x'.repeat(10), 4)).toBe('xxxx\n[cut: 6 more characters]');
    expect(capToolOutput('short')).toBe('short');
  });
  it('validates stored events', () => {
    expect(agentEventSchema.safeParse(start).success).toBe(true);
    expect(agentEventSchema.safeParse({ kind: 'end', reason: 'nope', text: '' }).success).toBe(false);
  });
});
