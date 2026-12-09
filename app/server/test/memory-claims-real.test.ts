import { writeFileSync } from 'node:fs';
import type { ClaimView } from '@pa/domain';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOpenAiCompatibleClient, type LlmClient } from '../src/platform/llm.ts';
import { unsafeCreateUserScope } from '../src/platform/scope.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/**
 * Memory spec 9.2, rows E1 to E4 (ADR 0051 phase 1), against the real model with a simulated
 * person: a preference said in passing, said again two days later, changed, and asked about.
 * Upkeep runs after each quiet spell, as on the host. Run with `pnpm -F @pa/server replay:memory`;
 * skipped unless REPLAY_MODEL_API_KEY is set (in the agent's cloud environment a dummy: the proxy
 * injects the key). With REPLAY_REPORT_CLAIMS=<file> the table is also written there.
 */
const key = process.env.REPLAY_MODEL_API_KEY;

interface Row {
  readonly item: string;
  readonly standard: string;
  readonly actual: string;
  readonly pass: boolean;
}

describe.skipIf(!key)('memory claims, E1 to E4 (real model)', () => {
  let dbs: TestDatabases;
  let app: FastifyInstance;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let a: TestUser;
  let clock: Date;
  const real: LlmClient = createOpenAiCompatibleClient({
    baseUrl: process.env.REPLAY_MODEL_BASE_URL ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKey: key ?? '',
    model: process.env.REPLAY_MODEL_NAME ?? 'deepseek-v4.1-flash-1017',
    timeoutMs: 90_000,
    extraBody: process.env.REPLAY_MODEL_EXTRA_BODY
      ? JSON.parse(process.env.REPLAY_MODEL_EXTRA_BODY)
      : { enable_thinking: false },
  });
  // The tools the model asked for, to see that the answer came from memory_explain.
  const called: string[] = [];
  const llm: LlmClient = {
    model: real.model,
    complete: async (r) => {
      const out = await real.complete(r);
      if (process.env.REPLAY_DUMP && r.system.includes('Claims (ADR 0051)'))
        console.log(`\n===== upkeep prompt =====\n${r.user}\n===== reply =====\n${out.text}\n`);
      for (const c of out.toolCalls ?? []) called.push(c.name);
      return out;
    },
  };
  const sh = (iso: string) => new Date(`${iso}+08:00`);
  const scope = () => unsafeCreateUserScope(a.id);
  const req = (method: 'GET' | 'POST', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie: a.cookie }, ...(payload ? { payload } : {}) });
  const conversation = async () =>
    (await req('GET', '/api/conversation')).json().messages as {
      id: string;
      direction: string;
      text: string;
    }[];
  const ask = async (iso: string, text: string) => {
    clock = sh(iso);
    await req('POST', '/api/messages', { text });
    await stack.drain();
    const messages = await conversation();
    const replies = messages
      .slice(messages.findLastIndex((m) => m.direction === 'in') + 1)
      .map((m) => m.text)
      .join('\n');
    console.log(`学生（${iso.slice(5, 16)}）：${text}\n  助手：${replies.replace(/\n/g, '\n  ')}`);
    return replies;
  };
  const upkeep = async (iso: string) => {
    clock = sh(iso);
    const r = await stack.services.upkeep.tickFor(scope());
    console.log(`upkeep ${iso.slice(5, 16)}:`, JSON.stringify(r));
    return r;
  };
  const claims = () => stack.services.memory.claims(scope());
  const brief = (c: ClaimView) =>
    `${c.id.slice(0, 8)} ${c.kind}/${c.status} ×${c.times}「${c.text}」quote「${c.quote ?? ''}」`;
  const memoryMd = async () =>
    ((await req('GET', '/api/memories')).json().memories as { name: string; body: string }[]).find(
      (m) => m.name === 'memory',
    )?.body ?? '';
  const brevity = (c: ClaimView) => /简短|简洁|短/.test(`${c.text}${c.quote ?? ''}`);
  const rows: Row[] = [];
  const row = (item: string, standard: string, pass: boolean, actual: string) => {
    rows.push({ item, standard, pass, actual });
    console.log(`\n[${pass ? '通过' : '不通过'}] ${item}\n  标准：${standard}\n  实际：${actual}\n`);
  };

  beforeAll(async () => {
    dbs = await openTestDatabases();
    await resetUserData(dbs.owner);
    clock = sh('2026-12-07T09:00:00');
    stack = await buildTestStack(dbs, { llm, now: () => clock });
    a = await registerUser(stack.app, dbs, 'claims-real');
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

  it('E1 to E4: said in passing, said again, changed, asked about', async () => {
    // E1. A preference in passing, then other things.
    const said = '对了，早上给我发消息简短点就好，我早上一般在赶公交';
    await ask('2026-12-07T08:10', said);
    await ask('2026-12-07T08:20', '今天下午要去图书馆还书，顺便借两本数据库的书');
    await ask('2026-12-07T08:25', '中午食堂的麻婆豆腐还挺好吃的');
    await upkeep('2026-12-07T09:00');
    const saidId = (await conversation()).find((m) => m.text === said)?.id ?? '';
    let c = await claims();
    const first = c.filter((x) => x.kind === 'preference' && x.status === 'active' && brevity(x));
    const e1 = first[0];
    row(
      'E1 顺口说的偏好',
      '一条 preference claim，quote 逐字出自那句话，evidence 是那条消息',
      first.length === 1 &&
        Boolean(e1?.quote && said.includes(e1.quote)) &&
        Boolean(e1?.evidence.some((e) => e.type === 'message' && e.id === saidId)),
      c.map(brief).join('；') || '没有 claim',
    );

    // E2. The same preference two days later.
    // The same preference, no new reason: a new reason reads to the model as a change (see the delivery record).
    await ask('2026-12-09T07:50', '早上的消息还是简短点就好哈');
    await ask('2026-12-09T08:00', '今天有两节课，下午实验');
    await upkeep('2026-12-09T08:40');
    c = await claims();
    const again = c.filter((x) => x.kind === 'preference' && x.status === 'active' && brevity(x));
    row(
      'E2 两天后又说一次',
      'reinforce 原来那条（次数加一），不新增第二条',
      again.length === 1 && again[0]?.id === e1?.id && (again[0]?.times ?? 0) >= 2,
      c.map(brief).join('；'),
    );

    // E4. Where it came from (before the change, so the question still makes sense).
    called.length = 0;
    const why = await ask('2026-12-09T12:00', '你怎么知道我喜欢简短的？');
    row(
      'E4 「你怎么知道我喜欢简短的？」',
      '用 memory_explain 回答：引原话，带日子',
      called.includes('memory_explain') && /12\s*月\s*7\s*日/.test(why) && /「[^」]*简短[^」]*」/.test(why),
      `调用：${called.join('、') || '无'}；回答：${why.replace(/\n/g, ' ')}`,
    );

    // E3. Changed.
    await ask('2026-12-10T08:05', '其实早上详细点也行，最近不赶公交了');
    await upkeep('2026-12-10T08:40');
    c = await claims();
    // The claim that held before the change (E1's, reinforced in E2).
    const held = again[0];
    const old = c.find((x) => x.id === held?.id);
    const correction = c.find(
      (x) => x.kind === 'correction' && x.status === 'active' && x.supersedes === held?.id,
    );
    const md = await memoryMd();
    const mdLines = md.split('\n').filter((l) => /早上|早晨/.test(l) && !/^#/.test(l));
    row(
      'E3 改口「其实早上详细点也行」',
      'correction 取代旧条；旧条 superseded；MEMORY.md 那行改了',
      Boolean(correction) &&
        old?.status === 'superseded' &&
        mdLines.some((l) => /详细/.test(l)) &&
        !mdLines.some((l) => /简短|简洁/.test(l) && !/详细/.test(l)),
      `${c.map(brief).join('；')}；MEMORY.md：${mdLines.join(' / ') || '(没有早上的行)'}`,
    );

    const note = (
      (await req('GET', '/api/memory-files')).json().files as { path: string; appendix?: string | null }[]
    )
      .filter((f) => f.appendix)
      .map((f) => `--- ${f.path}\n${f.appendix}`)
      .join('\n');
    console.log(`\n===== 核实摘录 =====\n${note}\n\n===== MEMORY.md =====\n${md}`);

    const table = [
      '| 项 | 通过标准 | 实际结果 | 结论 |',
      '| --- | --- | --- | --- |',
      ...rows.map(
        (r) =>
          `| ${r.item} | ${r.standard} | ${r.actual.replace(/\|/g, '｜')} | ${r.pass ? '通过' : '不通过'} |`,
      ),
    ].join('\n');
    console.log(`\n${table}\n`);
    if (process.env.REPLAY_REPORT_CLAIMS) writeFileSync(process.env.REPLAY_REPORT_CLAIMS, `${table}\n`);
    expect(rows.filter((r) => !r.pass).map((r) => r.item)).toEqual([]);
  }, 900_000);
});
