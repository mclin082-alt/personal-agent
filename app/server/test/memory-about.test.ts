import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openTestDatabases, resetUserData, type TestDatabases } from './db.ts';
import { fakeLlm } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/** B02 "About me": the student writes it in Settings; it goes with every chat message, as data. */
describe('memory: About me', () => {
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

  it('saves, replaces and clears the text, for its owner only', async () => {
    expect((await req(a, 'PUT', '/api/memories/about', { body: '  大三，计算机专业  ' })).statusCode).toBe(
      204,
    );
    expect(await memories(a)).toMatchObject([{ name: 'about', title: '关于我', body: '大三，计算机专业' }]);
    expect(await memories(b)).toEqual([]);

    await req(a, 'PUT', '/api/memories/about', { body: '大四，在准备考研' });
    expect((await memories(a))[0].body).toBe('大四，在准备考研');

    await req(a, 'PUT', '/api/memories/about', { body: '   ' });
    expect(await memories(a)).toEqual([]);
  });

  it('rejects text over the limit and unauthenticated writes', async () => {
    expect((await req(a, 'PUT', '/api/memories/about', { body: 'x'.repeat(1001) })).statusCode).toBe(400);
    const anon = await app.inject({ method: 'PUT', url: '/api/memories/about', payload: { body: 'hi' } });
    expect(anon.statusCode).toBe(401);
    expect(await memories(a)).toEqual([]);
  });

  it('is in the chat prompt as data, and only for its owner', async () => {
    await req(a, 'PUT', '/api/memories/about', { body: '周一到周五上午有课' });
    llm.push('好的');
    await req(a, 'POST', '/api/messages', { text: '你好' });
    await stack.drain();
    expect(llm.calls.at(-1)?.system).toContain('<memory name="about">\n周一到周五上午有课\n</memory>');

    llm.push('好的');
    await req(b, 'POST', '/api/messages', { text: '你好' });
    await stack.drain();
    expect(llm.calls.at(-1)?.system).not.toContain('<memory name="about">');
  });
});
