import type { ItemsReplyView } from '@pa/domain';
import type { FastifyInstance } from 'fastify';
import type { LlmClient } from '../../src/platform/llm.ts';
import { type TestDatabases, testConfig } from '../db.ts';
import { buildTestStack, registerUser, type TestUser } from '../isolation/harness.ts';
import type { Item, RegressionCase, Seen } from './cases.ts';

export interface TurnResult {
  readonly say: string;
  readonly replies: readonly string[];
  readonly problems: readonly string[];
}

/**
 * Plays one case through the real server code and database: each message is sent as the
 * student, understood as the worker would, and checked against what the student sees (the
 * replies and their day views, and the calendar). A turn with `tap: 'undo'` presses 「撤销」
 * under the reply to the previous message instead of sending one. The clock starts at the
 * case's time and moves one minute per turn, or the turn's `afterMinutes`.
 */
export async function playCase(
  dbs: TestDatabases,
  c: RegressionCase,
  llm: LlmClient,
  onTurn?: (t: TurnResult) => void,
  /** Put the student on `PROACTIVE_USER_IDS`: `remember` and the read path are on. */
  onList = false,
): Promise<TurnResult[]> {
  let clock = new Date(c.at);
  let stack = await buildTestStack(dbs, { llm, now: () => clock });
  const user: TestUser = await registerUser(stack.app, dbs, 'replay');
  if (onList) {
    // The list is read when the stack starts: start it again with the student on it.
    await stack.app.close();
    stack = await buildTestStack(dbs, {
      llm,
      now: () => clock,
      config: { ...testConfig, PROACTIVE_USER_IDS: [user.id] },
    });
  }
  const app: FastifyInstance = stack.app;
  const get = async (url: string) =>
    (await app.inject({ method: 'GET', url, headers: { cookie: user.cookie } })).json();
  const conversation = async () =>
    (await get('/api/conversation')).messages as {
      id: string;
      direction: string;
      text: string;
      items: ItemsReplyView | null;
    }[];
  const out: TurnResult[] = [];
  let lastStudentMessage: string | null = null;
  try {
    for (const [i, turn] of c.turns.entries()) {
      if (i > 0 && turn.afterMinutes) clock = new Date(clock.getTime() + (turn.afterMinutes - 1) * 60_000);
      const before = (await conversation()).length;
      if (turn.tap === 'undo') {
        await app.inject({
          method: 'POST',
          url: `/api/messages/${lastStudentMessage}/undo`,
          headers: { cookie: user.cookie },
        });
      } else {
        const sent = await app.inject({
          method: 'POST',
          url: '/api/messages',
          headers: { cookie: user.cookie },
          payload: { text: turn.say },
        });
        lastStudentMessage = sent.json().message.id;
        await stack.drain();
      }
      const messages = await conversation();
      const replies = messages.slice(before + 1).map((m) => m.text);
      const outs = messages.filter((m) => m.direction === 'out');
      const seen: Seen = {
        items: ((await get('/api/tasks')).tasks as Item[]).filter((t) => t.state !== 'completed'),
        lastReply: replies.at(-1) ?? '',
        replyItems: outs.map((m) => m.items),
        last: turn.tap ? (outs.at(-1)?.items ?? null) : (messages.slice(before + 1).at(-1)?.items ?? null),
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
