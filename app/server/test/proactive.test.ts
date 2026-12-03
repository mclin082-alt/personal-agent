import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PushSend } from '../src/modules/push/index.ts';
import { unsafeCreateUserScope } from '../src/platform/scope.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { fakeLlm, toolCall } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/** The proactive loop and `remember` (ADR 0041, docs/design/agent/proactive.md), against PostgreSQL. */
describe('proactive loop', () => {
  let dbs: TestDatabases;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;
  let clock: Date;
  let llm: ReturnType<typeof fakeLlm>;
  let pushes: { endpoint: string; payload: { title: string; body: string; url: string } }[];

  const sh = (iso: string) => new Date(`${iso}+08:00`);
  const at = (iso: string) => {
    clock = sh(iso);
  };
  const req = (user: TestUser, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie: user.cookie }, ...(payload ? { payload } : {}) });
  const tick = () => stack.services.proactive.tickFor(unsafeCreateUserScope(a.id));
  const state = async (user: TestUser) => (await req(user, 'GET', '/api/proactive')).json();
  const conversation = async (user: TestUser) =>
    (await req(user, 'GET', '/api/conversation')).json().messages;
  const handoff = (title: string, body: string) => ({
    handoff: { title, body, why_now: '今晚准备，明早就能用', expires_at: null },
    note: null,
  });
  const send = (reason = '明早要用，现在给正好') => ({ decision: 'send', reason_code: 'useful_now', reason });

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    pushes = [];
    at('2026-12-02T07:00:00');
    llm = fakeLlm();
    const pushSend: PushSend = async (to, payload) => {
      pushes.push({ endpoint: to.endpoint, payload: JSON.parse(payload) });
      return { statusCode: 201 };
    };
    const config = { ...testConfig, VAPID_PRIVATE_KEY: Buffer.alloc(32, 7).toString('base64url') };
    // Users first, then the stack again with Alice on the list (the list is read at start).
    await app?.close();
    stack = await buildTestStack(dbs, { llm: llm.client, now: () => clock, pushSend, config });
    a = await registerUser(stack.app, dbs, 'alice');
    b = await registerUser(stack.app, dbs, 'bob');
    await stack.app.close();
    stack = await buildTestStack(dbs, {
      llm: llm.client,
      now: () => clock,
      pushSend,
      config: { ...config, PROACTIVE_USER_IDS: [a.id] },
    });
    app = stack.app;
    await req(a, 'POST', '/api/reminders/subscribe', {
      subscription: { endpoint: 'https://web.push.apple.com/a1', keys: { p256dh: 'p', auth: 'x' } },
      label: 'iPhone',
    });
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  describe('remember (ADR 0043: the memory document)', () => {
    it('notes a line from chat, says so, and the next chat sees it in the document', async () => {
      llm.push(toolCall('remember', { add: '这周感冒，在家休息', section: '近况', replace: null }));
      await req(a, 'POST', '/api/messages', { text: '我这周感冒了在家休息' });
      await stack.drain();
      expect(llm.calls.at(-1)?.tools?.map((t) => t.name)).toContain('remember');
      expect((await conversation(a)).at(-1).text).toBe('记下了：这周感冒，在家休息');
      const files = (await req(a, 'GET', '/api/memories')).json().memories;
      expect(files).toEqual([
        expect.objectContaining({
          name: 'memory',
          title: '我的记忆',
          body: '## 近况\n- 这周感冒，在家休息（12月2日）',
        }),
      ]);

      // The cold is better: the model replaces the line by its text; its words come too.
      llm.push({
        __toolCall: { name: 'remember', args: { add: '感冒好了', section: '近况', replace: '这周感冒' } },
      });
      at('2026-12-04T09:00:00');
      await req(a, 'POST', '/api/messages', { text: '感冒好了' });
      await stack.drain();
      expect(llm.calls.at(-1)?.system).toContain(
        '<memory name="memory">\n## 近况\n- 这周感冒，在家休息（12月2日）\n</memory>',
      );
      expect((await conversation(a)).at(-1).text).toBe('已更新：感冒好了（替换了：这周感冒，在家休息）');
    });

    it('is offered to students off the list too; the read path is not', async () => {
      llm.push('你好');
      await req(b, 'POST', '/api/messages', { text: '我这周感冒了' });
      await stack.drain();
      expect(llm.calls.at(-1)?.tools?.map((t) => t.name)).toContain('remember');
      expect(llm.calls.at(-1)?.system).toContain('remember:');
      expect(llm.calls.at(-1)?.system).not.toContain('Background for this student');
    });
  });

  describe('read path (background)', () => {
    const addTask = (user: TestUser, title: string, dueIso: string, startIso: string | null = null) =>
      req(user, 'POST', '/api/tasks', {
        fields: {
          type: startIso ? 'attend' : 'submit',
          title,
          dueAt: sh(dueIso).toISOString(),
          startAt: startIso ? sh(startIso).toISOString() : null,
          location: null,
          requirements: null,
        },
      });

    it('every open item, read-only, and the rules to answer from it, with no tool call', async () => {
      at('2026-11-29T10:00:00');
      await addTask(a, '奖学金材料交给导员', '2026-12-05T17:00:00');
      await addTask(a, '高数作业第三章', '2026-11-30T23:59:00');
      at('2026-12-02T20:00:00');
      llm.push('按你周五 17:00 前要交奖学金材料来看：还没到截止，可以再等等导员。');
      await req(a, 'POST', '/api/messages', { text: '导员回了吗' });
      await stack.drain();
      const call = llm.calls.at(-1);
      expect(call?.system).toContain('Background for this student');
      expect(call?.user).toContain('<background_items>');
      expect(call?.user).toContain('待办 | 奖学金材料交给导员 | 截止 12月5日 周六 17:00');
      expect(call?.user).toContain('高数作业第三章 | 截止 11月30日 周一 23:59（已过期）');
      expect((await conversation(a)).at(-1).text).toContain('奖学金材料');
    });

    it('an item numbered in this conversation is not listed again as background', async () => {
      llm.push(
        toolCall('write_items', {
          items: [{ kind: 'task', type: 'submit', title: '实验报告', due_at: '2026-12-03T18:00:00+08:00' }],
        }),
      );
      await req(a, 'POST', '/api/messages', { text: '明天六点前交实验报告' });
      await stack.drain();
      llm.push('好的');
      at('2026-12-02T07:05:00');
      await req(a, 'POST', '/api/messages', { text: '来得及吗' });
      await stack.drain();
      const user = llm.calls.at(-1)?.user ?? '';
      expect(user).toContain('<items_in_conversation>');
      expect(user).not.toContain('<background_items>');
    });

    it('is given only to students on the list', async () => {
      await addTask(b, '奖学金材料交给导员', '2026-12-05T17:00:00');
      llm.push('你指的是哪件事？');
      await req(b, 'POST', '/api/messages', { text: '导员回了吗' });
      await stack.drain();
      expect(llm.calls.at(-1)?.user).not.toContain('<background_items>');
      expect(llm.calls.at(-1)?.system).not.toContain('Background for this student');
    });
  });

  describe('looks', () => {
    it('nothing worth it: one skip row with the reason, no message, no push', async () => {
      at('2026-12-02T07:39:00');
      expect(await tick()).toBeNull();
      at('2026-12-02T07:41:00');
      llm.push({ handoff: null, note: '今天没有新情况' });
      expect(await tick()).toMatchObject({
        trigger: 'morning',
        decision: 'skip',
        reasonCode: 'nothing',
        reason: '今天没有新情况',
      });
      // Once per slot.
      at('2026-12-02T07:46:00');
      expect(await tick()).toBeNull();
      expect(llm.calls).toHaveLength(1);
      expect(await conversation(a)).toEqual([]);
      expect(pushes).toEqual([]);
    });

    it('a finished result that passes the gate goes to chat and the phone, and is logged', async () => {
      await req(a, 'POST', '/api/tasks', {
        fields: {
          type: 'submit',
          title: '高数作业第三章',
          dueAt: sh('2026-12-02T23:59:00').toISOString(),
          startAt: null,
          location: null,
          requirements: '手写拍照',
        },
      });
      at('2026-12-02T07:41:00');
      llm.push(
        handoff('今晚的高数作业', '截止今晚 23:59，手写拍照。\n建议 19:00–20:30 做完，20:40 拍照上传。'),
        send(),
      );
      const run = await tick();
      expect(run).toMatchObject({ decision: 'send', reasonCode: 'useful_now', title: '今晚的高数作业' });

      // Both calls saw the same state; the items are data.
      const [prep, gate] = llm.calls;
      expect(prep?.system).toContain('Nothing is a good outcome');
      expect(prep?.user).toContain('This is the morning look');
      // ADR 0045: it writes in its own voice.
      expect(prep?.user).toContain('<your_own_files>\n<identity file="IDENTITY.md">');
      expect(prep?.user).toMatch(
        /<items>\n待办 \| 高数作业第三章 \| 截止 12月2日 周三 23:59 \| 要求 手写拍照\n<\/items>/,
      );
      expect(gate?.system).toContain('Default to skip');
      expect(gate?.user).toContain('<candidate>');

      const last = (await conversation(a)).at(-1);
      expect(last).toMatchObject({ direction: 'out', proactiveRunId: run?.id });
      expect(last.text).toBe(
        '今晚的高数作业\n截止今晚 23:59，手写拍照。\n建议 19:00–20:30 做完，20:40 拍照上传。',
      );
      expect(pushes).toEqual([
        expect.objectContaining({
          payload: expect.objectContaining({ title: '今晚的高数作业', url: `/?proactive=${run?.id}` }),
        }),
      ]);

      expect((await req(a, 'POST', `/api/proactive/runs/${run?.id}/opened`)).statusCode).toBe(204);
      expect(
        (await req(a, 'POST', `/api/proactive/runs/${run?.id}/feedback`, { feedback: 'useful' })).statusCode,
      ).toBe(204);
      // Bob cannot touch Alice's run.
      expect(
        (await req(b, 'POST', `/api/proactive/runs/${run?.id}/feedback`, { feedback: 'not_useful' }))
          .statusCode,
      ).toBe(404);
      const s = await state(a);
      expect(s.runs[0]).toMatchObject({
        id: run?.id,
        decision: 'send',
        feedback: 'useful',
        openedAt: expect.any(String),
      });

      // The next look sees what was sent and that it was useful.
      at('2026-12-02T20:41:00');
      llm.push({ handoff: null, note: '早上发过了' });
      await tick();
      expect(llm.calls.at(-1)?.user).toMatch(
        /<sent_recently>\n12月2日 周三 07:41 \| 今晚的高数作业 \| .* \| 学生说有用\n<\/sent_recently>/,
      );
    });

    it('the gate can hold it back; what was prepared stays in the log', async () => {
      at('2026-12-02T07:41:00');
      llm.push(handoff('今天的安排', '三件事按顺序……'), {
        decision: 'skip',
        reason_code: 'reason_gone',
        reason: '你说在休息',
      });
      expect(await tick()).toMatchObject({
        decision: 'skip',
        reasonCode: 'reason_gone',
        reason: '你说在休息',
        title: '今天的安排',
      });
      expect(await conversation(a)).toEqual([]);
    });

    it('a reply that cannot be used twice is a failed row, not a message', async () => {
      at('2026-12-02T07:41:00');
      llm.push('not json', '{"handoff": {"title": ""}}');
      expect(await tick()).toMatchObject({ decision: 'failed', reasonCode: 'prepare_unusable' });
    });

    it('hard gates: a pause blocks with a row; off runs nothing at all', async () => {
      const settings = {
        off: false,
        pausedUntil: sh('2026-12-03T00:00:00').toISOString(),
        looks: ['morning'],
        afterConversations: true,
        preferences: '',
      };
      expect((await req(a, 'PUT', '/api/proactive/settings', settings)).statusCode).toBe(200);
      at('2026-12-02T07:41:00');
      expect(await tick()).toMatchObject({
        decision: 'blocked',
        reasonCode: 'paused',
        reason: '你暂停了主动消息。',
      });
      expect(llm.calls).toHaveLength(0);

      await req(a, 'PUT', '/api/proactive/settings', { ...settings, pausedUntil: null, off: true });
      at('2026-12-03T07:41:00');
      expect(await tick()).toBeNull();
      expect((await state(a)).runs).toHaveLength(1);
    });

    it('at most 3 unasked messages a day', async () => {
      await req(a, 'PUT', '/api/proactive/settings', {
        off: false,
        pausedUntil: null,
        looks: ['morning', 'afternoon', 'evening'],
        afterConversations: true,
        preferences: '',
      });
      at('2026-12-02T07:41:00');
      llm.push(handoff('一', '一'), send());
      await tick();
      at('2026-12-02T12:41:00');
      llm.push(handoff('二', '二'), send());
      await tick();
      // A manual look skips the cap: it is the student asking.
      expect((await req(a, 'POST', '/api/proactive/look')).statusCode).toBe(202);
      llm.push(handoff('三', '三'), send());
      await stack.drain();
      at('2026-12-02T20:41:00');
      expect(await tick()).toMatchObject({
        trigger: 'evening',
        decision: 'blocked',
        reasonCode: 'daily_cap',
      });
      expect(llm.calls).toHaveLength(6);
    });

    it('after a conversation: 20 minutes after the last message, once', async () => {
      at('2026-12-02T15:00:00');
      llm.push('好的');
      await req(a, 'POST', '/api/messages', { text: '下周三要考六级，我还没开始准备' });
      await stack.drain();
      at('2026-12-02T15:10:00');
      expect(await tick()).toBeNull();
      at('2026-12-02T15:21:00');
      llm.push(handoff('六级一周计划', '周四到下周二每天 1 小时……'), send());
      expect(await tick()).toMatchObject({ trigger: 'after_conversation', decision: 'send' });
      expect(llm.calls.at(-2)?.user).toContain('The conversation below went quiet 20 minutes ago');
      expect(llm.calls.at(-2)?.user).toContain('学生: 下周三要考六级，我还没开始准备');
      at('2026-12-02T15:31:00');
      expect(await tick()).toBeNull();
    });

    it('background calls are metered without counting as messages', async () => {
      at('2026-12-02T07:41:00');
      llm.push(handoff('x', 'y'), send());
      await tick();
      const rows = await dbs.owner.db.execute<{ n: number }>(
        sql`select count(*)::int as n from llm_usage where user_id = ${a.id} and message_id is null`,
      );
      expect(rows.rows[0]?.n).toBe(2);
      expect((await req(a, 'GET', '/api/usage')).json().day.used).toBe(0);
    });
  });

  describe('settings and the list', () => {
    it('students not on the list see it off and cannot change or start anything', async () => {
      expect(await state(b)).toMatchObject({ enabled: false, runs: [] });
      expect((await req(b, 'POST', '/api/proactive/look')).statusCode).toBe(404);
      const s = { off: true, pausedUntil: null, looks: [], afterConversations: false, preferences: '' };
      expect((await req(b, 'PUT', '/api/proactive/settings', s)).statusCode).toBe(404);
      expect(await stack.services.proactive.tickFor(unsafeCreateUserScope(b.id))).toBeNull();
    });

    it('defaults, saving, and the student line reaches the prompt', async () => {
      expect(await state(a)).toMatchObject({
        enabled: true,
        settings: { off: false, looks: ['morning', 'evening'], afterConversations: true },
        lookTimes: { morning: '07:40', afternoon: '12:40', evening: '20:40' },
      });
      const s = {
        off: false,
        pausedUntil: null,
        looks: ['evening'],
        afterConversations: false,
        preferences: '早上别发长的',
      };
      expect((await req(a, 'PUT', '/api/proactive/settings', s)).json().settings).toEqual(s);
      at('2026-12-02T20:45:00');
      llm.push({ handoff: null, note: null });
      expect(await tick()).toMatchObject({ trigger: 'evening', reason: '现在没有值得说的事。' });
      expect(llm.calls[0]?.user).toContain('<proactive_preferences>\n早上别发长的\n</proactive_preferences>');
    });

    it('manual looks: off refuses, at most 5 a day', async () => {
      for (let i = 0; i < 5; i++) expect((await req(a, 'POST', '/api/proactive/look')).statusCode).toBe(202);
      expect((await req(a, 'POST', '/api/proactive/look')).statusCode).toBe(429);
      await req(a, 'PUT', '/api/proactive/settings', {
        off: true,
        pausedUntil: null,
        looks: [],
        afterConversations: false,
        preferences: '',
      });
      expect((await req(a, 'POST', '/api/proactive/look')).statusCode).toBe(409);
    });
  });
});
