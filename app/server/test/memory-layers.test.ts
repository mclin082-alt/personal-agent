import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { unsafeCreateUserScope } from '../src/platform/scope.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { fakeLlm, toolCall } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

interface FileView {
  path: string;
  body: string;
  updatedAt: string | null;
  editable: boolean;
  deletable: boolean;
}

/**
 * ADR 0048: the rest of Muse's memory: USER.md, people and group pages with their index, the
 * index layer (claims), search before quoting, and nightly dreaming.
 */
describe('memory: identity pages, claims, search and dreaming', () => {
  let dbs: TestDatabases;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;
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
  const say = async (user: TestUser, text: string) => {
    await req(user, 'POST', '/api/messages', { text });
    await stack.drain();
  };
  const lastReply = async (user: TestUser) => {
    const msgs = (await req(user, 'GET', '/api/conversation')).json().messages as {
      direction: string;
      text: string;
    }[];
    return msgs.filter((m) => m.direction === 'out').at(-1)?.text ?? '';
  };
  const file = async (user: TestUser, name: string) =>
    ((await req(user, 'GET', '/api/memories')).json().memories as { name: string; body: string }[]).find(
      (m) => m.name === name,
    )?.body ?? '';
  const files = async (user: TestUser) =>
    (await req(user, 'GET', '/api/memory-files')).json().files as FileView[];
  const fileAt = async (user: TestUser, path: string) => (await files(user)).find((f) => f.path === path);
  const claims = (user: TestUser) => stack.services.memory.claims(unsafeCreateUserScope(user.id));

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
    b = await registerUser(stack.app, dbs, 'bob');
    await stack.app.close();
    stack = await buildTestStack(dbs, {
      llm: llm.client,
      now: () => clock,
      config: { ...testConfig, PROACTIVE_USER_IDS: [a.id] },
    });
    app = stack.app;
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('关于我 goes to USER.md; a replace finds its line in either file; inferences are marked', async () => {
    llm.push(toolCall('remember', { add: '在成都做产品', section: '关于我', replace: null }));
    await say(a, '我在成都做产品');
    expect(await lastReply(a)).toContain('记下了（USER.md）：在成都做产品');
    expect(await file(a, 'user')).toBe('## 关于我\n- 在成都做产品（12月7日）');
    expect(await file(a, 'memory')).toBe('');

    later(5);
    // The model names the memory document, but the line is in USER.md.
    llm.push(
      toolCall('remember', { file: 'memory', add: '在上海做产品', section: null, replace: '在成都做产品' }),
    );
    await say(a, '搬到上海了');
    expect(await file(a, 'user')).toBe('## 关于我\n- 在上海做产品（12月7日）');

    later(5);
    llm.push(toolCall('remember', { add: '最近压力大', section: '近况', replace: null, inferred: true }));
    await say(a, '最近每天都加班到十一点');
    expect(await file(a, 'memory')).toBe('## 事实\n- 最近压力大（推断）（12月7日）');
    // ADR 0051: no claim per line any more; every line is an entry with its citation.
    expect(await claims(a)).toEqual([]);
    const scope = unsafeCreateUserScope(a.id);
    expect(await stack.services.memory.entries(scope, 'USER.md')).toEqual([
      { line: 2, section: '关于我', body: '- 在上海做产品（12月7日）' },
    ]);
    expect(await stack.services.memory.entries(scope, 'MEMORY.md')).toEqual([
      { line: 2, section: '事实', body: '- 最近压力大（推断）（12月7日）' },
    ]);
  });

  it('people get one page each, an index by closeness, and their page when named', async () => {
    llm.push(
      toolCall('remember', {
        file: 'person',
        name: '小王',
        add: '室友，同专业',
        section: '关系',
        replace: null,
      }),
    );
    await say(a, '小王是我室友，同专业');
    expect(await lastReply(a)).toContain('记下了（memory/people/小王.md）：室友，同专业');
    later(5);
    llm.push(
      toolCall('remember', { file: 'person', name: '导员', add: '辅导员', section: '关系', replace: null }),
    );
    await say(a, '导员是我们辅导员，管奖学金');
    later(5);
    llm.push(
      toolCall('remember', {
        file: 'person',
        name: '小王',
        add: '下周去北京面试',
        section: '近况',
        replace: null,
      }),
    );
    await say(a, '小王下周去北京面试');

    const index = await fileAt(a, 'memory/people/INDEX.md');
    expect(index?.body).toContain('- 小王：室友，同专业\n- 导员：辅导员');
    expect(index?.editable).toBe(false);
    const page = await fileAt(a, 'memory/people/小王.md');
    expect(page?.body).toBe('## 关系\n- 室友，同专业（12月7日）\n\n## 近况\n- 下周去北京面试（12月7日）');
    expect(page?.editable).toBe(true);

    // The index goes with every message; a page only when its name comes up (here or in the
    // last two hours of conversation).
    later(180);
    llm.push('好的');
    await say(a, '今天天气不错');
    let system = llm.calls.at(-1)?.system ?? '';
    expect(system).toContain('memory/people/INDEX.md');
    expect(system).not.toContain('下周去北京面试');
    later(5);
    llm.push('祝他顺利');
    await say(a, '小王今天出发了');
    system = llm.calls.at(-1)?.system ?? '';
    expect(system).toContain('path="memory/people/小王.md"');
    expect(system).toContain('下周去北京面试');

    // The person edits and deletes a page; the index follows; bob sees none of it.
    const saved = await req(
      a,
      'PUT',
      `/api/memory-files?path=${encodeURIComponent('memory/people/导员.md')}`,
      {
        body: '## 关系\n- 辅导员，姓李',
        version: (await fileAt(a, 'memory/people/导员.md'))?.updatedAt,
      },
    );
    expect(saved.statusCode).toBe(200);
    // An edit in place keeps the old line in the trail, so the chain can be read back (Muse 1.5).
    const history = await stack.services.memory.search(unsafeCreateUserScope(a.id), {
      keywords: ['辅导员'],
      after: null,
      before: null,
    });
    expect(history.map((h) => h.text).join('\n')).toContain('已被取代：现在是「辅导员，姓李」');
    expect(
      (await req(b, 'DELETE', `/api/memory-files?path=${encodeURIComponent('memory/people/小王.md')}`))
        .statusCode,
    ).toBe(404);
    expect(
      (await req(a, 'DELETE', `/api/memory-files?path=${encodeURIComponent('memory/people/小王.md')}`))
        .statusCode,
    ).toBe(204);
    expect((await fileAt(a, 'memory/people/INDEX.md'))?.body).not.toContain('小王');
    expect(await stack.services.memory.entries(unsafeCreateUserScope(a.id), 'memory/people/小王.md')).toEqual(
      [],
    );
    expect(
      (await files(b)).filter(
        (f) => f.path.startsWith('memory/people/') && f.path !== 'memory/people/INDEX.md',
      ),
    ).toEqual([]);
    expect(
      (await req(a, 'PUT', '/api/memory-files?path=memory%2Fbank%2Fworld.md', { body: 'x', version: null }))
        .statusCode,
    ).toBe(404);
  });

  it('ADR 0051: a line is not a claim; the bank holds only what upkeep verified, never legacy rows', async () => {
    llm.push(
      toolCall('remember', {
        add: '增肌先只做到 120 斤，因为看着 130 没动力',
        section: '决定',
        replace: null,
      }),
    );
    await say(a, '先只做 120，130 看着没动力');
    expect(await claims(a)).toEqual([]);
    const experience = await fileAt(a, 'memory/bank/experience.md');
    expect(experience?.body).toContain('（还没有）');
    expect(experience?.editable).toBe(false);
    // A legacy row (ADR 0048, Q1) is searchable but never in the bank.
    await dbs.owner.db.execute(
      sql`insert into memory_claims (user_id, file, text, kind, confidence, source, status, legacy) values (${a.id}, 'memory', '旧的一条：每天跑步', 'experience', 0.9, 'you', 'active', true)`,
    );
    expect((await fileAt(a, 'memory/bank/experience.md'))?.body).not.toContain('每天跑步');
    const hits = await stack.services.memory.search(unsafeCreateUserScope(a.id), {
      keywords: ['跑步'],
      after: null,
      before: null,
    });
    expect(hits.map((h) => h.label)).toContain('MEMORY.md（旧的逐行记录）');
    expect(await claims(b)).toEqual([]);
  });

  it('asked for their own words, it searches first and answers from the original, only the owner’s', async () => {
    llm.push('好的');
    await say(a, '一个月一次大检查，一周一次小检查');
    llm.push('好的');
    await say(b, '一个月一次大检查，bob 的话');
    later(60 * 24 * 3);
    llm.push(toolCall('search_memory', { keywords: ['大检查'], after: null, before: null }));
    llm.push({ answer: '12月7日你说：「一个月一次大检查，一周一次小检查」' });
    await say(a, '我当时检查节奏原话怎么说的？');

    const choose = llm.calls.at(-2);
    expect(choose?.tools?.map((t) => t.name)).toContain('search_memory');
    expect(choose?.system).toContain('call search_memory before answering');
    const answerCall = llm.calls.at(-1);
    expect(answerCall?.system).toContain('quote their words exactly');
    expect(answerCall?.user).toContain('学生：一个月一次大检查，一周一次小检查');
    expect(answerCall?.user).toContain('助手：好的');
    expect(answerCall?.user).not.toContain('bob');
    expect(await lastReply(a)).toBe('12月7日你说：「一个月一次大检查，一周一次小检查」');

    // Nothing found: asked once more without the tool, told the search was empty.
    const before = llm.calls.length;
    llm.push(toolCall('search_memory', { keywords: ['visible progress'], after: null, before: null }));
    llm.push('翻了过去的对话，没找到 visible progress 这句。');
    await say(a, 'visible progress 那句我在哪说的');
    expect(llm.calls.length).toBe(before + 2);
    const retry = llm.calls.at(-1);
    expect(retry?.tools?.map((t) => t.name)).not.toContain('search_memory');
    expect(retry?.user).toContain('found nothing. Do not search again');
    expect(await lastReply(a)).toBe('翻了过去的对话，没找到 visible progress 这句。');

    // A message that tells something new: the empty search gives way to remember.
    llm.push(toolCall('search_memory', { keywords: ['增肌目标'], after: null, before: null }));
    llm.push(toolCall('remember', { add: '增肌先只做到 120 斤', section: '决定', replace: null }));
    await say(a, '增肌目标改一下，先只做到 120 斤');
    expect(await lastReply(a)).toContain('记下了：增肌先只做到 120 斤');
  });

  it('the search finds superseded memory with what replaced it, pages, documents and goals, within dates', async () => {
    const scope = unsafeCreateUserScope(a.id);
    const memory = stack.services.memory;
    await memory.remember(
      scope,
      { add: '目标 130 斤', section: '决定', replace: null },
      { kind: 'chat', note: '想到 130' },
    );
    later(60 * 24);
    await memory.remember(
      scope,
      { add: '目标先 120 斤', section: null, replace: '目标 130 斤' },
      { kind: 'chat', note: '先 120' },
    );
    await memory.remember(
      scope,
      {
        file: 'person',
        name: '教练',
        add: '健身房教练，说 120 比较稳',
        section: '关系',
        replace: null,
      },
      { kind: 'chat', note: '教练是我健身房教练，说 120 比较稳' },
    );
    await stack.services.artifacts.create(scope, {
      messageId: null,
      kind: 'report',
      title: '增肌计划',
      body: '第一阶段目标 120 斤，每周三练。',
      sources: [],
    });
    const recall = (keywords: string[], after: string | null = null, before: string | null = null) =>
      stack.services.memory
        .search(scope, { keywords, after, before })
        .then((hits) => hits.map((h) => `${h.where} ${h.label} ${h.text}`).join('\n'));

    const found = await recall(['130']);
    expect(found).toContain('目标 130 斤');
    expect(found).toContain('已被取代：现在是「目标先 120 斤」');
    expect(found).toContain('你说：「想到 130」');
    expect(await recall(['120'])).toContain('memory/people/教练.md');
    expect(await recall(['130'], '2026-12-09')).not.toContain('目标 130 斤');
    expect(await recall(['130'], null, '2026-12-06')).toBe('');

    // Through the chat tool: Library documents too.
    llm.push(toolCall('search_memory', { keywords: ['120'], after: null, before: null }));
    llm.push({ answer: '找到了' });
    await say(a, '我那个 120 当时怎么定的');
    expect(llm.calls.at(-1)?.user).toContain('资料库：增肌计划');
    expect(llm.calls.at(-1)?.user).toContain('取代了：「目标 130 斤」');
  });

  it('dreaming writes the night’s reflection and the synthesis, which goes with every message after', async () => {
    const dream = () => stack.services.dreaming.tickFor(unsafeCreateUserScope(a.id));
    expect(await dream()).toEqual({ kind: 'not_due' });
    llm.push('好的');
    await say(a, '你又把下午写成上午了');
    at('2026-12-08T03:40:00');
    llm.push({
      worked: ['及时把面试记进了日历'],
      ruptured: ['14:00 把下午写成了上午，被纠正'],
      repairs: ['写时间前核对上午下午'],
      becoming: '在从找工作转向准备入职',
      synthesis:
        '## 这个人是谁\n- 重独立判断\n\n## 该怎么做\n- 先给结论，带依据\n\n## 待修补\n- 时间写错过一次',
    });
    expect(await dream()).toEqual({ kind: 'done', day: '2026-12-07', items: 4, synthesis: true });
    expect(llm.calls.at(-1)?.system).toContain('no 他 or 她');
    expect(llm.calls.at(-1)?.user).toContain('学生: 你又把下午写成上午了');

    const night = await fileAt(a, 'dreams/2026-12-07.md');
    expect(night?.body).toContain('## 出了岔子\n- 14:00 把下午写成了上午，被纠正');
    expect(night).toMatchObject({ editable: false, deletable: true });
    // ADR 0051: dreaming makes no claims; the night is indexed as its own file.
    expect((await fileAt(a, 'memory/bank/reflections.md'))?.body).not.toContain('写时间前核对上午下午');
    expect(await claims(a)).toEqual([]);
    expect(
      (await stack.services.memory.entries(unsafeCreateUserScope(a.id), 'dreams/2026-12-07.md')).some((e) =>
        e.body.includes('写时间前核对上午下午'),
      ),
    ).toBe(true);
    expect((await fileAt(a, 'dreams/alignment/ALIGNMENT_SYNTHESIS.md'))?.editable).toBe(true);
    // A retry the same night does not dream again; bob, not on the list, never dreams.
    expect(await dream()).toEqual({ kind: 'not_due' });
    expect(await stack.services.dreaming.tickFor(unsafeCreateUserScope(b.id))).toEqual({ kind: 'not_due' });

    later(300);
    llm.push('好');
    await say(a, '早');
    const system = llm.calls.at(-1)?.system ?? '';
    expect(system).toContain('<synthesis>');
    expect(system).toContain('先给结论，带依据');
    expect(system).toContain('never their words');
    expect(
      (await req(b, 'GET', '/api/memory-files'))
        .json()
        .files.some((f: FileView) => f.path.startsWith('dreams/')),
    ).toBe(false);
  });

  it('the agent runtime has remember and search_memory too', async () => {
    await app.close();
    stack = await buildTestStack(dbs, {
      llm: llm.client,
      now: () => clock,
      config: { ...testConfig, AGENT_RUNTIME_USER_IDS: [a.id] },
    });
    app = stack.app;
    llm.push(
      toolCall('remember', { file: 'person', name: '小王', add: '室友', section: '关系', replace: null }),
    );
    llm.push('记住了');
    await say(a, '小王是我室友');
    const texts = ((await req(a, 'GET', '/api/conversation')).json().messages as { text: string }[]).map(
      (m) => m.text,
    );
    expect(texts).toContain('记下了（memory/people/小王.md）：室友');
    later(60);
    llm.push(toolCall('search_memory', { keywords: ['室友'], after: null, before: null }));
    llm.push('12月7日你说：「小王是我室友」');
    await say(a, '我原话怎么说小王的');
    const toolResult = JSON.stringify((llm.calls.at(-1)?.messages ?? []).filter((m) => m.role === 'tool'));
    expect(toolResult).toContain('学生：小王是我室友');
    expect(toolResult).not.toContain('我原话怎么说小王的');
    expect(await lastReply(a)).toBe('12月7日你说：「小王是我室友」');
  });

  it('the upkeep pass also keeps USER.md and the pages', async () => {
    llm.push('好的');
    await say(a, '我妈妈下周来成都看我，她不吃辣');
    later(25);
    llm.push({
      changes: [
        { file: 'person', name: '我妈', add: '妈妈', section: '关系', replace: null, why: '对话里提到' },
        { file: 'person', name: '我妈', add: '不吃辣', section: '偏好', replace: null, why: '她说的' },
        { file: 'person', add: '没名字', section: '关系', replace: null, why: '缺名字' },
      ],
      note: '记了妈妈',
    });
    expect(await stack.services.upkeep.tickFor(unsafeCreateUserScope(a.id))).toEqual({
      kind: 'done',
      changed: 2,
    });
    expect(llm.calls.at(-1)?.user).toContain('<people_and_groups>');
    expect((await fileAt(a, 'memory/people/我妈.md'))?.body).toBe(
      '## 关系\n- 妈妈（12月7日）\n\n## 偏好\n- 不吃辣（12月7日）',
    );
    const day = (await req(a, 'GET', '/api/memory-log')).json().days[0];
    expect(day.entries.map((e: { file: string }) => e.file)).toContain('person:我妈');
  });
  it("ADR 0050: today's note gets today-only lines with their time; the next chat sees it; System files lists it", async () => {
    llm.push(
      toolCall('remember', { file: 'daily', add: '今天头疼，没去上课', section: null, replace: null }),
    );
    await say(a, '今天头疼没去上课');
    expect(await lastReply(a)).toBe('记在今天的笔记：今天头疼，没去上课');
    expect(await file(a, 'memory')).toBe('');
    const note = await fileAt(a, 'memory/2026-12-07.md');
    expect(note).toMatchObject({ body: '- 14:00 今天头疼，没去上课', editable: true, deletable: true });

    // The same line again changes nothing; the next chat carries today's note.
    later(30);
    llm.push(
      toolCall('remember', { file: 'daily', add: '今天头疼，没去上课', section: null, replace: null }),
    );
    await say(a, '还是头疼');
    expect((await fileAt(a, 'memory/2026-12-07.md'))?.body).toBe('- 14:00 今天头疼，没去上课');
    llm.push('好的');
    await say(a, '晚上吃什么好');
    expect(llm.calls.at(-1)?.system).toContain(
      '<memory name="daily" path="memory/2026-12-07.md" day="今天">\n- 14:00 今天头疼，没去上课\n</memory>',
    );

    // Tomorrow it is yesterday's note; the day after, it is no longer in the prompt.
    at('2026-12-08T10:00:00');
    llm.push('好');
    await say(a, '早');
    expect(llm.calls.at(-1)?.system).toContain('day="昨天"');
    at('2026-12-09T10:00:00');
    llm.push('好');
    await say(a, '今天上什么课');
    expect(llm.calls.at(-1)?.system).not.toContain('name="daily"');

    // A note is not a claim and not in the trail of memory changes; search still finds it.
    expect((await claims(a)).some((c) => /头疼/.test(c.text))).toBe(false);
    const hits = await stack.services.memory.search(unsafeCreateUserScope(a.id), {
      keywords: ['头疼'],
      after: null,
      before: null,
    });
    expect(hits.map((h) => h.label)).toContain('memory/2026-12-07.md');

    // The person edits and deletes it; the other student never sees it.
    const put = await req(a, 'PUT', '/api/memory-files?path=memory/2026-12-07.md', {
      body: '- 14:00 头疼，下午好了',
      version: note?.updatedAt ?? null,
    });
    expect(put.statusCode).toBe(200);
    expect(await fileAt(b, 'memory/2026-12-07.md')).toBeUndefined();
    expect((await req(a, 'DELETE', '/api/memory-files?path=memory/2026-12-07.md')).statusCode).toBe(204);
    expect(await fileAt(a, 'memory/2026-12-07.md')).toBeUndefined();
  });

  it('ADR 0049: lines go under 事实 / 承诺 / 偏好; a second fact about a topic replaces its line, in place', async () => {
    llm.push(
      toolCall('remember', { add: '考研复试：初试过线了，在等复试名单', section: null, replace: null }),
    );
    await say(a, '初试过线了，在等复试名单');
    llm.push(toolCall('remember', { add: '晚上 10 点后别打扰', section: '偏好', replace: null }));
    await say(a, '晚上十点后别找我');
    llm.push(
      toolCall('remember', { add: '每周日晚上提醒选下周去哪玩，到期末为止', section: '承诺', replace: null }),
    );
    await say(a, '以后每周日晚上提醒我选下周去哪玩，到期末');
    llm.push(
      toolCall('remember', {
        add: '考研复试：初试过线了，复试名单出了，3月20日复试；只报一所，因为另一所不招调剂',
        section: '事实',
        replace: '考研复试：',
      }),
    );
    await say(a, '复试名单出了，3月20日复试，只报一所，另一所不招调剂');
    expect(await file(a, 'memory')).toBe(
      [
        '## 事实',
        '- 考研复试：初试过线了，复试名单出了，3月20日复试；只报一所，因为另一所不招调剂（12月7日）',
        '',
        '## 偏好',
        '- 晚上 10 点后别打扰（12月7日）',
        '',
        '## 承诺',
        '- 每周日晚上提醒选下周去哪玩，到期末为止（12月7日）',
      ].join('\n'),
    );
    expect(await lastReply(a)).toContain('已更新：考研复试：初试过线了，复试名单出了');
    // An old heading the model still uses goes to 事实, not back into the document.
    llm.push(toolCall('remember', { add: '这周期末周', section: '近况', replace: null }));
    await say(a, '这周期末周');
    expect(await file(a, 'memory')).not.toContain('## 近况');
  });
});
