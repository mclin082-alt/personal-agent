import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PushSend } from '../src/modules/push/index.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { fakeLlm, toolCall } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/** Reminders by Web Push (ADR 0035, docs/design/features/notifications.md): RR-05 to RR-18 against PostgreSQL. */
describe('reminders', () => {
  let dbs: TestDatabases;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;
  let clock: Date;
  let pushes: { endpoint: string; payload: { title: string; body: string; url: string } }[];
  let status: (endpoint: string) => number;
  let llm: ReturnType<typeof fakeLlm>;

  const sh = (iso: string) => new Date(`${iso}+08:00`);
  const at = (iso: string) => {
    clock = sh(iso);
  };
  const req = (
    user: TestUser,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    payload?: object,
  ) => app.inject({ method, url, headers: { cookie: user.cookie }, ...(payload ? { payload } : {}) });
  const sub = (tag: string) => ({
    subscription: {
      endpoint: `https://web.push.apple.com/${tag}`,
      keys: { p256dh: `p-${tag}`, auth: `a-${tag}` },
    },
    label: `iPhone ${tag}`,
  });
  const fields = (p: {
    title: string;
    dueAt: string;
    startAt?: string | null;
    location?: string | null;
  }) => ({
    fields: {
      type: p.startAt ? 'attend' : 'submit',
      title: p.title,
      dueAt: sh(p.dueAt).toISOString(),
      startAt: p.startAt ? sh(p.startAt).toISOString() : null,
      location: p.location ?? null,
      requirements: null,
    },
  });
  const create = async (user: TestUser, p: Parameters<typeof fields>[0]) => {
    const res = await req(user, 'POST', '/api/tasks', fields(p));
    expect(res.statusCode).toBe(201);
    return res.json() as { id: string };
  };
  const tick = () => stack.services.reminders.tick();

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    pushes = [];
    status = () => 201;
    const send: PushSend = async (to, payload) => {
      const code = status(to.endpoint);
      if (code >= 300) throw Object.assign(new Error('refused'), { statusCode: code });
      pushes.push({ endpoint: to.endpoint, payload: JSON.parse(payload) });
      return { statusCode: code };
    };
    at('2026-11-13T10:00:00');
    await app?.close();
    llm = fakeLlm();
    stack = await buildTestStack(dbs, {
      llm: llm.client,
      now: () => clock,
      pushSend: send,
      config: { ...testConfig, VAPID_PRIVATE_KEY: Buffer.alloc(32, 7).toString('base64url') },
    });
    app = stack.app;
    a = await registerUser(app, dbs, 'alice');
    b = await registerUser(app, dbs, 'bob');
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('subscribing shows the device and the rule; the switch off removes it (RR-16, RR-20)', async () => {
    const before = (await req(a, 'GET', '/api/reminders')).json();
    expect(before).toMatchObject({
      devices: [],
      rule: '新事项默认提前 10 分钟提醒',
    });
    expect(before.publicKey).toEqual(expect.any(String));
    const on = (await req(a, 'POST', '/api/reminders/subscribe', sub('a1'))).json();
    expect(on.devices).toEqual([expect.objectContaining({ label: 'iPhone a1', lastSentAt: null })]);
    // Bob sees none of Alice's devices.
    expect((await req(b, 'GET', '/api/reminders')).json().devices).toEqual([]);
    const off = (
      await req(a, 'POST', '/api/reminders/unsubscribe', { endpoint: 'https://web.push.apple.com/a1' })
    ).json();
    expect(off.devices).toEqual([]);
  });

  it('RR-14 refuses an endpoint that is not a push service', async () => {
    const bad = sub('x');
    bad.subscription.endpoint = 'https://evil.example.com/x';
    expect((await req(a, 'POST', '/api/reminders/subscribe', bad)).statusCode).toBe(400);
  });

  it('RR-21 shape: an event is reminded 10 min before, once, with the task and the time', async () => {
    await req(a, 'POST', '/api/reminders/subscribe', sub('a1'));
    const t = await create(a, {
      title: '小组会议',
      startAt: '2026-11-13T15:00:00',
      dueAt: '2026-11-13T16:00:00',
      location: '图书馆 A302',
    });
    at('2026-11-13T14:49:00');
    await tick();
    expect(pushes).toEqual([]);
    at('2026-11-13T14:50:00');
    expect(await tick()).toEqual({ sent: 1, failed: 0, noDevice: 0 });
    expect(pushes).toHaveLength(1);
    expect(pushes[0]?.payload).toMatchObject({
      title: '小组会议',
      body: '今天 下午 3:00 开始 · 还有 10 分钟 · 图书馆 A302',
    });
    expect(pushes[0]?.payload.url).toMatch(new RegExp(`^/\\?task=${t.id}&r=[0-9a-f-]+$`));
    // RR-07: the next minutes send nothing more.
    at('2026-11-13T14:51:00');
    await tick();
    await tick();
    expect(pushes).toHaveLength(1);
    const devices = (await req(a, 'GET', '/api/reminders')).json().devices;
    expect(devices[0].lastSentAt).not.toBeNull();
  });

  it('RR-07 two workers ticking at once still send once; a deadline uses the same default', async () => {
    await req(a, 'POST', '/api/reminders/subscribe', sub('a1'));
    await create(a, { title: '交报告', dueAt: '2026-11-13T23:59:00' });
    at('2026-11-13T23:49:00');
    await Promise.all([tick(), tick(), tick()]);
    expect(pushes).toHaveLength(1);
    expect(pushes[0]?.payload.body).toBe('今天 晚上 11:59 截止 · 还有 10 分钟');
  });

  it('RR-05 an edited time is reminded at the new time; RR-06 a done task is not', async () => {
    await req(a, 'POST', '/api/reminders/subscribe', sub('a1'));
    const moved = await create(a, {
      title: '开会',
      startAt: '2026-11-13T15:00:00',
      dueAt: '2026-11-13T16:00:00',
    });
    const done = await create(a, { title: '交表', dueAt: '2026-11-13T23:59:00' });
    at('2026-11-13T12:00:00');
    expect(
      (
        await req(
          a,
          'PATCH',
          `/api/tasks/${moved.id}`,
          fields({ title: '开会', startAt: '2026-11-13T18:00:00', dueAt: '2026-11-13T19:00:00' }),
        )
      ).statusCode,
    ).toBe(200);
    expect((await req(a, 'POST', `/api/tasks/${done.id}/done`)).statusCode).toBe(200);
    at('2026-11-13T14:50:00');
    await tick();
    expect(pushes).toEqual([]);
    at('2026-11-13T17:50:00');
    await tick();
    at('2026-11-13T23:49:00');
    await tick();
    expect(pushes.map((p) => p.payload.title)).toEqual(['开会']);
  });

  it("RR-11 a student's reminder goes only to that student's devices", async () => {
    await req(a, 'POST', '/api/reminders/subscribe', sub('a1'));
    await req(b, 'POST', '/api/reminders/subscribe', sub('b1'));
    await create(a, { title: 'A 的会', startAt: '2026-11-13T15:00:00', dueAt: '2026-11-13T16:00:00' });
    await create(b, { title: 'B 的会', startAt: '2026-11-13T15:00:00', dueAt: '2026-11-13T16:00:00' });
    at('2026-11-13T14:50:00');
    await tick();
    expect(pushes.map((p) => [p.endpoint, p.payload.title]).sort()).toEqual([
      ['https://web.push.apple.com/a1', 'A 的会'],
      ['https://web.push.apple.com/b1', 'B 的会'],
    ]);
  });

  it('RR-10 a gone device (410) is disabled; a student without devices is skipped', async () => {
    await req(a, 'POST', '/api/reminders/subscribe', sub('gone'));
    await req(a, 'POST', '/api/reminders/subscribe', sub('a1'));
    status = (e) => (e.endsWith('/gone') ? 410 : 201);
    await create(a, { title: '会', startAt: '2026-11-13T15:00:00', dueAt: '2026-11-13T16:00:00' });
    at('2026-11-13T14:50:00');
    expect(await tick()).toEqual({ sent: 1, failed: 0, noDevice: 0 });
    expect(
      (await req(a, 'GET', '/api/reminders')).json().devices.map((d: { label: string }) => d.label),
    ).toEqual(['iPhone a1']);
    // Bob has a task but no device: nothing is claimed for him.
    await create(b, { title: 'B 会', startAt: '2026-11-13T16:00:00', dueAt: '2026-11-13T17:00:00' });
    at('2026-11-13T15:50:00');
    expect(await tick()).toEqual({ sent: 0, failed: 0, noDevice: 0 });
  });

  it('RR-28/31 the default is copied into new items only; an item alert is its own value', async () => {
    await req(a, 'POST', '/api/reminders/subscribe', sub('a1'));
    const before = await create(a, {
      title: '早会',
      startAt: '2026-11-13T15:00:00',
      dueAt: '2026-11-13T16:00:00',
    });
    expect((await req(a, 'GET', '/api/tasks')).json().tasks[0]).toMatchObject({ alertMinutes: 10 });
    const s = await req(a, 'PUT', '/api/reminders/settings', { defaultAlertMinutes: 20 });
    expect(s.json().rule).toBe('新事项默认提前 20 分钟提醒');
    const e = await create(a, { title: '会', startAt: '2026-11-13T16:00:00', dueAt: '2026-11-13T17:00:00' });
    const d = await create(a, { title: '考试报名', dueAt: '2026-11-15T12:00:00' });
    const muted = await create(a, {
      title: '静音',
      startAt: '2026-11-13T15:00:00',
      dueAt: '2026-11-13T15:30:00',
    });
    const alert = await req(a, 'PUT', `/api/tasks/${d.id}/alert`, { alertMinutes: 1440 });
    expect(alert.json()).toMatchObject({ alertMinutes: 1440 });
    await req(a, 'PUT', `/api/tasks/${muted.id}/alert`, { alertMinutes: null });
    // Bob cannot touch Alice's task; the range is checked.
    expect((await req(b, 'PUT', `/api/tasks/${e.id}/alert`, { alertMinutes: 5 })).statusCode).toBe(404);
    expect((await req(a, 'PUT', `/api/tasks/${e.id}/alert`, { alertMinutes: 20_000 })).statusCode).toBe(400);
    at('2026-11-13T14:50:00');
    await tick();
    at('2026-11-13T15:40:00');
    await tick();
    at('2026-11-14T12:00:00');
    await tick();
    // The earlier item keeps its 10 min; the new one has 20; the muted one sends nothing.
    expect(pushes.map((p) => p.payload.title)).toEqual(['早会', '会', '考试报名']);
    expect(before.id).toBeTruthy();
  });

  it('RR-18 opening records the tap once; the test notification reaches every device', async () => {
    await req(a, 'POST', '/api/reminders/subscribe', sub('a1'));
    await create(a, { title: '会', startAt: '2026-11-13T15:00:00', dueAt: '2026-11-13T16:00:00' });
    at('2026-11-13T14:50:00');
    await tick();
    const rid = new URL(pushes[0]?.payload.url ?? '', 'https://x.test').searchParams.get('r') as string;
    expect((await req(b, 'POST', `/api/reminders/${rid}/opened`)).statusCode).toBe(204);
    expect((await req(a, 'POST', `/api/reminders/${rid}/opened`)).statusCode).toBe(204);
    const rows = await dbs.owner.db.execute<{ opened_at: Date | null; state: string }>(
      sql`select opened_at, state from reminders where id = ${rid}`,
    );
    expect(rows.rows[0]?.state).toBe('sent');
    expect(rows.rows[0]?.opened_at).not.toBeNull();
    const t = await req(a, 'POST', '/api/reminders/test');
    expect(t.json()).toEqual({ sent: 1, failed: 0 });
    expect((await req(b, 'POST', '/api/reminders/test')).statusCode).toBe(409);
  });

  it('RR-15 deleting the account removes its devices and reminders', async () => {
    await req(a, 'POST', '/api/reminders/subscribe', sub('a1'));
    await create(a, { title: '会', startAt: '2026-11-13T15:00:00', dueAt: '2026-11-13T16:00:00' });
    at('2026-11-13T14:50:00');
    await tick();
    await dbs.owner.db.execute(sql`delete from users where id = ${a.id}`);
    const left = await dbs.owner.db.execute<{ n: number }>(sql`
      select (select count(*) from push_subscriptions)::int + (select count(*) from reminders)::int as n`);
    expect(left.rows[0]?.n).toBe(0);
  });

  it('RR-24 to RR-26: the student changes the timing in chat; the reply says what changed', async () => {
    const ask = async (user: TestUser, text: string) => {
      await req(user, 'POST', '/api/messages', { text });
      await stack.drain();
      return (await req(user, 'GET', '/api/conversation')).json().messages.at(-1).text as string;
    };
    await req(a, 'POST', '/api/reminders/subscribe', sub('a1'));
    const exam = await create(a, {
      title: '高数考试',
      startAt: '2026-11-20T09:00:00',
      dueAt: '2026-11-20T11:00:00',
    });
    await create(b, { title: '高数考试', startAt: '2026-11-20T09:00:00', dueAt: '2026-11-20T11:00:00' });

    llm.push(toolCall('write_items', { items: [], default_alert_minutes: 20 }));
    expect(await ask(a, '以后默认提前 20 分钟提醒我')).toBe(
      '好，以后新事项默认提前 20 分钟提醒。已有的事项不变。',
    );
    expect((await req(a, 'GET', '/api/reminders')).json().settings.defaultAlertMinutes).toBe(20);
    // Bob's settings are untouched.
    expect((await req(b, 'GET', '/api/reminders')).json().settings.defaultAlertMinutes).toBe(10);

    // RR-30: an edit of one item, applied and listed old → new; the state is not touched.
    llm.push(toolCall('write_items', { items: [{ match: '高数考试', alert_minutes: 1440 }] }));
    expect(await ask(a, '考试提前一天提醒我')).toBe('已修改「高数考试」：提醒：提前 10 分钟 → 提前 1 天。');
    const mine = (await req(a, 'GET', '/api/tasks')).json().tasks;
    expect(mine.find((t: { id: string }) => t.id === exam.id)).toMatchObject({
      alertMinutes: 1440,
      state: 'planned',
    });
    const bobs = (await req(b, 'GET', '/api/tasks')).json().tasks;
    expect(bobs[0]).toMatchObject({ alertMinutes: 10 });

    // An edit can move the time too, keeping the length; an unknown item is said plainly.
    llm.push(
      toolCall('write_items', {
        items: [
          { match: '高数考试', start_at: '2026-11-20T10:00:00+08:00' },
          { match: '物理', alert_off: true },
        ],
      }),
    );
    const moved = await ask(a, '高数考试改到十点，物理不用提醒');
    expect(moved).toContain(
      '已修改「高数考试」：开始：11月20日 09:00 → 10:00；结束：11月20日 11:00 → 12:00。',
    );
    expect(moved).toContain('没有找到和「物理」有关的事项。');

    // RR-29: a new item with its own alert is written at once and the reply shows the alert (N17).
    llm.push(
      toolCall('write_items', {
        items: [
          {
            match: null,
            type: 'attend',
            title: '班会',
            start_at: '2026-11-21T15:00:00+08:00',
            due_at: '2026-11-21T16:00:00+08:00',
            alert_minutes: 1440,
            confidence: { type: 0.9, title: 0.9, due_at: 0.9, location: 0.9 },
          },
        ],
      }),
    );
    expect(await ask(a, '明天下午三点班会，提前一天提醒我')).toContain('提醒：提前 1 天');
    expect((await req(a, 'GET', '/api/tasks')).json().tasks).toMatchObject([
      { title: '高数考试' },
      { title: '班会', alertMinutes: 1440 },
    ]);

    // Without a device the reply says how to turn notifications on.
    llm.push(toolCall('write_items', { items: [], default_alert_off: true }));
    expect(await ask(b, '以后都不用提醒')).toContain('这台设备还没开启提醒');
  });

  it("owner's round-2 test, steps 1 to 4 (2026-11-13, simulated clock, scripted model)", async () => {
    const ask = async (text: string) => {
      await req(a, 'POST', '/api/messages', { text });
      await stack.drain();
      return (await req(a, 'GET', '/api/conversation')).json().messages as {
        text: string;
        proposal: { id: string } | null;
      }[];
    };
    await req(a, 'POST', '/api/reminders/subscribe', sub('ipad'));
    const minute = async (iso: string) => {
      at(iso);
      await tick();
    };

    // Step 1: added by hand at 21:00, starts 21:08, alert 5 min → one notification at 21:03.
    at('2026-11-13T21:00:00');
    const manual = await req(a, 'POST', '/api/tasks', {
      fields: {
        ...fields({ title: '手动测试', startAt: '2026-11-13T21:08:00', dueAt: '2026-11-13T21:38:00' }).fields,
        alertMinutes: 5,
      },
    });
    expect(manual.json()).toMatchObject({ alertMinutes: 5 });
    await minute('2026-11-13T21:02:00');
    expect(pushes).toHaveLength(0);
    await minute('2026-11-13T21:03:00');
    expect(pushes.map((p) => [p.payload.title, p.payload.body])).toEqual([
      ['手动测试', '今天 晚上 9:08 开始 · 还有 5 分钟'],
    ]);

    // Step 2: 「15 分钟后开测试会议，开半小时」 at 21:05 → written at once, reply shows 提前 10 分钟.
    at('2026-11-13T21:05:00');
    llm.push(
      toolCall('write_items', {
        items: [
          {
            match: null,
            type: 'attend',
            title: '测试会议',
            start_at: '2026-11-13T21:20:00+08:00',
            due_at: '2026-11-13T21:50:00+08:00',
            confidence: { type: 0.9, title: 0.9, due_at: 0.95, location: 0.9 },
          },
        ],
      }),
    );
    const written = (await ask('15 分钟后开测试会议，开半小时')).at(-1);
    expect(written?.text).toContain('提醒：提前 10 分钟');

    // Step 3: 「测试会议提前 12 分钟提醒我」 → reply old → new; notification at 21:08.
    at('2026-11-13T21:06:00');
    llm.push(toolCall('write_items', { items: [{ match: '测试会议', alert_minutes: 12 }] }));
    expect((await ask('测试会议提前 12 分钟提醒我')).at(-1)?.text).toBe(
      '已修改「测试会议」：提醒：提前 10 分钟 → 提前 12 分钟。',
    );
    await minute('2026-11-13T21:07:00');
    await minute('2026-11-13T21:08:00');
    await minute('2026-11-13T21:10:00');
    expect(pushes.map((p) => [p.payload.title, p.payload.body])).toEqual([
      ['手动测试', '今天 晚上 9:08 开始 · 还有 5 分钟'],
      ['测试会议', '今天 晚上 9:20 开始 · 还有 12 分钟'],
    ]);

    // Step 4: 「以后默认提前 20 分钟提醒我」 → Settings shows 20; set back to 10 in Settings.
    llm.push(toolCall('write_items', { items: [], default_alert_minutes: 20 }));
    expect((await ask('以后默认提前 20 分钟提醒我')).at(-1)?.text).toBe(
      '好，以后新事项默认提前 20 分钟提醒。已有的事项不变。',
    );
    expect((await req(a, 'GET', '/api/reminders')).json().settings).toEqual({ defaultAlertMinutes: 20 });
    expect((await req(a, 'PUT', '/api/reminders/settings', { defaultAlertMinutes: 10 })).json().rule).toBe(
      '新事项默认提前 10 分钟提醒',
    );
  });

  it('N17 owner test: five items from one message ring on time; 「准点」 rings; undo stops the rest', async () => {
    await req(a, 'POST', '/api/reminders/subscribe', sub('ipad'));
    at('2026-11-17T08:00:00');
    const item = (title: string, start: string, alert: number) => ({
      match: null,
      type: 'attend',
      title,
      start_at: `2026-11-17T${start}:00+08:00`,
      alert_minutes: alert,
      confidence: { type: 0.9, title: 0.9, due_at: 0.95, location: 0.9 },
    });
    llm.push(
      toolCall('write_items', {
        items: [
          item('健身', '10:00', 0),
          item('组会', '14:00', 10),
          item('取快递', '15:00', 10),
          item('社团例会', '16:00', 10),
          item('自习', '19:00', 10),
        ],
      }),
    );
    await req(a, 'POST', '/api/messages', {
      text: '今天十点健身准点提醒我，两点组会，三点取快递，四点社团例会，七点自习',
    });
    await stack.drain();
    const messages = (await req(a, 'GET', '/api/conversation')).json().messages;
    const reply = messages.at(-1);
    expect(reply.items.added).toHaveLength(5);
    expect((await req(a, 'GET', '/api/tasks')).json().tasks).toHaveLength(5);

    for (const t of ['2026-11-17T09:59:00', '2026-11-17T10:00:00', '2026-11-17T10:01:00']) {
      at(t);
      await tick();
    }
    expect(pushes.map((p) => [p.payload.title, p.payload.body])).toEqual([
      ['健身', '今天 上午 10:00 开始 · 现在'],
    ]);

    // 「撤销」 at 11:00: the four not yet due are removed (none was edited or ticked) and never ring.
    at('2026-11-17T11:00:00');
    expect((await req(a, 'POST', `/api/messages/${reply.items.messageId}/undo`)).json().removed).toBe(5);
    for (const t of ['2026-11-17T13:50:00', '2026-11-17T14:50:00', '2026-11-17T18:50:00']) {
      at(t);
      await tick();
    }
    expect(pushes).toHaveLength(1);
    expect((await req(a, 'GET', '/api/tasks')).json().tasks).toHaveLength(0);
  });

  it('N17: an all-day event rings at 09:00 of its day; a second alert rings too, each once', async () => {
    await req(a, 'POST', '/api/reminders/subscribe', sub('ipad'));
    at('2026-11-19T20:00:00');
    const allDay = await req(a, 'POST', '/api/tasks', {
      fields: {
        ...fields({ title: '四级报名', startAt: '2026-11-20T00:00:00', dueAt: '2026-11-20T23:59:00' }).fields,
        allDay: true,
        alertMinutes: 30,
      },
    });
    expect(allDay.json()).toMatchObject({ allDay: true, alertMinutes: 30 });
    const twice = await req(a, 'POST', '/api/tasks', {
      fields: {
        ...fields({ title: '交报告', dueAt: '2026-11-20T18:00:00' }).fields,
        alertMinutes: 10,
        alertMinutes2: 600,
      },
    });
    expect(twice.json()).toMatchObject({ alertMinutes: 10, alertMinutes2: 600 });
    for (const t of [
      '2026-11-20T08:00:00',
      '2026-11-20T08:29:00',
      '2026-11-20T08:30:00',
      '2026-11-20T08:31:00',
    ]) {
      at(t);
      await tick();
    }
    at('2026-11-20T17:50:00');
    await tick();
    await tick();
    expect(pushes.map((p) => [p.payload.title, p.payload.body])).toEqual([
      ['交报告', '今天 晚上 6:00 截止 · 还有 10 小时'],
      ['四级报名', '今天 全天'],
      ['交报告', '今天 晚上 6:00 截止 · 还有 10 分钟'],
    ]);
  });
});
