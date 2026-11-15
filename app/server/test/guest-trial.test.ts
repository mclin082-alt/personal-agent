import { DATA_NOTICE_VERSION } from '@pa/domain';
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { WebSearch } from '../src/modules/websearch/index.ts';
import { openTestDatabases, resetUserData, type TestConfig, type TestDatabases, testConfig } from './db.ts';
import { extraction, fakeLlm } from './fake-llm.ts';
import { buildTestStack, registerUser, sessionCookie } from './isolation/harness.ts';

/** Guest trial (ADR 0038): try a few messages without an account, then sign up and keep them. */
const OPEN: TestConfig = {
  ...testConfig,
  REGISTRATION_MODE: 'open',
  GUEST_MESSAGE_LIMIT: 3,
  GUEST_PER_IP_DAILY: 5,
  GUEST_DAILY_CAP: 300,
  GUEST_TTL_DAYS: 7,
  SIGNUP_CAP: 200,
};

describe('guest trial', () => {
  let dbs: TestDatabases;
  let clock: Date;
  let llm: ReturnType<typeof fakeLlm>;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;

  const webSearch: WebSearch = {
    provider: 'test-search',
    async search() {
      return { ok: true, results: [] };
    },
  };

  async function rebuild(config: TestConfig = OPEN) {
    await app?.close();
    stack = await buildTestStack(dbs, { llm: llm.client, now: () => clock, config, webSearch });
    app = stack.app;
  }

  const startGuest = (ip = '10.0.0.1', cookie?: string) =>
    app.inject({
      method: 'POST',
      url: '/api/auth/guest',
      remoteAddress: ip,
      payload: { dataNoticeVersion: DATA_NOTICE_VERSION },
      ...(cookie ? { headers: { cookie } } : {}),
    });
  const guestCookie = async (ip?: string) => {
    const res = await startGuest(ip);
    expect(res.statusCode).toBe(201);
    return sessionCookie(res.headers['set-cookie']);
  };
  const me = async (cookie: string) => app.inject({ method: 'GET', url: '/api/me', headers: { cookie } });
  const send = (cookie: string, text: string) =>
    app.inject({ method: 'POST', url: '/api/messages', headers: { cookie }, payload: { text } });
  const signUp = (cookie: string | null, login: string) =>
    app.inject({
      method: 'POST',
      url: '/api/auth/register',
      ...(cookie ? { headers: { cookie } } : {}),
      payload: {
        loginIdentifier: login,
        password: 'a-long-password',
        dataNoticeVersion: DATA_NOTICE_VERSION,
      },
    });

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    clock = new Date('2026-11-16T02:00:00Z'); // Mon 10:00 Shanghai
    llm = fakeLlm();
    await rebuild();
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('is offered only with open registration', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/site' })).json()).toMatchObject({
      guestMessageLimit: 3,
      signupCodeRequired: false,
    });
    await rebuild(testConfig); // invite mode
    expect((await app.inject({ method: 'GET', url: '/api/site' })).json()).toMatchObject({
      guestMessageLimit: null,
      signupCodeRequired: true,
    });
    const res = await startGuest();
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: 'guest_off' });
  });

  it('a guest sends 3 messages, the 4th is refused, sign-up keeps everything', async () => {
    const guest = await guestCookie();
    const before = (await me(guest)).json();
    expect(before).toMatchObject({ guest: true, guestMessagesLeft: 3, loginIdentifier: null });

    for (const n of [1, 2, 3]) {
      llm.push(extraction({ title: `作业 ${n}` }));
      expect((await send(guest, `第 ${n} 条通知：周五交作业 ${n}`)).statusCode).toBe(202);
      await stack.drain();
    }
    expect((await me(guest)).json().guestMessagesLeft).toBe(0);
    const fourth = await send(guest, '第 4 条');
    expect(fourth.statusCode).toBe(403);
    expect(fourth.json()).toEqual({ error: 'guest_limit' });

    const reg = await signUp(guest, 'guest.one@example.edu.cn');
    expect(reg.statusCode).toBe(201);
    const account = sessionCookie(reg.headers['set-cookie']);
    const after = (await me(account)).json();
    expect(after).toMatchObject({
      id: before.id,
      guest: false,
      guestMessagesLeft: null,
      loginIdentifier: 'guest.one@example.edu.cn',
    });
    // The guest's session ended with sign-up; the new cookie sees the same conversation.
    expect((await me(guest)).statusCode).toBe(401);
    const msgs = (
      await app.inject({ method: 'GET', url: '/api/conversation', headers: { cookie: account } })
    ).json().messages;
    expect(msgs.filter((m: { direction: string }) => m.direction === 'in')).toHaveLength(3);
    llm.push(extraction());
    expect((await send(account, '第 4 条，现在可以了')).statusCode).toBe(202);
    // The login works afterwards like any account.
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { loginIdentifier: 'guest.one@example.edu.cn', password: 'a-long-password' },
    });
    expect(login.statusCode).toBe(200);
  });

  it('notifications and WeChat need an account', async () => {
    const guest = await guestCookie();
    const sub = await app.inject({
      method: 'POST',
      url: '/api/reminders/subscribe',
      headers: { cookie: guest },
      payload: { subscription: { endpoint: 'https://push.example/x', keys: { p256dh: 'a', auth: 'b' } } },
    });
    expect(sub.statusCode).toBe(403);
    expect(sub.json()).toEqual({ error: 'account_required' });
    const wx = await app.inject({
      method: 'POST',
      url: '/api/channels/wechat/connect',
      headers: { cookie: guest },
    });
    expect(wx.json()).toEqual({ error: 'account_required' });
  });

  it('a guest is not offered web search; an account is', async () => {
    const guest = await guestCookie();
    llm.push('你好！');
    await send(guest, '今年六级是哪天');
    await stack.drain();
    expect(llm.calls[0]?.tools?.map((t) => t.name)).not.toContain('web_search');

    const reg = await signUp(guest, 'guest.two@example.edu.cn');
    const account = sessionCookie(reg.headers['set-cookie']);
    llm.push('你好！');
    await send(account, '今年四级是哪天');
    await stack.drain();
    expect(llm.calls[1]?.tools?.map((t) => t.name)).toContain('web_search');
  });

  it('starting a trial while logged in creates nothing', async () => {
    const user = await registerUser(app, dbs, 'alice');
    const res = await startGuest('10.0.0.1', user.cookie);
    expect(res.statusCode).toBe(200);
    expect(res.headers['set-cookie']).toBeUndefined();
    const n = await dbs.owner.db.execute<{ n: number }>(sql`select count(*)::int as n from users`);
    expect(n.rows[0]?.n).toBe(1);
  });

  it('caps: guests per IP per day, users per day, accounts in total', async () => {
    await rebuild({ ...OPEN, GUEST_PER_IP_DAILY: 2, GUEST_DAILY_CAP: 3, SIGNUP_CAP: 1 });
    await guestCookie('10.0.0.9');
    await guestCookie('10.0.0.9');
    expect((await startGuest('10.0.0.9')).json()).toEqual({ error: 'rate_limited' });
    await guestCookie('10.0.0.10');
    expect((await startGuest('10.0.0.11')).json()).toEqual({ error: 'guest_off' }); // 3 today already

    expect((await signUp(null, 'first@example.edu.cn')).statusCode).toBe(201);
    const second = await signUp(null, 'second@example.edu.cn');
    expect(second.statusCode).toBe(403);
    expect(second.json()).toEqual({ error: 'invite_full' });
  });

  it('guests who never sign up are deleted after 7 days, with their messages', async () => {
    const oldGuest = await guestCookie('10.0.0.1');
    llm.push(extraction());
    await send(oldGuest, '周五交作业');
    await stack.drain();
    const converted = await guestCookie('10.0.0.2');
    await signUp(converted, 'kept@example.edu.cn');

    clock = new Date('2026-11-23T03:00:00Z'); // 7 days and 1 hour later
    await rebuild();
    const recent = await guestCookie('10.0.0.3');
    expect(await stack.services.purgeGuests()).toBe(1);

    expect((await me(oldGuest)).statusCode).toBe(401);
    expect((await me(recent)).statusCode).toBe(200);
    const rows = await dbs.owner.db.execute<{ users: number; msgs: number }>(
      sql`select (select count(*) from users)::int as users, (select count(*) from messages)::int as msgs`,
    );
    expect(rows.rows[0]).toEqual({ users: 2, msgs: 0 });
  });
});
