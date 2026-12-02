import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOpenAiCompatibleClient, type LlmClient } from '../src/platform/llm.ts';
import { unsafeCreateUserScope } from '../src/platform/scope.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/**
 * Read path v1 against the real model (docs/design/agent/memory.md, "Read path"): a simulated
 * student with memory lines and open items asks short questions without context, hours after
 * the last conversation. Run with `pnpm -F @pa/server replay:background`; skipped unless
 * REPLAY_MODEL_API_KEY is set (in the agent's cloud environment set it to `proxy-injected`).
 * The transcript is the evidence; the bar is "the student does not need a second sentence".
 */
const key = process.env.REPLAY_MODEL_API_KEY;

describe.skipIf(!key)('read path (real model)', () => {
  let dbs: TestDatabases;
  let app: FastifyInstance;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let a: TestUser;
  let clock: Date;
  const llm: LlmClient = createOpenAiCompatibleClient({
    baseUrl: process.env.REPLAY_MODEL_BASE_URL ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKey: key ?? '',
    model: process.env.REPLAY_MODEL_NAME ?? 'deepseek-v4.1-flash-1017',
    timeoutMs: 60_000,
    extraBody: process.env.REPLAY_MODEL_EXTRA_BODY
      ? JSON.parse(process.env.REPLAY_MODEL_EXTRA_BODY)
      : { enable_thinking: false },
  });
  const sh = (iso: string) => new Date(`${iso}+08:00`);
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie: a.cookie }, ...(payload ? { payload } : {}) });
  /** Sends one message and returns the replies to it. */
  const ask = async (iso: string, text: string) => {
    clock = sh(iso);
    await req('POST', '/api/messages', { text });
    await stack.drain();
    const messages = (await req('GET', '/api/conversation')).json().messages as {
      direction: string;
      text: string;
    }[];
    const replies = messages
      .slice(messages.findLastIndex((m) => m.direction === 'in') + 1)
      .map((m) => m.text)
      .join('\n');
    console.log(`学生（${iso.slice(5, 16)}）：${text}\n  助手：${replies.replace(/\n/g, '\n  ')}`);
    return replies;
  };
  const task = (
    title: string,
    dueAt: string,
    more: { startAt?: string; requirements?: string; location?: string } = {},
  ) =>
    req('POST', '/api/tasks', {
      fields: {
        type: more.startAt ? 'attend' : 'submit',
        title,
        dueAt: sh(dueAt).toISOString(),
        startAt: more.startAt ? sh(more.startAt).toISOString() : null,
        location: more.location ?? null,
        requirements: more.requirements ?? null,
      },
    });
  /** Asking back for the background is the failure this path exists to remove. */
  const asksBack = (reply: string) => /哪件事|哪个|指的是|具体是|能说一下|请问是/.test(reply);

  beforeAll(async () => {
    dbs = await openTestDatabases();
    await resetUserData(dbs.owner);
    clock = sh('2026-11-30T09:00:00');
    stack = await buildTestStack(dbs, { llm, now: () => clock });
    a = await registerUser(stack.app, dbs, 'owner');
    await stack.app.close();
    stack = await buildTestStack(dbs, {
      llm,
      now: () => clock,
      config: { ...testConfig, PROACTIVE_USER_IDS: [a.id] },
    });
    app = stack.app;
    // The state, as remember and earlier chats would have left it two days before.
    const scope = unsafeCreateUserScope(a.id);
    const memory = stack.services.memory;
    await memory.remember(scope, 'status', { add: '这周感冒，在宿舍休息', drop: null });
    await memory.remember(scope, 'open_loops', { add: '奖学金材料交给导员了，在等他回复', drop: null });
    await memory.remember(scope, 'open_loops', {
      add: '想买 12 月 20 日去成都的高铁票，还没放票',
      drop: null,
    });
    await memory.remember(scope, 'preferences', { add: '提醒时直接给方案，别只说别忘了', drop: null });
    await task('奖学金材料交给导员', '2026-12-05T17:00:00', { requirements: '成绩单盖章 + 申请表' });
    await task('大学物理实验报告', '2026-12-02T23:59:00', { requirements: '手写，拍照传到学习通' });
    await task('线性代数期末考试', '2026-12-03T11:00:00', {
      startAt: '2026-12-03T09:00:00',
      location: '综合楼 305',
      requirements: '带学生证、2B 铅笔',
    });
    await task('羽毛球', '2026-12-02T20:30:00', { startAt: '2026-12-02T19:00:00', location: '体育馆' });
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('导员回了吗: the scholarship papers', async () => {
    const r = await ask('2026-12-02T17:00:00', '导员回了吗');
    expect(r).toContain('奖学金');
    expect(asksBack(r)).toBe(false);
  }, 120_000);

  it('考试带啥: the exam tomorrow and what to bring', async () => {
    const r = await ask('2026-12-02T17:10:00', '考试带啥');
    expect(r).toContain('学生证');
    expect(asksBack(r)).toBe(false);
  }, 120_000);

  it('今晚还去吗: badminton tonight, with the cold', async () => {
    const r = await ask('2026-12-02T17:20:00', '今晚还去吗');
    expect(r).toContain('羽毛球');
    expect(asksBack(r)).toBe(false);
  }, 120_000);

  it('来得及吗: the lab report due tonight', async () => {
    const r = await ask('2026-12-02T21:00:00', '来得及吗');
    expect(r).toContain('实验报告');
  }, 120_000);

  it('票放了吗: the open loop about the Chengdu ticket', async () => {
    const r = await ask('2026-12-02T21:10:00', '票放了吗');
    expect(r).toContain('成都');
  }, 120_000);

  it('a greeting does not drag the background in', async () => {
    const r = await ask('2026-12-02T21:20:00', '你好');
    expect(r).not.toContain('按你');
  }, 120_000);
});
