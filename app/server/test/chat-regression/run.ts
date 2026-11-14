import type { FastifyInstance } from 'fastify';
import type { LlmClient } from '../../src/platform/llm.ts';
import type { TestDatabases } from '../db.ts';
import { buildTestStack, registerUser, type TestUser } from '../isolation/harness.ts';
import type { Card, RegressionCase, Seen } from './cases.ts';

export interface TurnResult {
  readonly say: string;
  readonly replies: readonly string[];
  readonly problems: readonly string[];
}

/**
 * Plays one case through the real server code and database: each message is sent as the
 * student, understood as the worker would, and checked against what the chat page shows.
 * The clock starts at the case's time and moves one minute per message.
 */
export async function playCase(
  dbs: TestDatabases,
  c: RegressionCase,
  llm: LlmClient,
  onTurn?: (t: TurnResult) => void,
): Promise<TurnResult[]> {
  let clock = new Date(c.at);
  const stack = await buildTestStack(dbs, { llm, now: () => clock });
  const app: FastifyInstance = stack.app;
  const user: TestUser = await registerUser(app, dbs, 'replay');
  const get = async () =>
    (await app.inject({ method: 'GET', url: '/api/conversation', headers: { cookie: user.cookie } })).json()
      .messages as { direction: string; text: string; proposal: Card | null }[];
  const out: TurnResult[] = [];
  try {
    for (const turn of c.turns) {
      const before = (await get()).length;
      await app.inject({
        method: 'POST',
        url: '/api/messages',
        headers: { cookie: user.cookie },
        payload: { text: turn.say },
      });
      await stack.drain();
      const messages = await get();
      const replies = messages.slice(before + 1).map((m) => m.text);
      const seen: Seen = {
        cards: messages.flatMap((m) =>
          m.proposal && m.proposal.status !== 'superseded' ? [m.proposal] : [],
        ),
        lastReply: replies.at(-1) ?? '',
      };
      const r = { say: turn.say, replies, problems: turn.check?.(seen) ?? [] };
      out.push(r);
      onTurn?.(r);
      clock = new Date(clock.getTime() + 60_000);
    }
  } finally {
    await app.close();
  }
  return out;
}
