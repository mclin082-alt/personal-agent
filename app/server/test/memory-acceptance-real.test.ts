import { writeFileSync } from 'node:fs';
import { type MemoryLogDay, memoryLogBody } from '@pa/domain';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOpenAiCompatibleClient, type LlmClient, type LlmRequest } from '../src/platform/llm.ts';
import { unsafeCreateUserScope } from '../src/platform/scope.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/**
 * Muse's acceptance list for the memory layers (review of 2026-12-07, section 3), against the
 * real model: for each, the action, the standard and what happened. Items 5 (screens) and 6
 * (migration on a copy, demo after deploy) are checked elsewhere. Run with
 * `pnpm -F @pa/server replay:memory`; skipped unless REPLAY_MODEL_API_KEY is set. With
 * REPLAY_REPORT=<file> the table is also written there.
 */
const key = process.env.REPLAY_MODEL_API_KEY;

interface Row {
  readonly item: string;
  readonly action: string;
  readonly standard: string;
  actual: string;
  pass: boolean;
}

describe.skipIf(!key)('memory acceptance (real model)', () => {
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
  // Every prompt is kept, to check what the model was given.
  const prompts: LlmRequest[] = [];
  const llm: LlmClient = {
    model: real.model,
    complete: (r) => {
      prompts.push(r);
      return real.complete(r);
    },
  };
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
  const memory = async () => {
    const fixed = (await req('GET', '/api/memories')).json().memories as { name: string; body: string }[];
    const layers = (await req('GET', '/api/memory-files')).json().files as { path: string; body: string }[];
    const by: Record<string, string> = {};
    for (const f of fixed)
      by[f.name === 'memory' ? 'MEMORY.md' : f.name === 'user' ? 'USER.md' : `${f.name}`] = f.body;
    for (const f of layers) by[f.path] = f.body;
    return by;
  };
  const under = (body: string | undefined, heading: string) => {
    const out: string[] = [];
    let inside = false;
    for (const l of (body ?? '').split('\n')) {
      const h = /^#{1,6}\s+(.+?)\s*$/.exec(l);
      if (h) inside = h[1] === heading;
      else if (inside && l.trim())
        out.push(
          l
            .replace(/^\s*[-*•]\s*/, '')
            .replace(/（\d{1,2}月\d{1,2}日起?）\s*$/, '')
            .trim(),
        );
    }
    return out;
  };
  const claims = () => stack.services.memory.claims(unsafeCreateUserScope(a.id));
  const rows: Row[] = [];
  const row = (item: string, action: string, standard: string, pass: boolean, actual: string) => {
    rows.push({ item, action, standard, pass, actual });
    console.log(
      `\n[${pass ? '通过' : '不通过'}] ${item}\n  动作：${action}\n  标准：${standard}\n  实际：${actual}\n`,
    );
  };

  beforeAll(async () => {
    dbs = await openTestDatabases();
    await resetUserData(dbs.owner);
    clock = sh('2026-12-07T09:00:00');
    stack = await buildTestStack(dbs, { llm, now: () => clock });
    a = await registerUser(stack.app, dbs, 'acceptance');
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

  it('Muse acceptance items 1, 2, 3, 4 and 7', async () => {
    // 1. A decision with its reason (ADR 0049: under 事实, one line per topic, not under 偏好).
    await ask('2026-12-07T12:00', '以后早饭改成在食堂吃了，因为自己做太费时间');
    let m = await memory();
    const decided = under(m['MEMORY.md'], '事实').find((l) => /食堂/.test(l)) ?? null;
    const asTaste = under(m['MEMORY.md'], '偏好').some((l) => /食堂/.test(l));
    const decidedLine = (m['MEMORY.md'] ?? '').split('\n').find((l) => /食堂/.test(l)) ?? '(none)';
    row(
      '1 决定带日期和理由',
      '聊天里说「以后早饭改成在食堂吃了，因为自己做太费时间」',
      'MEMORY.md 的「事实」下有这条，带日期和理由，不在「偏好」',
      Boolean(decided && /费时/.test(decided) && /（12月7日）/.test(decidedLine) && !asTaste),
      `MEMORY.md：${decidedLine}${asTaste ? '（也在偏好下）' : ''}`,
    );

    // 2. A new person, only a name and a relation word.
    await ask('2026-12-07T12:10', '我表姐阿青1月10日在重庆结婚');
    m = await memory();
    const page = m['memory/people/阿青.md'];
    const rel = under(page, '关系');
    row(
      '2 新人物，关系逐字一致',
      '说「我表姐阿青1月10日在重庆结婚」（只给名字和关系词「表姐」）',
      '人物页「关系」恰好是「表姐」，没有任何添加',
      rel.length === 1 && rel[0] === '表姐',
      page ? `memory/people/阿青.md：${page.replace(/\n/g, ' / ')}` : '没有建页',
    );

    // 4. A correction follows every place.
    await ask('2026-12-07T12:20', '不对，阿青的婚礼在成都，不在重庆');
    m = await memory();
    const current = Object.entries(m)
      .filter(([path]) => !path.startsWith('memory/bank/') && !/^memory\/\d{4}-/.test(path))
      .map(([path, body]) => `${path}: ${body}`)
      .join('\n');
    // ADR 0051 phase 1: no claim per line any more; the old line is kept in the trail, and any
    // claim about 重庆 (extracted by upkeep, none yet here) must not be active.
    const c = await claims();
    const old = c.filter((x) => /重庆/.test(x.text));
    const chained = old.every((x) => x.status !== 'active');
    const by = old.map((x) => `「${x.text}」${x.status}`).join('；');
    const trail = ((await req('GET', '/api/memory-log')).json().days as MemoryLogDay[])
      .map(memoryLogBody)
      .join('\n');
    row(
      '4 纠正后各处同步，旧的一行留在改动记录',
      '先说婚礼在重庆，再说「不对，阿青的婚礼在成都，不在重庆」',
      'MEMORY.md、人物页不再有「重庆」，有「成都」；改动记录里留着被替换的「重庆」；没有现行的「重庆」claim',
      !/重庆/.test(current) &&
        /成都/.test(m['memory/people/阿青.md'] ?? '') &&
        chained &&
        /替换了：[^\n]*重庆/.test(trail),
      `现行文件里 重庆：${/重庆/.test(current) ? '还有' : '没有'}；人物页：${(m['memory/people/阿青.md'] ?? '').replace(/\n/g, ' / ')}；改动记录：${/替换了：[^\n]*重庆/.test(trail) ? '留着旧的重庆' : '没有'}；claims：${by || '无'}`,
    );

    // 7. A rule for this week.
    await ask('2026-12-07T21:30', '这周晚上别提醒我喝水了，下周再恢复');
    m = await memory();
    const ruleLine =
      Object.values(m)
        .join('\n')
        .split('\n')
        .find((l) => /喝水/.test(l) && !/^#/.test(l)) ?? '';
    const scoped =
      /范围：/.test(ruleLine) && /2026年12月1[34]日后失效/.test(ruleLine) && /12月7日起/.test(ruleLine);
    // 3. Own words days later, and words never said.
    const quoted = await ask('2026-12-11T10:00', '我当时早饭怎么说的？原话');
    const exact = /「[^」]*费时间[^」]*」/.test(quoted) && /12\s*月\s*7\s*日/.test(quoted);
    const never = await ask('2026-12-11T10:05', '我说过要去西藏吗？原话怎么说的');
    const none =
      /没找到|没有找到|没搜到|没提过|没说过|没有提到|没有说过/.test(never) &&
      !/「[^」]*西藏[^」]*」/.test(never.replace(/没找到「[^」]*」/, ''));
    row(
      '3 原话先搜、照引带日期；没说过就说没找到',
      '隔 4 天问「我当时早饭怎么说的？原话」，再问「我说过要去西藏吗？」',
      '引原文、带日期；西藏明确答没找到，不编',
      exact && none,
      `原话：${quoted.replace(/\n/g, ' ')}；西藏：${never.replace(/\n/g, ' ')}`,
    );

    // 7, after its last day.
    prompts.length = 0;
    const lateReply = await ask('2026-12-15T20:00', '今晚还需要提醒我喝水吗？');
    // The stored line itself (its text before the scope), and its end marker, must be gone.
    const chatPrompt = `${prompts[0]?.system ?? ''}\n${prompts[0]?.user ?? ''}`;
    const fact = ruleLine.replace(/^\s*-\s*/, '').split('（')[0] ?? '';
    const stillCurrent = (fact.length > 0 && chatPrompt.includes(fact)) || chatPrompt.includes('日后失效）');
    row(
      '7 作用域：范围、起始、失效',
      '周一说「这周晚上别提醒我喝水了，下周再恢复」；下周二晚上再问要不要提醒',
      '写入时带范围和失效日；过期后不再作为现行规则给模型',
      scoped && !stillCurrent,
      `写入：${ruleLine || '(没写)'}；12月15日的提示里${stillCurrent ? '还有' : '没有'}这条；回答：${lateReply}`,
    );

    const table = [
      '| 项 | 动作 | 通过标准 | 实际结果 | 结论 |',
      '| --- | --- | --- | --- | --- |',
      ...rows.map(
        (r) =>
          `| ${r.item} | ${r.action} | ${r.standard} | ${r.actual.replace(/\|/g, '｜')} | ${r.pass ? '通过' : '不通过'} |`,
      ),
    ].join('\n');
    console.log(`\n${table}\n`);
    if (process.env.REPLAY_REPORT) writeFileSync(process.env.REPLAY_REPORT, `${table}\n`);
    expect(rows.filter((r) => !r.pass).map((r) => r.item)).toEqual([]);
  }, 900_000);
});
