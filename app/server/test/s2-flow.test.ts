import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppDatabase, withUserScope } from '../src/platform/db.ts';
import { grantResetCard, monthlyUsageReport } from '../src/platform/llm-budget.ts';
import { unsafeCreateUserScope } from '../src/platform/scope.ts';
import { reserveModelCall } from '../src/platform/usage.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { extraction, fakeLlm, httpError, toolCall } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/** S2: text → understanding → proposal → confirm → task list, with metering and limits (F02, F04–F06, F13). */
const NOTICE = '各位同学：高数第三章作业本周五 23:59 前交，纸质版交到讲台。';

describe('S2 notice to task', () => {
  let dbs: TestDatabases;
  let clock: Date;
  let llm: ReturnType<typeof fakeLlm>;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;

  const req = (user: TestUser, method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie: user.cookie }, ...(payload ? { payload } : {}) });
  const send = (user: TestUser, text: string) => req(user, 'POST', '/api/messages', { text });
  const conversation = async (user: TestUser) =>
    (await req(user, 'GET', '/api/conversation')).json().messages;
  const lastReply = async (user: TestUser) => (await conversation(user)).at(-1);
  const taskList = async (user: TestUser, all = false) =>
    (await req(user, 'GET', `/api/tasks${all ? '?all=1' : ''}`)).json().tasks;
  const usageRows = async (userId: string) =>
    (
      await dbs.owner.db.execute<{
        message_id: string;
        status: string;
        input_tokens: number;
        estimated_cost_fen: string;
      }>(
        sql`select message_id, status, input_tokens, estimated_cost_fen from llm_usage where user_id = ${userId}`,
      )
    ).rows;

  async function rebuild(config = testConfig) {
    await app?.close();
    stack = await buildTestStack(dbs, { llm: llm.client, now: () => clock, config });
    app = stack.app;
  }

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    clock = new Date('2026-11-04T02:00:00Z'); // Wed 10:00 Shanghai
    llm = fakeLlm();
    await rebuild();
    a = await registerUser(app, dbs, 'alice');
    b = await registerUser(app, dbs, 'bob');
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('send → queued with ids only → proposal → confirm → task list (F02, F04, F05)', async () => {
    llm.push(extraction());
    const res = await send(a, NOTICE);
    expect(res.statusCode).toBe(202);
    expect(res.json()).toMatchObject({ duplicate: false, message: { direction: 'in', status: 'received' } });
    expect(stack.sent).toEqual([
      { name: 'understanding-process', data: { userId: a.id, messageId: res.json().message.id } },
    ]);
    expect(JSON.stringify(stack.sent)).not.toContain('高数');
    expect(await taskList(a)).toEqual([]); // nothing before confirmation

    await stack.drain();
    expect(llm.calls).toHaveLength(1);
    expect(llm.calls[0]?.user).toContain(NOTICE);
    expect(llm.calls[0]?.user).toContain('2026-11-04T10:00:00+08:00');
    expect(llm.calls[0]?.maxOutputTokens).toBe(800);

    const msgs = await conversation(a);
    expect(msgs.map((m: { direction: string }) => m.direction)).toEqual(['in', 'out']);
    expect(msgs[0].status).toBe('processed');
    const reply = msgs[1];
    expect(reply.text).toContain('高数作业第三章');
    expect(reply.text).toContain('11月6日 周五 23:59');
    expect(reply.proposal).toMatchObject({
      status: 'pending',
      needsInfo: false,
      fields: { type: 'submit', title: '高数作业第三章', dueAt: '2026-11-06T15:59:00.000Z' },
    });
    expect(await taskList(a)).toEqual([]); // still nothing: the student has not confirmed

    const confirm = await req(a, 'POST', `/api/proposals/${reply.proposal.id}/confirm`, {});
    expect(confirm.statusCode).toBe(200);
    expect(confirm.json()).toMatchObject({ state: 'planned', title: '高数作业第三章' });
    const tasks = await taskList(a);
    expect(tasks).toHaveLength(1);
    const events = await dbs.owner.db.execute(sql`select actor, event, to_state from task_events`);
    expect(events.rows).toEqual([{ actor: 'user', event: 'confirm', to_state: 'planned' }]);
    expect((await lastReply(a)).proposal.status).toBe('accepted');

    // Confirming twice changes nothing.
    const again = await req(a, 'POST', `/api/proposals/${reply.proposal.id}/confirm`, {});
    expect(again.statusCode).toBe(409);
    expect(await taskList(a)).toHaveLength(1);

    // Metering: one row, tokens and cost, no text (ADR 0014).
    const rows = await usageRows(a.id);
    expect(rows).toEqual([
      { message_id: res.json().message.id, status: 'ok', input_tokens: 3000, estimated_cost_fen: '2.6000' },
    ]);
  });

  it('confirm with edits, reject, and a double confirm in parallel creates one task', async () => {
    llm.push(
      extraction(),
      extraction({ title: '英语听力', type: 'attend', due_at: '2026-11-05T14:00:00+08:00' }),
    );
    await send(a, NOTICE);
    await send(a, '明天下午两点英语听力考试');
    await stack.drain();
    const proposals = (await conversation(a)).filter((m: { proposal: unknown }) => m.proposal);
    const [first, second] = proposals.map((m: { proposal: { id: string } }) => m.proposal.id);

    const edited = { ...proposals[0].proposal.fields, location: '教学楼 A101' };
    const results = await Promise.all([
      req(a, 'POST', `/api/proposals/${first}/confirm`, { fields: edited }),
      req(a, 'POST', `/api/proposals/${first}/confirm`, { fields: edited }),
    ]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(await taskList(a)).toMatchObject([{ location: '教学楼 A101' }]);
    expect((await req(a, 'POST', `/api/proposals/${second}/reject`)).statusCode).toBe(204);
    expect(await taskList(a)).toHaveLength(1);
    const statuses = (await conversation(a)).flatMap((m: { proposal: { status: string } | null }) =>
      m.proposal ? [m.proposal.status] : [],
    );
    expect(statuses).toEqual(['edited', 'rejected']);
  });

  it('message-level dedup: the same notice forwarded again makes no new message or model call (F06)', async () => {
    llm.push(extraction());
    await send(a, NOTICE);
    await stack.drain();
    const exact = await send(a, NOTICE);
    expect(exact.statusCode).toBe(200);
    expect(exact.json()).toMatchObject({ duplicate: true, message: { status: 'processed' } });
    expect(stack.sent).toHaveLength(0);
    // Extra whitespace and line breaks are the same notice.
    const spaced = await send(a, `\n${NOTICE.replace('，', '，\n\n')}   `);
    expect(spaced.json().duplicate).toBe(true);
    expect(stack.sent).toHaveLength(0);
    expect(llm.calls).toHaveLength(1);
    // Another student sending the same text is not a duplicate of A's.
    llm.push(extraction());
    expect((await send(b, NOTICE)).json().duplicate).toBe(false);
  });

  it('task-level dedup: a re-worded notice of an open task is "duplicate" or an update, never a second task (F06)', async () => {
    llm.push(extraction());
    await send(a, NOTICE);
    await stack.drain();
    const p1 = (await lastReply(a)).proposal;
    await req(a, 'POST', `/api/proposals/${p1.id}/confirm`, {});

    // Same task, other words, nothing new.
    llm.push(extraction({ title: '高数作业 第三章！', requirements: null }));
    await send(a, '提醒：高数第三章作业周五交');
    await stack.drain();
    const dup = await lastReply(a);
    expect(dup.proposal).toMatchObject({
      status: 'duplicate',
      targetTaskId: p1.id ? expect.any(String) : null,
    });
    expect(dup.text).toContain('已经在列表里');

    // Same task, new place: an update proposal that keeps the old requirements.
    llm.push(extraction({ location: '数学楼 201', requirements: null }));
    await send(a, '高数第三章作业改为交到数学楼 201');
    await stack.drain();
    const upd = await lastReply(a);
    expect(upd.proposal).toMatchObject({
      status: 'pending',
      fields: { location: '数学楼 201', requirements: '纸质版交到讲台' },
    });
    expect(upd.text).toContain('更新');
    await req(a, 'POST', `/api/proposals/${upd.proposal.id}/confirm`, {});
    const tasks = await taskList(a);
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({ location: '数学楼 201', state: 'planned' });
    const events = await dbs.owner.db.execute<{ event: string }>(
      sql`select event from task_events order by at, event`,
    );
    expect(events.rows.map((r) => r.event).sort()).toEqual(['confirm', 'edit']);
  });

  it('low confidence asks a question; the answer changes the same card (F04, chat round 2)', async () => {
    llm.push(
      extraction({
        due_at: null,
        confidence: { type: 0.9, title: 0.9, due_at: 0, location: 0 },
        question: null,
      }),
    );
    await send(a, '高数作业记得交');
    await stack.drain();
    const ask = await lastReply(a);
    expect(ask.proposal).toMatchObject({
      needsInfo: true,
      question: '截止时间是什么时候？',
      fields: { dueAt: null },
    });
    expect(ask.text).toContain('截止时间是什么时候？');

    // The model sees the waiting card, with its question, and changes it by its number.
    llm.push(toolCall('write_items', { items: [{ card: 1, due_at: '2026-11-06T23:59:00+08:00' }] }));
    await send(a, '周五晚上 23:59');
    await stack.drain();
    expect(llm.calls[1]?.user).toContain('<open_cards>\n[1] task | title 高数作业第三章');
    expect(llm.calls[1]?.user).toContain('截止时间是什么时候？');
    // One thing, one card: the card was changed in place, no second card.
    const cards = (await conversation(a)).flatMap(
      (m: { proposal: { status: string; needsInfo: boolean; fields: { dueAt: string } } | null }) =>
        m.proposal ? [m.proposal] : [],
    );
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      status: 'pending',
      needsInfo: false,
      fields: { dueAt: '2026-11-06T15:59:00.000Z' },
    });
    expect((await lastReply(a)).text).toContain('已更新卡片「高数作业第三章」：截止：无 → 11月6日 23:59');
    // The answer counted as a model-processed message (ADR 0014).
    expect(new Set((await usageRows(a.id)).map((r) => r.message_id)).size).toBe(2);
  });

  it('not a task: the model answers in words, no proposal', async () => {
    llm.push('不客气！需要我帮你整理通知吗？');
    await send(a, '谢谢老师！');
    await stack.drain();
    const reply = await lastReply(a);
    expect(reply.proposal).toBeNull();
    expect(reply.text).toBe('不客气！需要我帮你整理通知吗？');
  });

  it('retries once on a bad reply or a model error, counts the message once, then fails and can be reprocessed', async () => {
    llm.push(toolCall('find_my_tasks', { kind: 'nope' }), extraction());
    await send(a, NOTICE);
    await stack.drain();
    expect((await lastReply(a)).proposal.status).toBe('pending');

    llm.push(httpError(), toolCall('find_my_tasks', { kind: 'maybe' }));
    const m2 = (await send(a, '另一条通知：周四下午班会')).json().message.id;
    await stack.drain();
    expect(llm.calls).toHaveLength(4);
    expect((await lastReply(a)).text).toContain('没能理解');
    const conv = await conversation(a);
    expect(conv.find((m: { id: string }) => m.id === m2).status).toBe('failed');
    const rows = await usageRows(a.id);
    expect(
      rows
        .filter((r) => r.message_id === m2)
        .map((r) => r.status)
        .sort(),
    ).toEqual(['error', 'ok']);

    llm.push(extraction({ title: '班会', type: 'attend', due_at: '2026-11-05T16:00:00+08:00' }));
    expect((await req(a, 'POST', `/api/messages/${m2}/reprocess`)).statusCode).toBe(202);
    await stack.drain();
    expect((await lastReply(a)).proposal.fields.title).toBe('班会');
    expect((await req(a, 'POST', `/api/messages/${m2}/reprocess`)).statusCode).toBe(409); // processed now
    const usage = (await req(a, 'GET', '/api/usage')).json();
    expect(usage.day.used).toBe(2); // two messages, however many calls
  });

  it('without a model key the message is saved and the student is told', async () => {
    const stackNoModel = await buildTestStack(dbs, { llm: null, now: () => clock });
    await stackNoModel.app.inject({
      method: 'POST',
      url: '/api/messages',
      headers: { cookie: a.cookie },
      payload: { text: NOTICE },
    });
    await stackNoModel.drain();
    const msgs = (
      await stackNoModel.app.inject({
        method: 'GET',
        url: '/api/conversation',
        headers: { cookie: a.cookie },
      })
    ).json().messages;
    expect(msgs.map((m: { status: string | null }) => m.status)).toEqual(['failed', null]);
    expect(msgs[1].text).toContain('暂时不可用');
    await stackNoModel.app.close();
  });

  describe('usage limits (F13, ADR 0014)', () => {
    const limited = { ...testConfig, LLM_DAILY_LIMIT: 2, LLM_WEEKLY_LIMIT: 3 };

    it('reset card (ADR 0030): counters start again for that student only; counted in the usage report', async () => {
      await rebuild(limited);
      llm.push(extraction({ title: 'a1' }), extraction({ title: 'a2' }), extraction({ title: 'b1' }));
      await send(a, 'n1');
      await send(a, 'n2');
      await send(b, 'm1');
      await stack.drain();
      expect((await req(a, 'GET', '/api/usage')).json().day.used).toBe(2);

      clock = new Date(clock.getTime() + 60_000);
      expect(await grantResetCard(dbs.system.db, a.loginIdentifier, clock)).toBe(1);
      expect(await grantResetCard(dbs.system.db, 'nobody@x.cn', clock)).toBeNull();
      const usage = (await req(a, 'GET', '/api/usage')).json();
      expect(usage.day.used).toBe(0);
      expect(usage.week.used).toBe(0);
      // B is unaffected.
      expect((await req(b, 'GET', '/api/usage')).json().day.used).toBe(1);

      clock = new Date(clock.getTime() + 60_000);
      llm.push(extraction({ title: 'a3' }));
      await send(a, 'n3');
      await stack.drain();
      expect((await lastReply(a)).proposal.fields.title).toBe('a3');
      expect((await req(a, 'GET', '/api/usage')).json().day.used).toBe(1);

      const report = await monthlyUsageReport(dbs.system.db, clock);
      expect(report.find((r) => r.loginIdentifier === a.loginIdentifier)).toMatchObject({
        resets: 1,
        messages: 3,
      });
      expect(report.find((r) => r.loginIdentifier === b.loginIdentifier)).toMatchObject({ resets: 0 });
    });

    it('daily cap: the third message is saved, the student sees the limit and reset time; other students are unaffected', async () => {
      await rebuild(limited);
      llm.push(extraction({ title: 'a1' }), extraction({ title: 'a2' }));
      await send(a, 'n1');
      await send(a, 'n2');
      await send(a, 'n3');
      await stack.drain();
      expect(llm.calls).toHaveLength(2);
      const conv = await conversation(a);
      expect(
        conv
          .filter((m: { direction: string }) => m.direction === 'in')
          .map((m: { status: string }) => m.status),
      ).toEqual(['processed', 'processed', 'limited']);
      expect((await lastReply(a)).text).toBe(
        '今天的自动识别次数（2 条）已用完，11月5日 周四 00:00 恢复。消息已保存，你可以手动添加任务，或恢复后重新识别。想马上继续用，可以在小红书群里领一张重置卡。',
      );
      const usage = (await req(a, 'GET', '/api/usage')).json();
      expect(usage).toEqual({
        day: { used: 2, limit: 2, resetsAt: '2026-11-04T16:00:00.000Z' },
        week: { used: 2, limit: 3, resetsAt: '2026-11-08T16:00:00.000Z' },
      });

      // B has their own quota.
      llm.push(extraction({ title: 'b1' }));
      await send(b, 'n1');
      await stack.drain();
      expect((await lastReply(b)).proposal.fields.title).toBe('b1');

      // Capped: task list, manual task, edit, done and cancel keep working (no model call).
      const manual = await req(a, 'POST', '/api/tasks', {
        fields: { type: 'collect', title: '取快递', dueAt: null, location: '菜鸟驿站', requirements: null },
      });
      expect(manual.statusCode).toBe(201);
      const id = manual.json().id;
      const edit = await req(a, 'PATCH', `/api/tasks/${id}`, {
        fields: {
          type: 'collect',
          title: '取快递',
          dueAt: '2026-11-04T12:00:00.000Z',
          location: '菜鸟驿站',
          requirements: null,
        },
      });
      expect(edit.json()).toMatchObject({ dueAt: '2026-11-04T12:00:00.000Z', state: 'planned' });
      expect((await req(a, 'POST', `/api/tasks/${id}/done`)).json()).toMatchObject({
        state: 'completed',
        evidenceLevel: 'user_confirmed',
      });
      expect((await req(a, 'POST', `/api/tasks/${id}/cancel`)).statusCode).toBe(409); // terminal
      expect(await taskList(a)).toEqual([]);
      expect(await taskList(a, true)).toHaveLength(1);
      expect(llm.calls).toHaveLength(3);

      // After the daily reset the limited message can be reprocessed.
      clock = new Date('2026-11-04T16:00:01Z');
      llm.push(extraction({ title: 'a3' }));
      const limitedId = conv[2].id;
      expect((await req(a, 'POST', `/api/messages/${limitedId}/reprocess`)).statusCode).toBe(202);
      await stack.drain();
      expect((await lastReply(a)).proposal.fields.title).toBe('a3');

      // Weekly cap (3) is now reached even though the day is fresh.
      await send(a, 'n4');
      await stack.drain();
      expect((await lastReply(a)).text).toContain(
        '本周的自动识别次数（3 条）已用完，11月9日 周一 00:00 恢复',
      );
    });

    it('parallel messages cannot pass the cap', async () => {
      const scope = unsafeCreateUserScope(a.id);
      const ids = await withUserScope(dbs.app.db, scope, async (tx) => {
        const out: string[] = [];
        for (let i = 0; i < 6; i++) {
          const r = await tx.execute<{ id: string }>(
            sql`insert into messages (user_id, direction, channel, text, status) values (${a.id}, 'in', 'webapp', 'x', 'processing') returning id`,
          );
          out.push(r.rows[0]?.id as string);
        }
        return out;
      });
      const pool = createAppDatabase(dbs.urls.app, { max: 6 });
      try {
        const results = await Promise.all(
          ids.map((messageId) =>
            reserveModelCall(scope, pool.db, {
              messageId,
              model: 'm',
              limits: { daily: 3, weekly: 50 },
              now: clock,
            }),
          ),
        );
        expect(results.filter((r) => r.ok)).toHaveLength(3);
      } finally {
        await pool.close();
      }
    });

    it('global monthly budget breaker stops model calls for everyone', async () => {
      await rebuild({ ...testConfig, LLM_MONTHLY_BUDGET_FEN: 100 });
      await dbs.owner.db.execute(
        sql`insert into llm_usage (user_id, model, status, estimated_cost_fen, at) values (${b.id}, 'm', 'ok', 100, ${clock})`,
      );
      await send(a, NOTICE);
      await stack.drain();
      expect(llm.calls).toHaveLength(0);
      expect((await lastReply(a)).text).toContain('本月额度已满');
      expect((await conversation(a))[0].status).toBe('limited');
      // Next month it works again.
      clock = new Date('2026-12-01T00:00:00Z');
      llm.push(extraction());
      await send(a, '新的一条通知');
      await stack.drain();
      expect(llm.calls).toHaveLength(1);
    });
  });

  describe('two-user isolation for S2 routes (F01)', () => {
    it("B cannot see, confirm, reject or reprocess A's messages, or change A's tasks", async () => {
      llm.push(extraction(), extraction({ title: '另一件事', due_at: '2026-11-07T12:00:00+08:00' }));
      const m1 = (await send(a, NOTICE)).json().message.id;
      await send(a, '另一件事周六中午前完成');
      await stack.drain();
      const props = (await conversation(a)).filter((m: { proposal: unknown }) => m.proposal);
      const p1 = props[0].proposal.id;
      const p2 = props[1].proposal.id;
      const task = (await req(a, 'POST', `/api/proposals/${p1}/confirm`, {})).json();

      expect(await conversation(b)).toEqual([]);
      expect(await taskList(b, true)).toEqual([]);
      expect((await req(b, 'POST', `/api/proposals/${p2}/confirm`, {})).statusCode).toBe(404);
      expect((await req(b, 'POST', `/api/proposals/${p2}/reject`)).statusCode).toBe(404);
      expect((await req(b, 'POST', `/api/messages/${m1}/reprocess`)).statusCode).toBe(409);
      expect(
        (await req(b, 'PATCH', `/api/tasks/${task.id}`, { fields: { ...task, title: 'hacked' } })).statusCode,
      ).toBe(404);
      expect((await req(b, 'POST', `/api/tasks/${task.id}/cancel`)).statusCode).toBe(404);
      expect((await req(b, 'POST', `/api/tasks/${task.id}/done`)).statusCode).toBe(404);
      expect((await req(b, 'GET', '/api/usage')).json().day.used).toBe(0);
      // A's data is unchanged.
      expect(await taskList(a)).toMatchObject([{ id: task.id, title: '高数作业第三章', state: 'planned' }]);
      expect(
        (await conversation(a)).find((m: { proposal: { id: string } | null }) => m.proposal?.id === p2)
          .proposal.status,
      ).toBe('pending');
    });

    it("a forged job payload for another user cannot reach A's message", async () => {
      llm.push(extraction());
      const m1 = (await send(a, NOTICE)).json().message.id;
      stack.sent.length = 0;
      const outcome = await stack.services.understanding.process(unsafeCreateUserScope(b.id), m1);
      expect(outcome).toBe('skipped');
      expect(llm.calls).toHaveLength(0);
    });
  });

  it('llm_usage holds no message text (schema)', async () => {
    const cols = await dbs.owner.db.execute<{ column_name: string }>(
      sql`select column_name from information_schema.columns where table_name = 'llm_usage' order by column_name`,
    );
    expect(cols.rows.map((r) => r.column_name)).toEqual([
      'at',
      'estimated_cost_fen',
      'id',
      'images',
      'input_tokens',
      'message_id',
      'model',
      'output_tokens',
      'status',
      'user_id',
    ]);
  });
});
