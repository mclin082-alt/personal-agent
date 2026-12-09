import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { toolArgumentShape, toolArguments } from '../src/modules/understanding/tools.ts';
import type { Weather, WeatherOutcome } from '../src/modules/weather/index.ts';
import { openTestDatabases, resetUserData, type TestDatabases } from './db.ts';
import { extraction, fakeLlm, newItem, rawToolCall, toolCall } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/** Typed messages: the model picks a tool; items with their time are written at once (ADR 0039). */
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
      'write_items',
      'propose_goal',
      'find_my_tasks',
      'get_weather',
      'write_document',
      'remember',
      'search_memory',
      'memory_explain',
      'memory_get',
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

  it('write_items from a typed request writes the item at once; no card', async () => {
    llm.push(toolCall('write_items', newItem({ ...extraction({ title: '实验报告' }), is_task: undefined })));
    const reply = await ask(a, '明天下午三点前交实验报告');
    expect(reply.proposal).toBeNull();
    expect(reply.items.added).toMatchObject([{ snap: { title: '实验报告' } }]);
    expect((await req(a, 'GET', '/api/tasks')).json().tasks).toMatchObject([{ title: '实验报告' }]);
  });

  it('an unknown tool is refused: retried once, then a failure reply, nothing changes', async () => {
    llm.push(toolCall('delete_everything', {}), toolCall('delete_everything', {}));
    const reply = await ask(a, '清空我的任务');
    expect(reply.text).toContain('没能理解');
    expect(llm.calls).toHaveLength(2);
  });

  it('an empty new item (no title, no time) is extracted again in JSON mode, not shown as a blank card', async () => {
    llm.push(toolCall('write_items', newItem({ type: 'submit' })), extraction({ title: '小组讨论' }));
    const reply = await ask(a, '后天上午 10 点到 11 点和同学讨论小组作业');
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls[1]?.tools).toBeUndefined();
    expect(reply.items.added).toMatchObject([{ snap: { title: '小组讨论' } }]);
  });

  it('unwraps arguments that are encoded twice or wrapped in one extra key', () => {
    const inner = { title: '实验报告', due_at: null };
    expect(toolArguments(JSON.stringify(JSON.stringify(inner)))).toEqual(inner);
    expect(toolArguments(JSON.stringify({ arguments: inner }))).toEqual(inner);
    expect(toolArguments(JSON.stringify({ city: '北京' }))).toEqual({ city: '北京' });
    expect(toolArguments('[1,2]')).toBeNull();
  });

  it('repairs common slips in tool arguments (B17)', () => {
    const want = { title: '开题报告', due_at: null };
    expect(toolArguments(`{'title': '开题报告', 'due_at': None}`)).toEqual(want);
    expect(toolArguments('{"title": "开题报告", "due_at": null,}')).toEqual(want);
    expect(toolArguments('{"title": "开题报告", // 标题\n "due_at": null}')).toEqual(want);
    expect(toolArguments('{"title": "开题报告", "due_at": null')).toEqual(want);
    expect(toolArguments('{}{"title": "开题报告", "due_at": null}')).toEqual(want);
    expect(toolArguments('完全不是 JSON')).toBeNull();
  });

  it('logs where broken arguments break, never their text (B17)', () => {
    const shape = toolArgumentShape(`{'title': '开题报告'}`);
    expect(shape).toMatchObject({ breaksAt: 1, charThere: "'", first: '{', last: '}', repaired: true });
    expect(JSON.stringify(shape)).not.toContain('开题');
    expect(toolArgumentShape('{"a":1}')).toBeUndefined();
  });

  it('broken write_items arguments fall back to JSON-mode extraction, not an identical retry (B17)', async () => {
    llm.push(
      rawToolCall('write_items', 'type=attend title=开题报告'),
      extraction({
        type: 'attend',
        title: '开题报告',
        start_at: '2026-11-05T14:00:00+08:00',
        due_at: '2026-11-05T15:00:00+08:00',
      }),
    );
    const reply = await ask(a, '明天下午2:00到3:00做开题报告');
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls[1]?.tools).toBeUndefined();
    expect(llm.calls[1]?.system).toContain('start_at');
    expect(llm.calls[1]?.user).toContain('明天下午2:00到3:00做开题报告');
    expect(reply.items.added).toMatchObject([
      { snap: { title: '开题报告', startAt: '2026-11-05T06:00:00.000Z' } },
    ]);
  });

  it('broken arguments that can be repaired are used in one call (B17); a missing deadline is asked', async () => {
    llm.push(rawToolCall('write_items', `{'type': 'submit', 'title': '奖学金申请表', 'due_at': None,}`));
    const reply = await ask(a, '【学院通知】请于本周五 17:00 前把奖学金申请表交到学院 302 办公室');
    expect(llm.calls).toHaveLength(1);
    expect(reply.text).toBe('「奖学金申请表」截止时间是什么时候？');
    expect((await req(a, 'GET', '/api/tasks')).json().tasks).toEqual([]);
  });

  it('a new question sent while a time question is open is answered as chat, not "no task"', async () => {
    llm.push(
      toolCall(
        'write_items',
        newItem({
          ...extraction({ due_at: null, confidence: { type: 0.9, title: 0.9, due_at: 0, location: 0 } }),
          is_task: undefined,
        }),
      ),
    );
    const asked = await ask(a, '高数作业记得交');
    expect(asked.text).toBe('「高数作业第三章」截止时间是什么时候？');
    llm.push('我可以把通知变成任务。');
    const reply = await ask(a, '你能做什么');
    expect(reply.text).toBe('我可以把通知变成任务。');
    // One model call, which saw the question in the conversation; nothing was saved.
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls[1]?.user).toContain('截止时间是什么时候？');
    expect((await req(a, 'GET', '/api/tasks')).json().tasks).toEqual([]);
  });

  it('N17: the model sees the items it saved, numbered, and edits one by its number', async () => {
    llm.push(
      toolCall('write_items', {
        items: [
          { title: '健身', kind: 'event', start_at: '2026-11-05T10:00:00+08:00' },
          { title: '开组会', kind: 'event', start_at: '2026-11-06T14:00:00+08:00' },
        ],
      }),
      toolCall('write_items', { items: [{ item: 2, start_at: '2026-11-06T15:00:00+08:00' }] }),
    );
    await ask(a, '明早十点健身，周五两点开组会');
    const reply = await ask(a, '组会改到三点');
    expect(llm.calls[1]?.user).toContain('<items_in_conversation>\n[1] event | title 健身');
    expect(llm.calls[1]?.user).toContain('[2] event | title 开组会 | start 2026-11-06T14:00:00+08:00');
    expect(reply.text).toBe('已修改「开组会」：开始：11月6日 14:00 → 15:00。');
    expect(reply.items.changed).toHaveLength(1);
    const first = (await req(a, 'GET', '/api/conversation')).json().messages[1];
    expect(first.items.changedLater).toEqual([reply.items.changed[0].id]);
    // Edited since: 撤销 under the first reply leaves it.
    expect(first.items.undoable).toHaveLength(1);
  });

  it('N17: a repeat needs an end date; with one, each occurrence is its own item', async () => {
    llm.push(
      toolCall('write_items', {
        items: [
          { title: '晨跑', kind: 'event', start_at: '2026-11-05T07:00:00+08:00', repeat: { freq: 'daily' } },
        ],
      }),
    );
    expect((await ask(a, '每天早上七点晨跑')).text).toBe('「晨跑」要重复到哪天为止？');
    expect((await req(a, 'GET', '/api/tasks')).json().tasks).toEqual([]);
    // The form: from Monday 11-09, weekly on Monday and Wednesday up to 11-18: four items.
    const r = await req(a, 'POST', '/api/tasks', {
      fields: {
        type: 'attend',
        title: '组会',
        startAt: '2026-11-09T14:00:00+08:00',
        dueAt: '2026-11-09T15:00:00+08:00',
        location: null,
        requirements: null,
      },
      repeat: { freq: 'weekly', weekdays: [1, 3], until: '2026-11-18' },
    });
    expect(r.statusCode).toBe(201);
    expect(r.json().tasks.map((t: { startAt: string }) => t.startAt)).toEqual([
      '2026-11-09T06:00:00.000Z',
      '2026-11-11T06:00:00.000Z',
      '2026-11-16T06:00:00.000Z',
      '2026-11-18T06:00:00.000Z',
    ]);
    expect(r.json().repeatRule).toEqual({ freq: 'weekly', weekdays: [1, 3], until: '2026-11-18' });
  });
});
