import type { LlmClient, LlmRequest, LlmResponse } from '../src/platform/llm.ts';
import { LlmError } from '../src/platform/llm.ts';

/** Scripted model: each call takes the next step; a string is the reply text, an Error is thrown. */
export type Step = string | object | Error;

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
      const text = typeof step === 'string' ? step : JSON.stringify(step);
      return { text, inputTokens: 3000, outputTokens: 400 };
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
