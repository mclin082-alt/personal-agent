import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { unsafeCreateUserScope } from '../src/platform/scope.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { fakeLlm, toolCall } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/**
 * ADR 0051 phase 1 (memory spec 9.1): the entry index, claims extracted by upkeep and checked by
 * the server, the 核实摘录 in today's note, memory_explain and memory_get. Samples are made up.
 */
describe('memory phase 1: entries, extracted claims, explain and get', () => {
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
  const messages = async (user: TestUser) =>
    (await req(user, 'GET', '/api/conversation')).json().messages as {
      id: string;
      direction: string;
      text: string;
    }[];
  const idOf = async (user: TestUser, text: string) =>
    (await messages(user)).find((m) => m.text === text)?.id ?? '';
  const lastReply = async (user: TestUser) =>
    (await messages(user)).filter((m) => m.direction === 'out').at(-1)?.text ?? '';
  const scope = (user: TestUser) => unsafeCreateUserScope(user.id);
  const memory = () => stack.services.memory;
  const pass = (user: TestUser) => stack.services.upkeep.tickFor(scope(user));
  const files = async (user: TestUser) =>
    (await req(user, 'GET', '/api/memory-files')).json().files as {
      path: string;
      body: string;
      appendix?: string | null;
    }[];

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    at('2026-12-04T14:00:00');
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

  it('every content line is an entry after any write; a removal shifts later citations; another user sees none', async () => {
    const saved = await memory().saveDocument(
      scope(a),
      'memory',
      '## 事实\n- 在成都读研二\n- 周三下午有实验课\n\n## 偏好\n- 晚上 10 点后别打扰',
      null,
    );
    expect(saved.ok).toBe(true);
    expect(await memory().entries(scope(a), 'MEMORY.md')).toEqual([
      { line: 2, section: '事实', body: '- 在成都读研二' },
      { line: 3, section: '事实', body: '- 周三下午有实验课' },
      { line: 6, section: '偏好', body: '- 晚上 10 点后别打扰' },
    ]);
    const r = await memory().remember(
      scope(a),
      { add: null, section: null, replace: '在成都读研二' },
      { kind: 'chat' },
    );
    expect(r.kind).toBe('removed');
    expect((await memory().entries(scope(a), 'MEMORY.md')).map((e) => [e.line, e.body])).toEqual([
      [2, '- 周三下午有实验课'],
      [5, '- 晚上 10 点后别打扰'],
    ]);
    // remember returns the new line's citation (memory spec 3.1).
    const added = await memory().remember(
      scope(a),
      { add: '周五交实验报告', section: '事实', replace: null },
      { kind: 'chat' },
    );
    expect(added.citation).toBe('MEMORY.md#L3');
    // Pages and daily notes are indexed too; generated files are not.
    await memory().remember(
      scope(a),
      { file: 'daily', add: '今天头疼', section: null, replace: null },
      { kind: 'chat' },
    );
    expect(await memory().entries(scope(a), 'memory/2026-12-04.md')).toEqual([
      { line: 1, section: null, body: '- 14:00 今天头疼' },
    ]);
    expect(await memory().entries(scope(a), 'memory/bank/world.md')).toEqual([]);
    // Another user: nothing through the service, nothing through RLS.
    expect(await memory().entries(scope(b), 'MEMORY.md')).toEqual([]);
    const visible = (user: TestUser) =>
      dbs.app.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.user_id', ${user.id}, true)`);
        return (await tx.execute<{ n: number }>(sql`select count(*)::int as n from memory_entries`)).rows[0]
          ?.n;
      });
    expect(await visible(b)).toBe(0);
    expect(await visible(a)).toBeGreaterThan(0);
  });

  it('upkeep extracts claims the server checked, shows them in today’s note, and explain follows them both ways', async () => {
    llm.push('好的');
    await say(a, '工作日早上回短一点');
    llm.push('好的');
    await say(b, '我工作日早上也想短一点');
    const mine = await idOf(a, '工作日早上回短一点');
    const bobs = await idOf(b, '我工作日早上也想短一点');
    later(25);
    llm.push({
      claims: [
        {
          op: 'add',
          kind: 'preference',
          salience: 'medium',
          text: '工作日早上希望回复简短。',
          quote: '工作日早上回短一点',
          speaker: 'user',
          evidence: [`message:${mine}`],
        },
        {
          op: 'add',
          kind: 'preference',
          salience: 'high',
          text: '早上不要发消息。',
          quote: '早上别发消息',
          speaker: 'user',
          evidence: [`message:${mine}`],
        },
        {
          op: 'add',
          kind: 'preference',
          salience: 'low',
          text: '也想短一点。',
          quote: '也想短一点',
          speaker: 'user',
          evidence: [`message:${bobs}`],
        },
        {
          op: 'add',
          kind: 'fact',
          salience: 'low',
          text: '卡号 6222020200112233445',
          quote: '回短一点',
          speaker: 'user',
          evidence: [`message:${mine}`],
        },
      ],
      changes: [
        {
          file: 'memory',
          add: '回复：工作日早上回短一点',
          section: '偏好',
          replace: null,
          claim: 0,
          why: '她说的偏好',
        },
      ],
      note: '记了一条偏好',
    });
    expect(await pass(a)).toEqual({ kind: 'done', changed: 1 });
    // The run saw message ids, numbered files and the active claims.
    expect(llm.calls.at(-1)?.user).toContain(`[message:${mine}]`);
    expect(llm.calls.at(-1)?.user).toContain('<active_claims>');

    const claims = await memory().claims(scope(a));
    expect(claims).toHaveLength(1);
    const first = claims[0];
    expect(first).toMatchObject({
      kind: 'preference',
      salience: 'medium',
      quote: '工作日早上回短一点',
      speaker: 'user',
      status: 'active',
      confidence: 0.9,
      legacy: false,
      evidence: [{ type: 'message', id: mine }],
    });
    const runs = await dbs.owner.db.execute<{
      status: string;
      counts: Record<string, number>;
      dropped: { reason: string }[];
    }>(sql`select status, counts, dropped from memory_runs where user_id = ${a.id}`);
    expect(runs.rows).toHaveLength(1);
    expect(runs.rows[0]?.status).toBe('ok');
    expect(runs.rows[0]?.counts).toMatchObject({ claimsAdded: 1, linesAdded: 1 });
    expect(runs.rows[0]?.dropped.map((d) => d.reason)).toEqual([
      'quote_not_in_evidence',
      'evidence_missing',
      'sensitive',
    ]);
    expect(await memory().claims(scope(b))).toEqual([]);

    // Today's note view: the run's 核实摘录, read only, after the note.
    const note = (await files(a)).find((f) => f.path === 'memory/2026-12-04.md');
    const hex = first?.id.replace(/-/g, '') ?? '';
    expect(note?.appendix).toContain('## 核实摘录 14:25（run ');
    expect(note?.appendix).toContain('- [preference|medium] 工作日早上希望回复简短。');
    expect(note?.appendix).toContain(`  - claim: ${hex}`);
    expect(note?.appendix).toContain('  - quote: 「工作日早上回短一点」');
    expect(note?.appendix).toContain(`  - sources: message:${mine}`);
    expect(note?.body).toBe('');
    expect((await files(a)).find((f) => f.path === 'memory/bank/opinions.md')?.body).toContain(
      '工作日早上希望回复简短。',
    );

    // The consolidated MEMORY.md line explains with its claim; a hand-written one says it has none.
    expect(await memory().entries(scope(a), 'MEMORY.md')).toEqual([
      { line: 2, section: '偏好', body: '- 回复：工作日早上回短一点（12月4日）' },
    ]);
    const line = (await memory().explain(scope(a), { target: 'MEMORY.md#L2' }))?.text;
    expect(line).toContain('后台整理');
    expect(line).toContain(`claim ${hex}`);
    expect(line).toContain('「工作日早上回短一点」');
    const doc = (await memory().list(scope(a))).find((m) => m.name === 'memory');
    await memory().saveDocument(scope(a), 'memory', `${doc?.body}\n- 自己写的一行`, doc?.updatedAt ?? null);
    expect((await memory().explain(scope(a), { target: 'MEMORY.md#L3' }))?.plain).toEqual([
      'MEMORY.md 第 3 行写着：自己写的一行。这条没有核实过的来源，是从文件这一行直接索引的。',
    ]);

    // She says it again: reinforced, and the evidence it already has is not added twice.
    later(60);
    llm.push('好');
    await say(a, '对，早上回短点');
    const again = await idOf(a, '对，早上回短点');
    later(25);
    llm.push({
      claims: [
        {
          op: 'reinforce',
          claim: hex,
          evidence: [`message:${mine}`, `message:${again}`, `message:${again}`],
        },
      ],
      changes: [],
      note: '又说了一次',
    });
    expect(await pass(a)).toEqual({ kind: 'done', changed: 0 });
    const twice = (await memory().claims(scope(a))).find((c) => c.id === first?.id);
    expect(twice?.times).toBe(2);
    expect(twice?.evidence).toEqual([
      { type: 'message', id: mine },
      { type: 'message', id: again },
    ]);

    // Two hours later she changes it: a correction supersedes the old claim, in the same run.
    later(120);
    llm.push('好');
    await say(a, '其实早上详细点也行');
    const fix = await idOf(a, '其实早上详细点也行');
    later(25);
    llm.push({
      claims: [
        {
          op: 'supersede',
          claim: hex,
          kind: 'correction',
          salience: 'high',
          text: '早上回复详细一点也可以。',
          quote: '早上详细点也行',
          speaker: 'user',
          evidence: [`message:${fix}`],
        },
        { op: 'reinforce', claim: hex, evidence: [`message:${fix}`] },
      ],
      changes: [
        {
          file: 'memory',
          add: '回复：早上详细点也行',
          section: '偏好',
          replace: '回复：工作日早上回短一点',
          claim: 0,
          why: '她改了',
        },
      ],
      note: '更新偏好',
    });
    expect(await pass(a)).toEqual({ kind: 'done', changed: 1 });
    const after = await memory().claims(scope(a));
    const old = after.find((c) => c.id === first?.id);
    const fresh = after.find((c) => c.kind === 'correction');
    expect(old).toMatchObject({ status: 'superseded', supersededBy: fresh?.id });
    expect(fresh).toMatchObject({ status: 'active', supersedes: first?.id });
    expect((await memory().explain(scope(a), { target: fresh?.id ?? '' }))?.text).toContain('取代了：claim');
    const back = await memory().explain(scope(a), { target: hex });
    expect(back?.text).toContain('被取代：claim');
    expect(back?.text).toContain('已被取代');
    // Said plainly for the person, with no ids: the day, their words, and what it became.
    expect(back?.plain).toEqual([
      '12月4日你说「工作日早上回短一点」，之后又提过 1 次（最近一次 12月4日），后来改了（12月4日）：早上回复详细一点也可以。',
    ]);
    // By its words, as the chat asks; never another person's.
    expect((await memory().explain(scope(a), { keywords: ['详细'] }))?.text).toContain('「早上详细点也行」');
    expect(await memory().explain(scope(b), { target: hex })).toBeNull();
    expect(await memory().explain(scope(b), { keywords: ['详细'] })).toBeNull();

    // memory_get reads lines as they are now, by citation.
    expect(await memory().get(scope(a), { path: 'MEMORY.md#L2' })).toBe(
      'MEMORY.md#L2（共 3 行）\n2| - 回复：早上详细点也行（12月4日）',
    );
    expect(await memory().get(scope(a), { path: 'memory/people/nobody.md' })).toBeNull();

    // Days later the day with no note of its own still shows its 核实摘录.
    later(3 * 24 * 60);
    const past = (await files(a)).find((f) => f.path === 'memory/2026-12-04.md');
    expect(past?.body).toBe('');
    expect(past?.appendix).toContain('## 核实摘录 14:25（run ');
    expect((await files(b)).some((f) => f.path === 'memory/2026-12-04.md')).toBe(false);
    expect(await memory().get(scope(b), { path: 'MEMORY.md#L2' })).toBeNull();
  });

  it('the chat answers 「你怎么知道」 from memory_explain, and a quote not in what was found is not shown', async () => {
    llm.push('好的');
    await say(a, '工作日早上回短一点');
    const mine = await idOf(a, '工作日早上回短一点');
    later(25);
    llm.push({
      claims: [
        {
          op: 'add',
          kind: 'preference',
          salience: 'medium',
          text: '工作日早上希望回复简短。',
          quote: '工作日早上回短一点',
          speaker: 'user',
          evidence: [`message:${mine}`],
        },
      ],
      changes: [],
      note: '',
    });
    await pass(a);
    later(60);
    llm.push(toolCall('memory_explain', { target: null, keywords: ['简短'] }));
    llm.push({ answer: '12月4日你说：「工作日早上回短一点」' });
    await say(a, '你怎么知道我喜欢简短的？');
    const choose = llm.calls.at(-2);
    // memory_get is for the agent runtime only: in one call it took the place of remember.
    const offered = choose?.tools?.map((t) => t.name) ?? [];
    expect(offered).toContain('memory_explain');
    expect(offered).not.toContain('memory_get');
    expect(choose?.system).toContain('- memory_explain: only when they ask how you know something');
    expect(llm.calls.at(-1)?.user).toContain('原话：「工作日早上回短一点」');
    expect(await lastReply(a)).toBe('12月4日你说：「工作日早上回短一点」');

    later(5);
    llm.push(toolCall('memory_explain', { target: null, keywords: ['简短'] }));
    llm.push({ answer: '你说过「早上别理我」' });
    await say(a, '这条哪来的');
    expect(await lastReply(a)).toContain('我查到的记录是这样的');
    expect(await lastReply(a)).not.toContain('早上别理我');

    later(5);
    llm.push(toolCall('memory_explain', { target: null, keywords: ['咖啡'] }));
    await say(a, '你怎么知道我爱喝咖啡');
    expect(await lastReply(a)).toContain('没找到这条的来源记录');
  });
});
