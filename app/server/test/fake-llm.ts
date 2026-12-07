import type { LlmClient, LlmRequest, LlmResponse } from '../src/platform/llm.ts';
import { LlmError } from '../src/platform/llm.ts';

/** Scripted model: each call takes the next step; a string is the reply text, an Error is thrown. */
export type Step = string | object | Error;

/** A scripted tool call (used when the request carries `tools`). */
export const toolCall = (name: string, args: object) => ({ __toolCall: { name, args } });
/** The model writes one new item with `write_items` (ADR 0035 round 2). */
export const newItem = (item: object) => ({ items: [{ match: null, ...item }] });

/** A tool call whose arguments are this exact text, valid JSON or not (B17). */
export const rawToolCall = (name: string, raw: string) => ({ __rawToolCall: { name, raw } });

/** Several tool calls in one model turn (agent runtime). */
export const toolCalls = (...calls: { name: string; args: object }[]) => ({ __toolCalls: calls });
/** Words and tool calls in one model turn. */
export const wordsAndCalls = (text: string, ...calls: { name: string; args: object }[]) => ({
  __toolCalls: calls,
  __text: text,
});

export function fakeLlm(steps: Step[] = [], model = 'fake-model') {
  const calls: LlmRequest[] = [];
  const queue = [...steps];
  const client: LlmClient = {
    model,
    async complete(req): Promise<LlmResponse> {
      calls.push(req);
      const step = queue.shift();
      if (step === undefined) throw new Error('fake model: no scripted step left');
      if (step instanceof Error) throw step;
      const usage = { inputTokens: 3000, outputTokens: 400 };
      if (typeof step === 'object' && '__toolCall' in step) {
        const { name, args } = (step as ReturnType<typeof toolCall>).__toolCall;
        return { text: '', toolCalls: [{ name, arguments: JSON.stringify(args) }], ...usage };
      }
      if (typeof step === 'object' && '__rawToolCall' in step) {
        const { name, raw } = (step as ReturnType<typeof rawToolCall>).__rawToolCall;
        return { text: '', toolCalls: [{ name, arguments: raw }], ...usage };
      }
      if (typeof step === 'object' && '__toolCalls' in step) {
        const list = (step as ReturnType<typeof toolCalls>).__toolCalls;
        return {
          text: (step as { __text?: string }).__text ?? '',
          toolCalls: list.map((c) => ({ name: c.name, arguments: JSON.stringify(c.args) })),
          ...usage,
        };
      }
      // With tools, a scripted extraction means "the model called write_items" for one new item.
      if (req.tools && typeof step === 'object' && (step as { is_task?: unknown }).is_task === true) {
        const { is_task: _t, answers_previous: _a, ...item } = step as Record<string, unknown>;
        const args = { items: [{ match: null, ...item }] };
        return { text: '', toolCalls: [{ name: 'write_items', arguments: JSON.stringify(args) }], ...usage };
      }
      const text = typeof step === 'string' ? step : JSON.stringify(step);
      return { text, ...usage };
    },
  };
  return { client, calls, push: (...s: Step[]) => queue.push(...s), remaining: () => queue.length };
}

export const httpError = () => new LlmError('http', 503);

/** A valid extraction reply. */
export function extraction(over: Record<string, unknown> = {}) {
  return {
    is_task: true,
    answers_previous: false,
    type: 'submit',
    title: '高数作业第三章',
    due_at: '2026-11-06T23:59:00+08:00',
    location: null,
    requirements: '纸质版交到讲台',
    confidence: { type: 0.95, title: 0.9, due_at: 0.95, location: 0 },
    question: null,
    ...over,
  };
}
