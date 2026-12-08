import { MEMORY_DEFAULTS, MEMORY_DOC_MAX_CHARS } from '@pa/domain';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { unsafeCreateUserScope } from '../src/platform/scope.ts';
import { openTestDatabases, resetUserData, type TestDatabases } from './db.ts';
import { fakeLlm, toolCall } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/**
 * ADR 0043: the memory document. The student saves it whole in Settings, the model edits one line
 * through remember, and it goes with every chat message, as data.
 */
describe('memory: the document', () => {
  let dbs: TestDatabases;
  let llm: ReturnType<typeof fakeLlm>;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;
  const clock = new Date('2026-11-12T08:00:00Z');

  const req = (user: TestUser, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie: user.cookie }, ...(payload ? { payload } : {}) });
  const memories = async (user: TestUser) => (await req(user, 'GET', '/api/memories')).json().memories;

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    clock.setTime(Date.parse('2026-11-12T08:00:00Z'));
    await resetUserData(dbs.owner);
    llm = fakeLlm();
    await app?.close();
    stack = await buildTestStack(dbs, { llm: llm.client, now: () => clock });
    app = stack.app;
    a = await registerUser(app, dbs, 'alice');
    b = await registerUser(app, dbs, 'bob');
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  const save = (user: TestUser, text: string, version: string | null) =>
    req(user, 'PUT', '/api/memories/memory', { body: text, version });

  it('saves, replaces and clears the text, for its owner only', async () => {
    const first = await save(a, '  ## 关于我\n大三，计算机专业  ', null);
    expect(first.statusCode).toBe(200);
    expect(await memories(a)).toMatchObject([
      { name: 'memory', title: '我的记忆', body: '## 关于我\n大三，计算机专业' },
    ]);
    expect(await memories(b)).toEqual([]);

    const v1 = first.json().memory.updatedAt;
    clock.setTime(clock.getTime() + 60_000);
    const second = await save(a, '大四，在准备考研', v1);
    expect(second.statusCode).toBe(200);
    expect((await memories(a))[0].body).toBe('大四，在准备考研');

    await save(a, '   ', second.json().memory.updatedAt);
    expect(await memories(a)).toEqual([]);
  });

  it('refuses a save made on an old version, and gives back the current text', async () => {
    const v1 = (await save(a, '大三', null)).json().memory.updatedAt;
    clock.setTime(clock.getTime() + 60_000);
    // The model writes in between.
    await stack.services.memory.remember(unsafeCreateUserScope(a.id), {
      add: '这周期末周',
      section: '近况',
      replace: null,
    });
    const stale = await save(a, '大四', v1);
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({
      error: 'memory_changed',
      memory: { body: '大三\n\n## 事实\n- 这周期末周（11月12日）' },
    });
    expect((await save(a, '大四', null)).statusCode).toBe(409);
  });

  it('rejects text over the limit and unauthenticated writes', async () => {
    expect((await save(a, 'x'.repeat(MEMORY_DOC_MAX_CHARS + 1), null)).statusCode).toBe(400);
    const anon = await app.inject({
      method: 'PUT',
      url: '/api/memories/memory',
      payload: { body: 'hi', version: null },
    });
    expect(anon.statusCode).toBe(401);
    expect(await memories(a)).toEqual([]);
  });

  it('is in the chat prompt as data, with the no-surprises rule, and only for its owner', async () => {
    await save(a, '周一到周五上午有课', null);
    llm.push('好的');
    await req(a, 'POST', '/api/messages', { text: '你好' });
    await stack.drain();
    const system = llm.calls.at(-1)?.system ?? '';
    expect(system).toContain('<memory name="memory">\n周一到周五上午有课\n</memory>');
    expect(system).toContain('no surprises');

    llm.push('好的');
    await req(b, 'POST', '/api/messages', { text: '你好' });
    await stack.drain();
    expect(llm.calls.at(-1)?.system).not.toContain('<memory name="memory">');
  });

  it('a line the student edits is what the model sees next', async () => {
    llm.push(toolCall('remember', { add: '高铁要靠窗', section: '偏好', replace: null }));
    await req(a, 'POST', '/api/messages', { text: '我坐高铁喜欢靠窗' });
    await stack.drain();
    const doc = (await memories(a))[0];
    await save(a, doc.body.replace('靠窗', '靠过道'), doc.updatedAt);
    llm.push('好的');
    await req(a, 'POST', '/api/messages', { text: '帮我看看票' });
    await stack.drain();
    expect(llm.calls.at(-1)?.system).toContain('- 高铁要靠过道（11月12日）');
  });

  // ADR 0045: the assistant's own files.
  const saveFile = (user: TestUser, name: string, text: string, version: string | null) =>
    req(user, 'PUT', `/api/memories/${name}`, { body: text, version });

  it('every chat prompt carries its own files, defaults filled in, after the rules', async () => {
    llm.push('好的');
    await req(a, 'POST', '/api/messages', { text: '你好' });
    await stack.drain();
    const system = llm.calls.at(-1)?.system ?? '';
    expect(system).toContain('personal assistant working for one person in China');
    expect(system).not.toContain('task app for Chinese university students');
    expect(system).toContain('Your name is 助理.');
    expect(system).toContain(`<soul file="SOUL.md">\n${MEMORY_DEFAULTS.soul}\n</soul>`);
    expect(system).toContain('<agents file="AGENTS.md">\n(empty)\n</agents>');
    expect(system.indexOf('Your own files')).toBeGreaterThan(system.indexOf('Rules:'));
  });

  it('the person renames it and rewrites SOUL.md; empty text brings the default back', async () => {
    const r = await saveFile(a, 'identity', '- 名字：阿福', null);
    expect(r.statusCode).toBe(200);
    await saveFile(a, 'soul', '- 说话带点幽默', null);
    llm.push('好的');
    await req(a, 'POST', '/api/messages', { text: '你好' });
    await stack.drain();
    const system = llm.calls.at(-1)?.system ?? '';
    expect(system).toContain('Your name is 阿福.');
    expect(system).toContain('<soul file="SOUL.md">\n- 说话带点幽默\n</soul>');
    expect((await memories(b)).map((m: { name: string }) => m.name)).toEqual([]);

    await saveFile(a, 'identity', '', r.json().memory.updatedAt);
    expect((await stack.services.memory.self(unsafeCreateUserScope(a.id))).name).toBe('助理');
  });

  it('refuses a file that is not editable and text over its own cap', async () => {
    expect((await saveFile(a, 'coffee', 'x', null)).statusCode).toBe(404);
    expect((await saveFile(a, 'nope', 'x', null)).statusCode).toBe(404);
    expect((await saveFile(a, 'identity', 'x'.repeat(301), null)).statusCode).toBe(400);
  });

  it('remember renames it from the default, and the reply says the new name', async () => {
    llm.push(toolCall('remember', { file: 'identity', add: '名字：小林', section: null, replace: '名字：' }));
    await req(a, 'POST', '/api/messages', { text: '以后叫你小林' });
    await stack.drain();
    const files = await memories(a);
    expect(files).toMatchObject([{ name: 'identity', body: '## 名字\n- 名字：小林' }]);
    const conv = (await req(a, 'GET', '/api/conversation')).json();
    expect(JSON.stringify(conv)).toContain('以后我叫小林。');
  });

  it('a correction lands in AGENTS.md with its day, not in the memory document', async () => {
    llm.push(
      toolCall('remember', { file: 'agents', add: '别每次都问要不要提醒', section: '教训', replace: null }),
    );
    await req(a, 'POST', '/api/messages', { text: '别每次都问我要不要提醒' });
    await stack.drain();
    expect(await memories(a)).toMatchObject([
      { name: 'agents', body: '## 教训\n- 别每次都问要不要提醒（11月12日）' },
    ]);
    llm.push('好的');
    await req(a, 'POST', '/api/messages', { text: '明天开会' });
    await stack.drain();
    expect(llm.calls.at(-1)?.system).toContain('- 别每次都问要不要提醒（11月12日）');
  });
});
