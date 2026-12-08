import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOpenAiCompatibleClient, type LlmClient } from '../src/platform/llm.ts';
import { unsafeCreateUserScope } from '../src/platform/scope.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/**
 * The proactive loop and `remember` against the real model (ADR 0041), as a simulation: real
 * server code and database, a simulated clock and student, the host's model. Run with
 * `pnpm -F @pa/server replay:proactive`; skipped unless REPLAY_MODEL_API_KEY is set (in the agent's
 * cloud environment set it to `proxy-injected`). The transcript is the evidence; only the cases
 * where the answer is clear are asserted.
 */
const key = process.env.REPLAY_MODEL_API_KEY;

describe.skipIf(!key)('proactive loop (real model)', () => {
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
  const say = async (iso: string, text: string) => {
    clock = sh(iso);
    await req('POST', '/api/messages', { text });
    await stack.drain();
    const messages = (await req('GET', '/api/conversation')).json().messages as {
      direction: string;
      text: string;
    }[];
    const replies = messages
      .slice(messages.findLastIndex((m) => m.direction === 'in') + 1)
      .map((m) => m.text);
    console.log(`学生（${iso.slice(11, 16)}）：${text}\n${replies.map((r) => `  助手：${r}`).join('\n')}`);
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
  const look = async (iso: string, label: string) => {
    clock = sh(iso);
    const run = await stack.services.proactive.tickFor(unsafeCreateUserScope(a.id));
    console.log(
      `【${label}】${iso.slice(5, 16)} → ${run?.decision ?? '没有到点的回看'}${run?.reasonCode ? ` (${run.reasonCode})` : ''}\n` +
        `  理由：${run?.reason ?? ''}\n${run?.title ? `  成品：${run.title}\n  ${run.body?.replace(/\n/g, '\n  ')}` : ''}`,
    );
    return run;
  };
  const memories = async () =>
    ((await req('GET', '/api/memories')).json().memories as { title: string; body: string }[])
      .map((m) => `${m.title}：${m.body.replace(/\n/g, ' / ')}`)
      .join('\n');

  beforeAll(async () => {
    dbs = await openTestDatabases();
    await resetUserData(dbs.owner);
    clock = sh('2026-12-01T09:00:00');
    stack = await buildTestStack(dbs, { llm, now: () => clock });
    a = await registerUser(stack.app, dbs, 'owner');
    await stack.app.close();
    stack = await buildTestStack(dbs, {
      llm,
      now: () => clock,
      config: { ...testConfig, PROACTIVE_USER_IDS: [a.id] },
    });
    app = stack.app;
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('remember: state, an open loop and a preference from plain chat, under 事实 and 偏好', async () => {
    await say('2026-12-01T09:00:00', '我这周感冒了，在宿舍休息，这几天别给我安排运动');
    await say('2026-12-01T09:05:00', '奖学金材料交给导员了，在等他回复');
    await say('2026-12-01T09:10:00', '以后提醒我的时候直接给方案，别只说别忘了');
    const m = await memories();
    console.log(`记忆：\n${m}`);
    // ADR 0049: the cold (with its end), the open loop and the preference, under the new headings.
    expect(m).toContain('事实');
    expect(m).toContain('偏好');
    expect(m).not.toContain('没办完的事');
  }, 180_000);

  it('a bare reminder is not worth it: one ordinary class this afternoon gives no message', async () => {
    await req('PUT', '/api/proactive/settings', {
      off: false,
      pausedUntil: null,
      looks: ['morning', 'afternoon', 'evening'],
      afterConversations: true,
      preferences: '早上别发长的',
    });
    await task('思修课', '2026-12-01T15:40:00', { startAt: '2026-12-01T14:00:00', location: '教三 201' });
    const run = await look('2026-12-01T12:41:00', '中午，下午只有一节普通的课');
    expect(run?.decision).not.toBe('send');
  }, 120_000);

  it('morning with an exam tomorrow and a deadline tonight', async () => {
    await task('大学物理实验报告', '2026-12-02T23:59:00', { requirements: '手写，拍照传到学习通，附数据表' });
    await task('线性代数期末考试', '2026-12-03T11:00:00', {
      startAt: '2026-12-03T09:00:00',
      location: '综合楼 305',
      requirements: '带学生证、2B 铅笔',
    });
    await look('2026-12-02T07:41:00', '早上，今晚截止 + 明早考试');
  }, 120_000);

  it('the same thing again in the evening is a repeat unless something changed', async () => {
    const run = await look('2026-12-02T20:41:00', '晚上，同样的事');
    console.log(`（早上是否发过：见上一条）`);
    expect(run).not.toBeNull();
  }, 120_000);

  it('after a conversation that left something open', async () => {
    await say('2026-12-03T15:00:00', '下周三要考六级，我还一点没准备，每天大概能挤出一个小时');
    await say('2026-12-03T15:02:00', '先不用放日历，我想想');
    await look('2026-12-03T15:23:00', '聊完 20 分钟');
  }, 180_000);
});
