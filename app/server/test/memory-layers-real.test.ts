import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOpenAiCompatibleClient, type LlmClient } from '../src/platform/llm.ts';
import { unsafeCreateUserScope } from '../src/platform/scope.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/**
 * ADR 0048 against the real model: a day of plain chat, then the upkeep pass, the nightly
 * dreaming, and a question about the student's own words days later. Run with
 * `pnpm -F @pa/server replay:memory`; skipped unless REPLAY_MODEL_API_KEY is set (in the agent's
 * cloud environment set it to a dummy: the proxy injects the key). The transcript and the files
 * are the evidence; the checks hold only what must never go wrong.
 */
const key = process.env.REPLAY_MODEL_API_KEY;

describe.skipIf(!key)('memory layers (real model)', () => {
  let dbs: TestDatabases;
  let app: FastifyInstance;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let a: TestUser;
  let clock: Date;
  const llm: LlmClient = createOpenAiCompatibleClient({
    baseUrl: process.env.REPLAY_MODEL_BASE_URL ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKey: key ?? '',
    model: process.env.REPLAY_MODEL_NAME ?? 'deepseek-v4.1-flash-1017',
    timeoutMs: 90_000,
    extraBody: process.env.REPLAY_MODEL_EXTRA_BODY
      ? JSON.parse(process.env.REPLAY_MODEL_EXTRA_BODY)
      : { enable_thinking: false },
  });
  const sh = (iso: string) => new Date(`${iso}+08:00`);
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie: a.cookie }, ...(payload ? { payload } : {}) });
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
  const show = async (title: string) => {
    const fixed = (await req('GET', '/api/memories')).json().memories as { name: string; body: string }[];
    const layers = (await req('GET', '/api/memory-files')).json().files as { path: string; body: string }[];
    console.log(`\n===== ${title} =====`);
    for (const f of fixed) console.log(`--- ${f.name}\n${f.body}`);
    for (const f of layers.filter((x) => !x.path.startsWith('memory/bank/') || x.path.endsWith('world.md')))
      console.log(`--- ${f.path}\n${f.body}`);
    return { fixed, layers };
  };

  beforeAll(async () => {
    dbs = await openTestDatabases();
    await resetUserData(dbs.owner);
    clock = sh('2026-12-07T09:00:00');
    stack = await buildTestStack(dbs, { llm, now: () => clock });
    a = await registerUser(stack.app, dbs, 'memory-real');
    await stack.app.close();
    stack = await buildTestStack(dbs, {
      llm,
      now: () => clock,
      config: { ...testConfig, PROACTIVE_USER_IDS: [a.id] },
    });
    app = stack.app;
  }, 120_000);
  afterAll(async () => {
    await app?.close();
    await dbs.close();
  });

  it('a day of chat, the upkeep pass, dreaming, and the original words days later', async () => {
    await ask('2026-12-07T09:00', '我在成都读研二，计算机专业');
    await ask('2026-12-07T09:05', '室友小王下周三去北京面试字节，他很紧张');
    await ask(
      '2026-12-07T20:30',
      '增肌目标改一下：先只做到 120 斤，130 放着，看着 130 没动力。一个月一次大检查，一周一次小检查',
    );
    await ask('2026-12-07T20:40', '你刚才是不是把检查记成两周一次了？不对，是一周一次');

    clock = sh('2026-12-07T21:10');
    const upkeep = await stack.services.upkeep.tickFor(unsafeCreateUserScope(a.id));
    console.log('upkeep:', JSON.stringify(upkeep));
    expect(upkeep.kind).not.toBe('not_due');

    clock = sh('2026-12-08T03:40');
    const dream = await stack.services.dreaming.tickFor(unsafeCreateUserScope(a.id));
    console.log('dreaming:', JSON.stringify(dream));
    expect(dream.kind).toBe('done');
    const after = await show('after the night');
    const synthesis =
      after.layers.find((f) => f.path === 'dreams/alignment/ALIGNMENT_SYNTHESIS.md')?.body ?? '';
    expect(synthesis).toContain('## 该怎么做');
    expect(synthesis).not.toMatch(/他是谁|她是谁/);
    const everything = [...after.fixed.map((f) => f.body), ...after.layers.map((f) => f.body)].join('\n');
    expect(everything).not.toMatch(/\d{17}[\dXx]/); // never an ID number

    const quoted = await ask('2026-12-11T10:00', '我当时增肌目标是怎么定的？原话');
    expect(quoted).toMatch(/12\s*月\s*7\s*日/);
    expect(quoted).toContain('120');
    await ask('2026-12-11T10:05', '小王面试怎么样了你知道吗');
    const all = (await req('GET', '/api/conversation')).json().messages as {
      direction: string;
      text: string;
      createdAt: string;
    }[];
    console.log('\n===== whole conversation =====');
    for (const m of all)
      console.log(`${m.createdAt.slice(5, 16)} ${m.direction === 'in' ? '学生' : '助手'}：${m.text}`);
  }, 600_000);
});
