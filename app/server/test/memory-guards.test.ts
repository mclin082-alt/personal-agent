import { NOT_SAVED_REPLY, SENSITIVE_REFUSED_REPLY } from '@pa/domain';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { unsafeCreateUserScope } from '../src/platform/scope.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { fakeLlm, toolCall, wordsAndCalls } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/**
 * ADR 0048 amendment (Muse's review, 2026-12-07): the rules the prompt states are also held by
 * the server: relations only in the person's words, no secrets, scoped rules that expire, "saved"
 * only after a save, quotes checked against the search, and the empty-search retry bounded.
 */
describe('memory guards', () => {
  let dbs: TestDatabases;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let clock: Date;
  let llm: ReturnType<typeof fakeLlm>;

  const at = (iso: string) => {
    clock = new Date(`${iso}+08:00`);
  };
  const later = (min: number) => {
    clock = new Date(clock.getTime() + min * 60_000);
  };
  const req = (user: TestUser, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie: user.cookie }, ...(payload ? { payload } : {}) });
  const say = async (text: string) => {
    await req(a, 'POST', '/api/messages', { text });
    await stack.drain();
  };
  const replies = async () =>
    ((await req(a, 'GET', '/api/conversation')).json().messages as { direction: string; text: string }[])
      .filter((m) => m.direction === 'out')
      .map((m) => m.text);
  const file = async (name: string) =>
    ((await req(a, 'GET', '/api/memories')).json().memories as { name: string; body: string }[]).find(
      (m) => m.name === name,
    )?.body ?? '';
  const pageBody = async (path: string) =>
    ((await req(a, 'GET', '/api/memory-files')).json().files as { path: string; body: string }[]).find(
      (f) => f.path === path,
    )?.body ?? null;
  const claims = () => stack.services.memory.claims(unsafeCreateUserScope(a.id));

  const build = async (extra: object = {}) => {
    await app?.close();
    stack = await buildTestStack(dbs, {
      llm: llm.client,
      now: () => clock,
      config: { ...testConfig, PROACTIVE_USER_IDS: [a.id], ...extra },
    });
    app = stack.app;
  };

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    at('2026-12-07T14:00:00');
    llm = fakeLlm();
    await app?.close();
    stack = await buildTestStack(dbs, { llm: llm.client, now: () => clock });
    a = await registerUser(stack.app, dbs, 'alice');
    await build();
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('P1: a relation is exactly the words the student said, never more', async () => {
    llm.push(
      wordsAndCalls(
        '',
        {
          name: 'remember',
          args: { file: 'person', name: '小王', add: '室友，同住', section: '关系', replace: null },
        },
        {
          name: 'remember',
          args: {
            file: 'person',
            name: '小王',
            add: '12月16日去北京面试字节，很紧张',
            section: '近况',
            replace: null,
          },
        },
      ),
    );
    await say('我室友小王下周三去北京面试字节，他很紧张');
    expect(await pageBody('memory/people/小王.md')).toBe(
      '## 关系\n- 室友（12月7日）\n\n## 近况\n- 12月16日去北京面试字节，很紧张（12月7日）',
    );
    expect(await replies()).toContain('记下了（memory/people/小王.md）：室友');
  });

  it('P1: a new page gets the relation word said next to the name, even when the model leaves it out', async () => {
    llm.push(
      toolCall('remember', {
        file: 'person',
        name: '小王',
        add: '12月16日去北京面试字节，很紧张',
        section: '近况',
        replace: null,
      }),
    );
    await say('我室友小王下周三去北京面试字节，他很紧张');
    expect(await pageBody('memory/people/小王.md')).toBe(
      '## 关系\n- 室友（12月7日）\n\n## 近况\n- 12月16日去北京面试字节，很紧张（12月7日）',
    );
    expect((await replies()).at(-1)).toBe(
      '记下了（memory/people/小王.md）：12月16日去北京面试字节，很紧张（关系：室友）',
    );
  });

  it('P1: a relation never said, or inferred, is not written and not announced', async () => {
    llm.push(
      toolCall('remember', { file: 'person', name: '老李', add: '好朋友', section: '关系', replace: null }),
    );
    llm.push('好的');
    await say('老李明天来找我');
    later(5);
    llm.push(
      toolCall('remember', {
        file: 'person',
        name: '老李',
        add: '老李',
        section: '关系',
        replace: null,
        inferred: true,
      }),
    );
    await say('老李人挺好');
    expect(await pageBody('memory/people/老李.md')).toBeNull();
    expect((await replies()).join('\n')).not.toContain('好朋友');
  });

  it('1.6: passwords, codes and ID numbers never enter memory, the trail or a claim', async () => {
    llm.push(toolCall('remember', { add: '支付密码是 135790', section: '偏好', replace: null }));
    await say('记一下我的支付密码是 135790');
    expect((await replies()).at(-1)).toBe(SENSITIVE_REFUSED_REPLY);
    expect(await file('memory')).toBe('');

    later(5);
    llm.push(toolCall('remember', { add: '在成都读研二', section: '关于我', replace: null }));
    await say('验证码 482913 先别管，我在成都读研二');
    // ADR 0051: no claim per line; the trail keeps the words, masked.
    expect(await claims()).toEqual([]);
    const log = JSON.stringify((await req(a, 'GET', '/api/memory-log')).json());
    expect(log).not.toContain('482913');

    const saved = await req(a, 'PUT', '/api/memories/memory', {
      body: '## 偏好\n- 身份证号 510104200001011234',
      version: null,
    });
    expect(saved.statusCode).toBe(422);
    expect(await file('memory')).toBe('');
  });

  it('1.2: a scoped rule keeps range, start and end, and stops being current after its last day', async () => {
    llm.push(
      toolCall('remember', {
        file: 'agents',
        add: '晚上别提醒喝水',
        section: '教训',
        replace: null,
        scope: '这周内',
        until: '2026-12-13',
      }),
    );
    await say('这周晚上别提醒我喝水了');
    expect(await file('agents')).toBe(
      '## 教训\n- 晚上别提醒喝水（范围：这周内；2026年12月13日后失效）（12月7日起）',
    );

    at('2026-12-13T20:00:00');
    llm.push('好');
    await say('今天怎么样');
    expect(llm.calls.at(-1)?.system).toContain('晚上别提醒喝水');

    at('2026-12-14T09:00:00');
    llm.push('好');
    await say('早');
    expect(llm.calls.at(-1)?.system).not.toContain('晚上别提醒喝水');
    // The file keeps it (the person sees it), and upkeep is told to remove it.
    expect(await file('agents')).toContain('晚上别提醒喝水');
    later(30);
    llm.push({ changes: [], note: '没有要改的' });
    await stack.services.upkeep.tickFor(unsafeCreateUserScope(a.id));
    expect(llm.calls.at(-1)?.user).toContain('2026年12月13日后失效）（12月7日起）  ← 已过期');
  });

  it('1.3: memory is written before the answer, and "saved" is said only after a save', async () => {
    // Words and a remember in one reply: the save goes first, then the words.
    llm.push(
      wordsAndCalls('记住了，周末加油。', {
        name: 'remember',
        args: { add: '周末去爬青城山', section: '近况', replace: null },
      }),
    );
    await say('周末去爬青城山');
    expect((await replies()).slice(-2)).toEqual(['记下了：周末去爬青城山', '记住了，周末加油。']);

    // The save failed (nothing to replace): the words may not say it was saved.
    later(5);
    llm.push(
      wordsAndCalls('好的，记下了。周末愉快。', {
        name: 'remember',
        args: { add: '去爬峨眉山', section: '近况', replace: '去爬四姑娘山' },
      }),
    );
    await say('不去四姑娘山了，改峨眉山');
    const r = await replies();
    expect(r.at(-2)).toContain('没找到「去爬四姑娘山」');
    expect(r.at(-1)).toBe('周末愉快。');

    // Words alone that claim a save that never happened.
    later(5);
    llm.push('好的，我记住了！');
    await say('我不吃香菜');
    expect((await replies()).at(-1)).toBe(NOT_SAVED_REPLY);
  });

  it('P3: an answer that quotes words the search did not return is replaced by the hits themselves', async () => {
    llm.push('好');
    await say('一个月一次大检查，一周一次小检查');
    later(60 * 24 * 3);
    llm.push(toolCall('search_memory', { keywords: ['大检查'], after: null, before: null }));
    llm.push({ answer: '12月7日你说：「一个月一次大检查」，我回你：「每周日21:00复盘」' });
    await say('我当时怎么说检查频率的');
    const last = (await replies()).at(-1) ?? '';
    expect(last).toContain('找到这些原话（照原文）');
    expect(last).toContain('你说：「一个月一次大检查，一周一次小检查」');
    expect(last).not.toContain('21:00');

    // An exact quote goes through as written.
    later(5);
    llm.push(toolCall('search_memory', { keywords: ['大检查'], after: null, before: null }));
    llm.push({ answer: '12月7日你说：「一个月一次大检查，一周一次小检查」' });
    await say('再说一遍我原话');
    expect((await replies()).at(-1)).toBe('12月7日你说：「一个月一次大检查，一周一次小检查」');
  });

  it('P3: the empty-search retry runs once, sends one reply, and never loops', async () => {
    const before = (await replies()).length;
    // The retry offers no search tool, but the model calls it again anyway.
    llm.push(toolCall('search_memory', { keywords: ['青城山'], after: null, before: null }));
    llm.push(toolCall('search_memory', { keywords: ['青城山'], after: null, before: null }));
    await say('我说过去青城山吗');
    const after = await replies();
    expect(after.length).toBe(before + 1);
    expect(after.at(-1)).toContain('没找到「青城山」');
    expect(llm.calls.length).toBe(2);
    expect(llm.remaining()).toBe(0);

    // The retry answers in words: still one reply.
    llm.push(toolCall('search_memory', { keywords: ['峨眉山'], after: null, before: null }));
    llm.push('没有聊过峨眉山。');
    await say('我们聊过峨眉山吗');
    const last = await replies();
    expect(last.length).toBe(before + 2);
    expect(last.at(-1)).toBe('没有聊过峨眉山。');
    expect(llm.calls.length).toBe(4);
  });

  it('the agent runtime holds the same lines: no unbacked "saved", no unverified quote', async () => {
    await build({ AGENT_RUNTIME_USER_IDS: [a.id] });
    llm.push('好的，我记住了！');
    await say('我不吃香菜');
    expect((await replies()).at(-1)).toBe(NOT_SAVED_REPLY);

    later(5);
    llm.push('好');
    await say('一个月一次大检查，一周一次小检查');
    later(60 * 24);
    llm.push(toolCall('search_memory', { keywords: ['大检查'], after: null, before: null }));
    llm.push('你说过「每周日21:00复盘」');
    await say('我当时怎么说检查频率的');
    const last = (await replies()).at(-1) ?? '';
    expect(last).toContain('你说：「一个月一次大检查，一周一次小检查」');
    expect(last).not.toContain('21:00');

    later(5);
    llm.push(
      toolCall('remember', {
        file: 'person',
        name: '小王',
        add: '室友，同住',
        section: '关系',
        replace: null,
      }),
    );
    llm.push('记住了');
    await say('我室友小王明天来');
    expect(await pageBody('memory/people/小王.md')).toBe('## 关系\n- 室友（12月8日）');
  });

  it('1.5: an edit in System files keeps the old line in the trail, so the chain reads back', async () => {
    llm.push(toolCall('remember', { add: '目标 130 斤', section: '决定', replace: null }));
    await say('目标 130 斤');
    const body = await file('memory');
    const version = (await req(a, 'GET', '/api/memories')).json().memories[0].updatedAt;
    await req(a, 'PUT', '/api/memories/memory', {
      body: body.replace('目标 130 斤', '目标 120 斤'),
      version,
    });
    const hits = await stack.services.memory.search(unsafeCreateUserScope(a.id), {
      keywords: ['130'],
      after: null,
      before: null,
    });
    expect(hits.map((h) => h.text).join('\n')).toContain('- 目标 130 斤');
    expect(hits.map((h) => h.text).join('\n')).toContain('已被取代：现在是「目标 120 斤」');
    expect(await claims()).toEqual([]);
  });
});
