import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openTestDatabases, resetUserData, type TestDatabases } from './db.ts';
import { extraction, fakeLlm, newItem, toolCall } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/** Goals and calendar appointments (ADR 0024): nothing is created until the student confirms. */
describe('goals and appointments', () => {
  let dbs: TestDatabases;
  let llm: ReturnType<typeof fakeLlm>;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;
  let clock = new Date('2026-11-09T11:00:00Z'); // Mon 19:00 Shanghai

  const req = (user: TestUser, method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie: user.cookie }, ...(payload ? { payload } : {}) });
  const ask = async (user: TestUser, text: string) => {
    await req(user, 'POST', '/api/messages', { text });
    await stack.drain();
    return (await req(user, 'GET', '/api/conversation')).json().messages.at(-1);
  };
  const goalArgs = {
    title: '这个月增重 500–1000 克',
    category: 'health',
    end_date: '2026-11-30',
    items: [
      { title: '早起称体重', repeat: 'daily', start_time: '07:30' },
      { title: '健身打卡', repeat: 'weekly', weekdays: [1, 3, 5], start_time: '10:00', end_time: '12:00' },
    ],
  };

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    llm = fakeLlm();
    clock = new Date('2026-11-09T11:00:00Z');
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

  it('an appointment with start and end goes into the calendar as a time block', async () => {
    llm.push(
      toolCall(
        'write_items',
        newItem({
          ...extraction({
            type: 'attend',
            title: 'coffee chat',
            start_at: '2026-11-10T14:00:00+08:00',
            due_at: '2026-11-10T14:30:00+08:00',
            requirements: null,
          }),
          is_task: undefined,
        }),
      ),
    );
    const reply = await ask(a, '明天下午2点到2点半 coffee chat');
    expect(reply.text).toContain('时间 11月10日 周二 14:00–14:30');
    expect(reply.proposal.fields).toMatchObject({
      startAt: '2026-11-10T06:00:00.000Z',
      dueAt: '2026-11-10T06:30:00.000Z',
    });
    expect((await req(a, 'POST', `/api/proposals/${reply.proposal.id}/confirm`, {})).statusCode).toBe(200);
    const day = (await req(a, 'GET', '/api/calendar?month=2026-11')).json().days['2026-11-10'];
    expect(day).toEqual([
      expect.objectContaining({ title: 'coffee chat', startAt: '2026-11-10T06:00:00.000Z', goalId: null }),
    ]);
  });

  it('a manual task with a start before its end is accepted; the reverse is refused', async () => {
    const fields = {
      type: 'attend',
      title: '组会',
      startAt: '2026-11-11T15:00:00+08:00',
      dueAt: '2026-11-11T16:00:00+08:00',
      location: null,
      requirements: null,
    };
    expect((await req(a, 'POST', '/api/tasks', { fields })).statusCode).toBe(201);
    const bad = { ...fields, title: '倒过来', startAt: '2026-11-11T17:00:00+08:00' };
    expect((await req(a, 'POST', '/api/tasks', { fields: bad })).statusCode).toBe(400);
  });

  it('the recent conversation goes to the model, so it can ask before it plans', async () => {
    llm.push('你每周哪几天能去健身房？几点方便称体重？');
    await ask(a, '我想这个月增重 500 到 1000 克');
    llm.push(toolCall('propose_goal', goalArgs));
    await ask(a, '一三五上午能去，早上七点半称');
    const user = llm.calls[1]?.user ?? '';
    expect(user).toContain('student: 我想这个月增重 500 到 1000 克');
    expect(user).toContain('assistant: 你每周哪几天能去健身房？');
    expect(user).toContain('<message>\n一三五上午能去，早上七点半称\n</message>');
  });

  it('propose_goal makes a plan card; confirming creates the tasks; progress counts ticks', async () => {
    llm.push(toolCall('propose_goal', goalArgs));
    const reply = await ask(a, '我想这个月增重 500 到 1000 克，一三五上午健身');
    expect(reply.text).toContain('· 健身打卡（每周一、三、五 10:00–12:00）');
    let goals = (await req(a, 'GET', '/api/goals')).json().goals;
    expect(goals).toHaveLength(1);
    expect(goals[0]).toMatchObject({
      status: 'proposed',
      plan: { category: 'health', endDate: '2026-11-30' },
    });
    expect((await req(a, 'GET', '/api/tasks')).json().tasks).toEqual([]);

    // Bob cannot see or confirm Alice's goal.
    expect((await req(b, 'GET', '/api/goals')).json().goals).toEqual([]);
    expect((await req(b, 'POST', `/api/goals/${goals[0].id}/confirm`, {})).statusCode).toBe(404);

    const confirmed = await req(a, 'POST', `/api/goals/${goals[0].id}/confirm`, {});
    expect(confirmed.statusCode).toBe(200);
    // 21 weigh-ins (11-10..11-30) + 9 gym sessions (Mon/Wed/Fri from 11-11).
    const tasks = (await req(a, 'GET', '/api/tasks')).json().tasks;
    expect(tasks).toHaveLength(30);
    expect(tasks[0]).toMatchObject({ title: '早起称体重', type: 'other', repeat: '每天', state: 'planned' });
    expect((await req(a, 'POST', `/api/goals/${goals[0].id}/confirm`, {})).statusCode).toBe(409);

    // Next morning: the 07:30 weigh-in is today's to-do; the rest of the month is not listed.
    clock = new Date('2026-11-10T00:00:00Z'); // Tue 08:00
    const dash = (await req(a, 'GET', '/api/dashboard')).json();
    expect(dash.overdue.map((t: { title: string }) => t.title)).toEqual(['早起称体重']);
    expect(dash.upcoming).toEqual([]);
    expect((await req(a, 'POST', `/api/tasks/${dash.overdue[0].id}/done`)).statusCode).toBe(200);

    goals = (await req(a, 'GET', '/api/goals')).json().goals;
    expect(goals[0]).toMatchObject({
      status: 'active',
      // This week: weigh-ins 11-10..11-15 (6) + gym Wed and Fri (2).
      progress: { weekDone: 1, weekTotal: 8, done: 1, total: 30 },
      next: { title: '早起称体重', dueAt: '2026-11-10T23:30:00.000Z' },
      lastDone: { title: '早起称体重' },
    });
  });

  it('dropping a goal cancels the tasks still ahead and keeps the ticked ones', async () => {
    llm.push(toolCall('propose_goal', goalArgs));
    await ask(a, '增重计划');
    const id = (await req(a, 'GET', '/api/goals')).json().goals[0].id;
    await req(a, 'POST', `/api/goals/${id}/confirm`, {});
    clock = new Date('2026-11-10T00:00:00Z');
    const first = (await req(a, 'GET', `/api/goals/${id}/tasks`)).json().tasks[0];
    await req(a, 'POST', `/api/tasks/${first.id}/done`);
    expect((await req(b, 'POST', `/api/goals/${id}/drop`)).statusCode).toBe(404);
    const dropped = await req(a, 'POST', `/api/goals/${id}/drop`);
    expect(dropped.json()).toMatchObject({ status: 'dropped', progress: { done: 1, total: 1 } });
    const open = (await req(a, 'GET', '/api/tasks')).json().tasks;
    expect(open).toEqual([]);
    expect((await req(a, 'POST', `/api/goals/${id}/drop`)).statusCode).toBe(409);
  });

  it('a new plan replaces one still waiting; an unusable plan asks again', async () => {
    llm.push(toolCall('propose_goal', goalArgs));
    await ask(a, '增重计划');
    llm.push(toolCall('propose_goal', { ...goalArgs, title: '增重（改成晚上）' }));
    await ask(a, '改成晚上去健身');
    const goals = (await req(a, 'GET', '/api/goals')).json().goals;
    const status = Object.fromEntries(
      goals.map((g: { plan: { title: string }; status: string }) => [g.plan.title, g.status]),
    );
    expect(status).toEqual({ '这个月增重 500–1000 克': 'rejected', '增重（改成晚上）': 'proposed' });
    llm.push(
      toolCall('propose_goal', {
        ...goalArgs,
        items: [{ title: 'x', repeat: 'hourly', start_time: '07:00' }],
      }),
    );
    expect((await ask(a, '随便')).text).toContain('没能把这个目标拆成具体安排');
  });
});
