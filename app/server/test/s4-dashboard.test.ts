import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { extraction, fakeLlm } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/** S4: dashboard and calendar (F06, F14; ADR 0016: no reminders in the Web phase). */
describe('S4 dashboard and calendar', () => {
  let dbs: TestDatabases;
  let clock: Date;
  let llm: ReturnType<typeof fakeLlm>;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;

  const req = (u: TestUser, method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie: u.cookie }, ...(payload ? { payload } : {}) });
  const add = async (u: TestUser, title: string, dueAt: string | null, type = 'submit') => {
    const r = await req(u, 'POST', '/api/tasks', {
      fields: { type, title, dueAt, location: null, requirements: null },
    });
    expect(r.statusCode, title).toBe(201);
    return r.json();
  };
  const titles = (list: { title: string }[]) => list.map((t) => t.title);

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    clock = new Date('2026-11-04T02:00:00Z'); // Wed 10:00 Shanghai
    llm = fakeLlm();
    await app?.close();
    stack = await buildTestStack(dbs, {
      llm: llm.client,
      now: () => clock,
      config: { ...testConfig, LLM_DAILY_LIMIT: 1 },
    });
    app = stack.app;
    a = await registerUser(app, dbs, 'alice');
    b = await registerUser(app, dbs, 'bob');
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('groups open tasks into overdue / today / upcoming / no deadline, in Shanghai days (F14)', async () => {
    await add(a, '早上的课', '2026-11-04T00:30:00.000Z'); // today 08:30, passed
    await add(a, '今晚交作业', '2026-11-04T15:59:00.000Z'); // today 23:59
    await add(a, '明早体检', '2026-11-04T16:30:00.000Z', 'attend'); // tomorrow 00:30
    await add(a, '下周答辩', '2026-11-12T06:00:00.000Z', 'attend');
    // An item without a date can no longer be added (N17: the form needs a date); one from before stays.
    await dbs.owner.db.execute(
      sql`insert into tasks (user_id, type, title, state, dedupe_key) values (${a.id}, 'collect', '取快递', 'planned', 'legacy')`,
    );
    const done = await add(a, '已交的报告', '2026-11-04T08:00:00.000Z');
    await req(a, 'POST', `/api/tasks/${done.id}/done`);
    const cancelled = await add(a, '取消的活动', '2026-11-04T09:00:00.000Z');
    await req(a, 'POST', `/api/tasks/${cancelled.id}/cancel`);

    const d = (await req(a, 'GET', '/api/dashboard')).json();
    expect(titles(d.overdue)).toEqual(['早上的课']);
    expect(titles(d.today)).toEqual(['今晚交作业']);
    expect(titles(d.upcoming)).toEqual(['明早体检', '下周答辩']);
    expect(titles(d.noDue)).toEqual(['取快递']);
    expect(d.followUps).toEqual([]);
    expect(titles(d.recentlyDone)).toEqual(['已交的报告']);
    expect(d.now).toBe('2026-11-04T02:00:00.000Z');

    // Time passes: tonight's task becomes overdue without any write.
    clock = new Date('2026-11-04T16:05:00Z');
    const later = (await req(a, 'GET', '/api/dashboard')).json();
    expect(titles(later.overdue)).toEqual(['早上的课', '今晚交作业']);
    expect(titles(later.today)).toEqual(['明早体检']);
  });

  it('an item from chat is in the dashboard at once (ADR 0039); an edit moves it', async () => {
    llm.push(extraction({ title: '高数作业', due_at: '2026-11-04T23:59:00+08:00' }));
    await req(a, 'POST', '/api/messages', { text: '高数作业今晚交' });
    await stack.drain();
    const after = (await req(a, 'GET', '/api/dashboard')).json();
    expect(after.pending).toEqual([]);
    expect(titles(after.today)).toEqual(['高数作业']);
    // An edit moves it between groups at once.
    const t = after.today[0];
    await req(a, 'PATCH', `/api/tasks/${t.id}`, {
      fields: {
        type: t.type,
        title: t.title,
        dueAt: '2026-11-06T15:59:00.000Z',
        location: null,
        requirements: null,
      },
    });
    expect(titles((await req(a, 'GET', '/api/dashboard')).json().upcoming)).toEqual(['高数作业']);
  });

  it('lists follow-up tasks separately from overdue ones', async () => {
    const t = await add(a, '实验报告', '2026-11-03T10:00:00.000Z');
    // S5 will move tasks to follow_up through the state machine; here the state is set directly.
    await dbs.owner.db.execute(sql`update tasks set state = 'follow_up' where id = ${t.id}`);
    const d = (await req(a, 'GET', '/api/dashboard')).json();
    expect(titles(d.followUps)).toEqual(['实验报告']);
    expect(d.overdue).toEqual([]);
  });

  it('calendar: tasks by Shanghai date for a month, including done, without cancelled', async () => {
    await add(a, '月底', '2026-11-30T15:30:00.000Z'); // Nov 30 23:30 local
    await add(a, '月初', '2026-11-30T16:30:00.000Z'); // Dec 1 00:30 local
    const done = await add(a, '完成的', '2026-11-10T02:00:00.000Z');
    await req(a, 'POST', `/api/tasks/${done.id}/done`);
    const gone = await add(a, '取消的', '2026-11-10T03:00:00.000Z');
    await req(a, 'POST', `/api/tasks/${gone.id}/cancel`);
    const noDate = await req(a, 'POST', '/api/tasks', {
      fields: { type: 'submit', title: '没有日期', dueAt: null, location: null, requirements: null },
    });
    expect(noDate.statusCode).toBe(400);

    const nov = (await req(a, 'GET', '/api/calendar?month=2026-11')).json();
    expect(nov.month).toBe('2026-11');
    expect(Object.keys(nov.days).sort()).toEqual(['2026-11-10', '2026-11-30']);
    expect(nov.days['2026-11-10'].map((t: { title: string; state: string }) => [t.title, t.state])).toEqual([
      ['完成的', 'completed'],
    ]);
    const dec = (await req(a, 'GET', '/api/calendar?month=2026-12')).json();
    expect(Object.keys(dec.days)).toEqual(['2026-12-01']);
    // Default month is the current Shanghai month; bad months are rejected.
    expect((await req(a, 'GET', '/api/calendar')).json().month).toBe('2026-11');
    for (const bad of ['2026-13', '2026-1', 'x', '2026-11-01']) {
      expect((await req(a, 'GET', `/api/calendar?month=${bad}`)).statusCode, bad).toBe(400);
    }
  });

  it("isolation: B's dashboard and calendar never show A's tasks or proposals (F01)", async () => {
    await add(a, 'A 的任务', '2026-11-04T10:00:00.000Z');
    llm.push(extraction());
    await req(a, 'POST', '/api/messages', { text: 'A 的通知' });
    await stack.drain();
    const d = (await req(b, 'GET', '/api/dashboard')).json();
    for (const k of ['overdue', 'today', 'upcoming', 'noDue', 'followUps', 'pending', 'recentlyDone']) {
      expect(d[k], k).toEqual([]);
    }
    expect((await req(b, 'GET', '/api/calendar?month=2026-11')).json().days).toEqual({});
  });

  it('a student at the model cap still sees the dashboard and calendar (N08, ADR 0014)', async () => {
    llm.push(extraction());
    await req(a, 'POST', '/api/messages', { text: '第一条' });
    await req(a, 'POST', '/api/messages', { text: '第二条' });
    await stack.drain();
    const conv = (await req(a, 'GET', '/api/conversation')).json().messages;
    expect(conv.filter((m: { status: string }) => m.status === 'limited')).toHaveLength(1);
    await add(a, '手动添加', '2026-11-05T02:00:00.000Z');
    const d = (await req(a, 'GET', '/api/dashboard')).json();
    expect(titles(d.upcoming)).toEqual(['手动添加', '高数作业第三章']);
    expect(d.pending).toHaveLength(0);
    expect(Object.keys((await req(a, 'GET', '/api/calendar?month=2026-11')).json().days)).toEqual([
      '2026-11-05',
      '2026-11-06',
    ]);
  });
});
