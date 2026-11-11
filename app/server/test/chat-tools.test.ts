import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { toolArguments } from '../src/modules/understanding/tools.ts';
import type { Weather, WeatherOutcome } from '../src/modules/weather/index.ts';
import { openTestDatabases, resetUserData, type TestDatabases } from './db.ts';
import { extraction, fakeLlm, toolCall } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/** Typed messages: the model picks a tool; data changes still need a confirmed card (chat-input design). */
describe('chat tools', () => {
  let dbs: TestDatabases;
  let llm: ReturnType<typeof fakeLlm>;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;
  let weatherCalls: { city: string; day: string }[];
  let weatherResult: WeatherOutcome;
  const clock = new Date('2026-11-04T02:00:00Z'); // Wed 10:00 Shanghai

  const weather: Weather = {
    async forecast(city, day) {
      weatherCalls.push({ city, day });
      return weatherResult;
    },
  };
  const req = (user: TestUser, method: 'GET' | 'POST', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie: user.cookie }, ...(payload ? { payload } : {}) });
  const ask = async (user: TestUser, text: string) => {
    await req(user, 'POST', '/api/messages', { text });
    await stack.drain();
    return (await req(user, 'GET', '/api/conversation')).json().messages.at(-1);
  };
  async function addTask(user: TestUser, title: string, dueAt: string | null) {
    const r = await req(user, 'POST', '/api/tasks', {
      fields: { type: 'submit', title, dueAt, location: null, requirements: null },
    });
    expect(r.statusCode).toBeLessThan(300);
  }

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    llm = fakeLlm();
    weatherCalls = [];
    weatherResult = {
      ok: true,
      value: {
        city: '北京',
        date: '2026-11-05',
        code: 63,
        tempMax: 8.4,
        tempMin: 1.2,
        rainChance: 80,
        fetchedAt: clock,
        source: 'Open-Meteo',
      },
    };
    await app?.close();
    stack = await buildTestStack(dbs, { llm: llm.client, now: () => clock, weather });
    app = stack.app;
    a = await registerUser(app, dbs, 'alice');
    b = await registerUser(app, dbs, 'bob');
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('sends the tool list and treats the message as data inside <message>', async () => {
    llm.push('你好！');
    await ask(a, '你好');
    const call = llm.calls[0];
    expect(call?.tools?.map((t) => t.name)).toEqual([
      'propose_task',
      'propose_goal',
      'find_my_tasks',
      'get_weather',
      'write_document',
    ]);
    expect(call?.user).toContain('<message>\n你好\n</message>');
  });

  it('find_my_tasks answers from the student’s own tasks, not from the model', async () => {
    await addTask(a, '高数作业', '2026-11-04T15:00:00.000Z'); // today 23:00
    await addTask(a, '英语听力', '2026-11-20T15:00:00.000Z');
    await addTask(b, '别人的秘密任务', '2026-11-04T15:00:00.000Z');
    llm.push(toolCall('find_my_tasks', { kind: 'today' }));
    const reply = await ask(a, '今天有什么事');
    expect(reply.text).toContain('高数作业');
    expect(reply.text).not.toContain('英语听力');
    expect(reply.text).not.toContain('别人的秘密任务');
    expect(reply.proposal).toBeNull();
    expect(llm.calls).toHaveLength(1);
  });

  it('find_my_tasks search matches a keyword; an empty result says so', async () => {
    await addTask(a, '高数作业', '2026-11-06T15:00:00.000Z');
    llm.push(
      toolCall('find_my_tasks', { kind: 'search', keyword: '高数' }),
      toolCall('find_my_tasks', { kind: 'search', keyword: '化学' }),
    );
    expect((await ask(a, '高数作业什么时候交')).text).toContain('高数作业');
    expect((await ask(a, '化学呢')).text).toContain('没有找到');
  });

  it('get_weather answers from the weather service with a template', async () => {
    llm.push(toolCall('get_weather', { city: '北京', day: 'tomorrow' }));
    const reply = await ask(a, '明天北京会下雨吗');
    expect(weatherCalls).toEqual([{ city: '北京', day: 'tomorrow' }]);
    expect(reply.text).toContain('北京明天：中雨，1~8°C，降水概率 80%。记得带伞。');
    expect(reply.text).toContain('Open-Meteo');
  });

  it('weather failures say so and invent nothing', async () => {
    weatherResult = { ok: false, error: 'unavailable' };
    llm.push(toolCall('get_weather', { city: '北京' }));
    expect((await ask(a, '今天北京天气')).text).toContain('暂时查不到天气');
    weatherResult = { ok: false, error: 'city_unknown' };
    llm.push(toolCall('get_weather', { city: '火星' }));
    expect((await ask(a, '火星天气')).text).toContain('没找到这个城市');
  });

  it('propose_task from a typed request makes a card; the task exists only after confirm', async () => {
    llm.push(toolCall('propose_task', { ...extraction({ title: '实验报告' }), is_task: undefined }));
    const reply = await ask(a, '明天下午三点前交实验报告');
    expect(reply.proposal).toMatchObject({ status: 'pending', fields: { title: '实验报告' } });
    expect((await req(a, 'GET', '/api/tasks')).json().tasks).toEqual([]);
    await req(a, 'POST', `/api/proposals/${reply.proposal.id}/confirm`, {});
    expect((await req(a, 'GET', '/api/tasks')).json().tasks).toHaveLength(1);
  });

  it('an unknown tool is refused: retried once, then a failure reply, nothing changes', async () => {
    llm.push(toolCall('delete_everything', {}), toolCall('delete_everything', {}));
    const reply = await ask(a, '清空我的任务');
    expect(reply.text).toContain('没能理解');
    expect(llm.calls).toHaveLength(2);
  });

  it('an empty propose_task (no title, no time) is retried, not shown as a blank card', async () => {
    llm.push(
      toolCall('propose_task', { type: 'submit' }),
      toolCall('propose_task', { ...extraction({ title: '小组讨论' }), is_task: undefined }),
    );
    const reply = await ask(a, '后天上午 10 点到 11 点和同学讨论小组作业');
    expect(llm.calls).toHaveLength(2);
    expect(reply.proposal).toMatchObject({ fields: { title: '小组讨论' } });
  });

  it('unwraps arguments that are encoded twice or wrapped in one extra key', () => {
    const inner = { title: '实验报告', due_at: null };
    expect(toolArguments(JSON.stringify(JSON.stringify(inner)))).toEqual(inner);
    expect(toolArguments(JSON.stringify({ arguments: inner }))).toEqual(inner);
    expect(toolArguments(JSON.stringify({ city: '北京' }))).toEqual({ city: '北京' });
    expect(toolArguments('[1,2]')).toBeNull();
  });

  it('a new question sent while a card waits for an answer is answered as chat, not "no task"', async () => {
    llm.push(
      toolCall('propose_task', {
        ...extraction({ due_at: null, confidence: { type: 0.9, title: 0.9, due_at: 0, location: 0 } }),
        is_task: undefined,
      }),
    );
    const card = await ask(a, '高数作业记得交');
    expect(card.proposal).toMatchObject({ needsInfo: true });
    llm.push(
      JSON.stringify(extraction({ is_task: false, answers_previous: false })),
      '我可以把通知变成任务。',
    );
    const reply = await ask(a, '你能做什么');
    expect(reply.text).toBe('我可以把通知变成任务。');
  });
});
