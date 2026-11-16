import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { formatOwnerStats, ownerStats } from '../src/platform/owner-stats.ts';
import { openTestDatabases, resetUserData, type TestDatabases } from './db.ts';
import { extraction, fakeLlm } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

const NOTICE = '各位同学：高数第三章作业本周五 23:59 前交，纸质版交到讲台。';

/** `pnpm admin stats` (B14, ADR 0033): counts across students, never their text. */
describe('owner stats', () => {
  let dbs: TestDatabases;
  let llm: ReturnType<typeof fakeLlm>;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;

  const req = (user: TestUser, method: 'GET' | 'POST', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie: user.cookie }, ...(payload ? { payload } : {}) });

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    llm = fakeLlm();
    await app?.close();
    stack = await buildTestStack(dbs, { llm: llm.client });
    app = stack.app;
    a = await registerUser(app, dbs, 'alice');
    b = await registerUser(app, dbs, 'bob');
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('counts sign-ups, activity, the message-to-task path and failures', async () => {
    // Real clock here: a deadline far ahead, so the item is written (a past one is asked again).
    llm.push(extraction({ due_at: '2099-11-06T23:59:00+08:00' }));
    expect((await req(a, 'POST', '/api/messages', { text: NOTICE })).statusCode).toBe(202);
    await stack.drain();
    await dbs.owner.db.execute(
      sql`insert into llm_usage (user_id, model, status) values (${b.id}, 'test-model', 'error')`,
    );

    const now = new Date();
    const s = await ownerStats(dbs.system.db, now);
    expect(s.accounts).toMatchObject({ total: 2, newToday: 2, new7d: 2 });
    expect(s.accounts.byDay).toHaveLength(7);
    expect(s.accounts.byDay.at(-1)?.n).toBe(2);
    expect(s.active).toEqual({ today: 1, d7: 1 });
    // N17: the item is written at once, no card.
    expect(s.funnel7d).toMatchObject({ messagesIn: 1, proposals: 0, confirmed: 0, tasksCreated: 1 });
    expect(s.failures7d).toMatchObject({ messagesFailed: 0, modelErrors: 1 });
    expect(s.cost.todayInputTokens).toBeGreaterThan(0);
    const alice = s.perAccount.find((r) => r.loginIdentifier === a.loginIdentifier);
    expect(alice).toMatchObject({ messages7d: 1, openTasks: 1, completedTasks: 0 });
    expect(s.perAccount[0]?.loginIdentifier).toBe(a.loginIdentifier); // most recently active first

    const text = formatOwnerStats(s, { now, budgetFen: 30_000, staleAfterSeconds: 180 });
    expect(text).toContain('!! 近 7 天失败');
    expect(text).toContain('消息 1 → 新事项 1');
    expect(text).not.toContain('高数'); // counts only
  });

  it('pa_system can count but cannot read what students wrote', async () => {
    llm.push(extraction());
    await req(a, 'POST', '/api/messages', { text: NOTICE });
    await stack.drain();
    for (const query of [
      sql`select text from messages`,
      sql`select title from tasks`,
      sql`select extracted from task_proposals`,
      sql`select * from messages`,
    ]) {
      const err = await dbs.system.db.execute(query).then(
        () => null,
        (e: Error) => e,
      );
      expect(String((err?.cause as Error | undefined)?.message)).toMatch(/permission denied/);
    }
  });
});
