import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { unsafeCreateUserScope } from '../src/platform/scope.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { fakeLlm, toolCall } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/** ADR 0046: the memory trail, and the upkeep pass when a conversation goes quiet. */
describe('memory: the trail and the upkeep pass', () => {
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
  const days = async (user: TestUser) => (await req(user, 'GET', '/api/memory-log')).json().days;
  const memoryBody = async (user: TestUser) =>
    ((await req(user, 'GET', '/api/memories')).json().memories as { name: string; body: string }[]).find(
      (m) => m.name === 'memory',
    )?.body ?? '';
  const pass = (user: TestUser) => stack.services.upkeep.tickFor(unsafeCreateUserScope(user.id));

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

  it('every change goes into the trail with where it came from, for its owner only', async () => {
    llm.push(toolCall('remember', { add: '这周感冒了', section: '近况', replace: null }));
    await say(a, '这周感冒了在家');
    later(5);
    llm.push(toolCall('remember', { add: '感冒好了', section: null, replace: '这周感冒了' }));
    await say(a, '感冒好了');
    later(5);
    const doc = await memoryBody(a);
    const v = (
      (await req(a, 'GET', '/api/memories')).json().memories as { name: string; updatedAt: string }[]
    )[0];
    await req(a, 'PUT', '/api/memories/memory', { body: `${doc}\n- 自己加的`, version: v?.updatedAt });

    const [day] = await days(a);
    expect(day.day).toBe('2026-12-04');
    expect(day.entries).toMatchObject([
      { file: 'memory', kind: 'added', line: '这周感冒了', source: 'chat', note: '这周感冒了在家' },
      {
        file: 'memory',
        kind: 'replaced',
        line: '感冒好了',
        old: '这周感冒了',
        source: 'chat',
        note: '感冒好了',
      },
      { file: 'memory', kind: 'edited', source: 'you' },
    ]);
    expect(await days(b)).toEqual([]);

    // Only its owner can delete a day, and a bad day is not found.
    expect((await req(b, 'DELETE', '/api/memory-log/2026-12-04')).statusCode).toBe(404);
    expect((await req(a, 'DELETE', '/api/memory-log/nope')).statusCode).toBe(404);
    expect((await req(a, 'DELETE', '/api/memory-log/2026-12-04')).statusCode).toBe(204);
    expect(await days(a)).toEqual([]);
  });

  it('a pass waits for the conversation to go quiet, then fixes what chat missed, with its reasons', async () => {
    llm.push('好的，路上注意安全');
    await say(a, '我下周一去成都出差三天，高铁靠窗');
    expect(await pass(a)).toEqual({ kind: 'not_due' });

    later(25);
    llm.push({
      changes: [
        {
          file: 'memory',
          add: '下周一去成都出差三天',
          section: '近况',
          replace: null,
          why: '对话里说了，没记',
        },
        { file: 'memory', add: '高铁要靠窗', section: '偏好', replace: null, why: '一直这样要' },
        { file: 'identity', add: '名字：坏', section: null, replace: '名字：', why: '不该改' },
        { file: 'memory', add: null, section: null, replace: '不存在的一行', why: '没这行' },
      ],
      note: '补了两条',
    });
    expect(await pass(a)).toEqual({ kind: 'done', changed: 2 });
    const call = llm.calls.at(-1);
    expect(call?.system).toContain('Memory is not a transcript');
    expect(call?.user).toContain('<conversation>');
    expect(call?.user).toContain('学生: 我下周一去成都出差三天，高铁靠窗');
    // ADR 0050: the pass reads today's note too.
    expect(call?.user).toContain('<today_note>');

    expect(await memoryBody(a)).toBe(
      '## 事实\n- 下周一去成都出差三天（12月4日）\n\n## 偏好\n- 高铁要靠窗（12月4日）',
    );
    const [day] = await days(a);
    expect(day.entries).toMatchObject([
      { kind: 'added', line: '下周一去成都出差三天', source: 'upkeep', note: '对话里说了，没记' },
      { kind: 'added', line: '高铁要靠窗', source: 'upkeep', note: '一直这样要' },
      { kind: 'upkeep', source: 'upkeep', note: '改了 2 条：补了两条' },
    ]);
    // The name was not touched.
    const names = ((await req(a, 'GET', '/api/memories')).json().memories as { name: string }[]).map(
      (m) => m.name,
    );
    expect(names).not.toContain('identity');

    // Nothing new since: no pass, no call.
    const calls = llm.calls.length;
    later(120);
    expect(await pass(a)).toEqual({ kind: 'not_due' });
    expect(llm.calls.length).toBe(calls);
  });

  it('at most one pass an hour; a reply with nothing to change is a fine pass', async () => {
    llm.push('好的');
    await say(a, '今天好累');
    later(25);
    llm.push({ changes: [], note: '只是聊天，没有要记的' });
    expect(await pass(a)).toEqual({ kind: 'done', changed: 0 });

    later(1);
    llm.push('嗯');
    await say(a, '晚安');
    later(24);
    expect(await pass(a)).toEqual({ kind: 'not_due' });
    later(40);
    llm.push({ changes: [] });
    expect(await pass(a)).toEqual({ kind: 'done', changed: 0 });
    const [day] = await days(a);
    expect(day.entries.map((e: { note: string }) => e.note)).toEqual(['只是聊天，没有要记的', '没有要改的']);
  });

  it('only for people on the list', async () => {
    llm.push('好的');
    await say(b, '我下周去成都');
    later(25);
    const calls = llm.calls.length;
    expect(await pass(b)).toEqual({ kind: 'not_due' });
    expect(await stack.services.upkeep.tick()).toEqual({ passes: 0 });
    expect(llm.calls.length).toBe(calls);
  });
});
