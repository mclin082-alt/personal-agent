import { readFileSync } from 'node:fs';
import {
  WECHAT_DUPLICATE_REPLY,
  WECHAT_IMAGE_FAILED_REPLY,
  WECHAT_UNSUPPORTED_REPLY,
  type WechatStatusResponse,
} from '@pa/domain';
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  startChannelManager,
  type WechatClient,
  type WechatInbound,
  type WechatLoginStatus,
  type WechatUpdates,
} from '../src/modules/channels/index.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { extraction, fakeLlm } from './fake-llm.ts';
import { buildTestStack, registerUser, silentLog, type TestUser } from './isolation/harness.ts';

const PNG = readFileSync(new URL('./fixtures/notice.png', import.meta.url));
const TOKEN = 'bot-token-secret-1';
const WX_USER = 'student-a@im.wechat';

/** S6: WeChat as an input channel (PRD F03, F10; ADR 0031), against a scripted WeChat. */
describe('wechat channel', () => {
  let dbs: TestDatabases;
  let llm: ReturnType<typeof fakeLlm>;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;
  let logins: WechatLoginStatus[];
  let updates: WechatUpdates[];
  let sent: { token: string; to: string; context: string; text: string }[];
  let qrCount: number;
  let pollArgs: { baseUrl?: string | undefined; verifyCode?: string | undefined }[];
  let cursors: string[];
  let imageFails: boolean;

  const client: WechatClient = {
    async startLogin() {
      qrCount += 1;
      return { qrcode: `qr-${qrCount}`, qrContent: `https://wx.example/qr-${qrCount}` };
    },
    async pollLogin(_qrcode, o) {
      pollArgs.push({ baseUrl: o.baseUrl, verifyCode: o.verifyCode });
      return logins.shift() ?? { kind: 'waiting' };
    },
    async getUpdates(cred, cursor) {
      expect(cred.botToken).toBe(TOKEN);
      cursors.push(cursor);
      return updates.shift() ?? { kind: 'ok', messages: [], cursor };
    },
    async sendText(cred, to, context, text) {
      sent.push({ token: cred.botToken, to, context, text });
    },
    async downloadImage() {
      if (imageFails) throw new Error('cdn down');
      return PNG;
    },
  };

  const req = (user: TestUser, method: 'GET' | 'POST', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie: user.cookie }, ...(payload ? { payload } : {}) });
  const status = async (user: TestUser) =>
    (await req(user, 'GET', '/api/channels/wechat')).json() as WechatStatusResponse;
  const poll = async (user: TestUser, payload?: object) =>
    (await req(user, 'POST', '/api/channels/wechat/connect/poll', payload)).json() as { step: string };
  const confirmed = (userId = WX_USER): WechatLoginStatus => ({
    kind: 'confirmed',
    login: { botToken: TOKEN, baseUrl: 'https://ilinkai.weixin.qq.com', botId: 'bot-1', userId },
  });
  async function connect(user: TestUser, wxUser = WX_USER) {
    await req(user, 'POST', '/api/channels/wechat/connect');
    logins.push(confirmed(wxUser));
    expect((await poll(user)).step).toBe('connected');
  }
  const inbound = (messageId: string, over: Partial<WechatInbound> = {}): WechatInbound => ({
    messageId,
    fromUserId: WX_USER,
    contextToken: `ctx-${messageId}`,
    fromUser: true,
    items: [{ kind: 'text', text: '周五前交高数作业第三章' }],
    ...over,
  });
  const batch = (cursor: string, ...messages: WechatInbound[]): WechatUpdates => ({
    kind: 'ok',
    messages,
    cursor,
  });
  async function receive(user: TestUser) {
    const [conn] = (await stack.services.channelsSystemRepo.liveConnections()).filter(
      (c) => c.userId === user.id,
    );
    if (!conn) throw new Error('no live connection');
    return stack.services.channels.receiveOnce(conn);
  }
  const rows = (user: TestUser) =>
    dbs.owner.db.execute<{
      status: string;
      credential_ciphertext: string | null;
      reply_context_ciphertext: string | null;
      sync_cursor: string | null;
    }>(sql`select status, credential_ciphertext, reply_context_ciphertext, sync_cursor
           from channel_connections where user_id = ${user.id} order by connected_at`);
  const conversation = async (user: TestUser) =>
    (
      (await req(user, 'GET', '/api/conversation')).json() as {
        messages: { direction: string; text: string; attachments: unknown[]; proposal: unknown }[];
      }
    ).messages;

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  afterAll(async () => {
    await dbs.close();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    llm = fakeLlm();
    logins = [];
    updates = [];
    sent = [];
    pollArgs = [];
    cursors = [];
    qrCount = 0;
    imageFails = false;
    stack = await buildTestStack(dbs, { llm: llm.client, wechatClient: client });
    app = stack.app;
    a = await registerUser(app, dbs, 'a');
    b = await registerUser(app, dbs, 'b');
  });

  it('connects by QR code and stores the login sealed', async () => {
    expect(await status(a)).toEqual({ state: 'none', connectedAt: null, lastInboundAt: null });
    expect(await poll(a)).toEqual({ step: 'none' });

    const start = await req(a, 'POST', '/api/channels/wechat/connect');
    expect(start.json()).toMatchObject({ qrContent: 'https://wx.example/qr-1' });
    // Asking again while the code is still good returns the same one.
    expect((await req(a, 'POST', '/api/channels/wechat/connect')).json().qrContent).toBe(
      'https://wx.example/qr-1',
    );
    expect(qrCount).toBe(1);

    logins.push(
      { kind: 'waiting' },
      { kind: 'redirect', baseUrl: 'https://sh.ilinkai.weixin.qq.com' },
      { kind: 'need_code' },
      confirmed(),
    );
    expect((await poll(a)).step).toBe('waiting');
    expect((await poll(a)).step).toBe('scanned');
    expect((await poll(a)).step).toBe('need_code');
    expect((await poll(a, { verifyCode: '42' })).step).toBe('connected');
    expect(pollArgs.at(-1)).toEqual({ baseUrl: 'https://sh.ilinkai.weixin.qq.com', verifyCode: '42' });
    expect(
      (await req(a, 'POST', '/api/channels/wechat/connect/poll', { verifyCode: 'abc' })).statusCode,
    ).toBe(400);

    expect((await status(a)).state).toBe('active');
    expect((await status(b)).state).toBe('none');
    const [row] = (await rows(a)).rows;
    expect(row?.status).toBe('active');
    expect(row?.credential_ciphertext).toBeTruthy();
    expect(row?.credential_ciphertext).not.toContain(TOKEN);
  });

  it('an expired code ends the attempt', async () => {
    await req(a, 'POST', '/api/channels/wechat/connect');
    logins.push({ kind: 'expired' });
    expect((await poll(a)).step).toBe('expired');
    expect((await poll(a)).step).toBe('none');
    expect((await status(a)).state).toBe('none');
  });

  it('a WeChat text becomes an item in the same conversation, and the reply goes back to WeChat', async () => {
    await connect(a);
    updates.push(batch('cur-1', inbound('m1')));
    // Real clock here: a deadline far ahead, so the item is written (a past one is asked again).
    llm.push(extraction({ due_at: '2099-11-06T23:59:00+08:00' }));
    expect(await receive(a)).toBe('continue');
    await stack.drain();

    const messages = await conversation(a);
    expect(messages.map((m) => m.direction)).toEqual(['in', 'out']);
    expect(messages[0]?.text).toBe('周五前交高数作业第三章');
    expect(messages[1]?.text).toContain('已添加 1 项');
    expect(await conversation(b)).toEqual([]);

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ token: TOKEN, to: WX_USER, context: 'ctx-m1' });
    expect(sent[0]?.text).toContain('高数作业第三章');
    // Written at once (ADR 0039); the reply lists it, and the App link is where to change it.
    expect(sent[0]?.text).toContain('https://app.example.test');
    const tasks = (await req(a, 'GET', '/api/tasks')).json() as { tasks: unknown[] };
    expect(tasks.tasks).toHaveLength(1);

    const [row] = (await rows(a)).rows;
    expect(row?.sync_cursor).toBe('cur-1');
    expect(row?.reply_context_ciphertext).not.toContain('ctx-m1');
    expect((await status(a)).lastInboundAt).toBeTruthy();
    // The next poll continues from the stored cursor.
    await receive(a);
    expect(cursors).toEqual(['', 'cur-1']);
  });

  it('a later message typed in the App is answered in the App only', async () => {
    await connect(a);
    updates.push(batch('cur-1', inbound('m1')));
    llm.push(extraction(), '好的');
    await receive(a);
    await stack.drain();
    expect(sent).toHaveLength(1);
    await req(a, 'POST', '/api/messages', { text: '谢谢' });
    await stack.drain();
    expect(sent).toHaveLength(1);
  });

  it('accepts only the person who scanned; ignores the bot, groups and strangers', async () => {
    await connect(a);
    updates.push(
      batch(
        'cur-1',
        inbound('m1', { fromUserId: 'someone-else@im.wechat' }),
        inbound('m2', { fromUser: false }),
      ),
    );
    await receive(a);
    await stack.drain();
    expect(await conversation(a)).toEqual([]);
    expect(sent).toEqual([]);
    expect(llm.calls).toEqual([]);
  });

  it('stores a redelivered message once; the same text sent again gets a note', async () => {
    await connect(a);
    llm.push(extraction());
    updates.push(batch('cur-1', inbound('m1')), batch('cur-2', inbound('m1')), batch('cur-3', inbound('m2')));
    await receive(a);
    await stack.drain();
    await receive(a);
    await stack.drain();
    expect((await conversation(a)).filter((m) => m.direction === 'in')).toHaveLength(1);
    expect(sent).toHaveLength(1);
    await receive(a);
    await stack.drain();
    expect((await conversation(a)).filter((m) => m.direction === 'in')).toHaveLength(1);
    expect(sent.at(-1)).toMatchObject({ context: 'ctx-m2', text: WECHAT_DUPLICATE_REPLY });
    expect(llm.calls).toHaveLength(1);
  });

  it('takes an image through the same checks as an upload', async () => {
    await connect(a);
    llm.push(extraction());
    const ref = { url: 'https://novac2c.cdn.weixin.qq.com/c2c/download?x=1', aesKey: null };
    updates.push(batch('cur-1', inbound('m1', { items: [{ kind: 'image', ref }] })));
    await receive(a);
    await stack.drain();
    const messages = await conversation(a);
    expect(messages[0]?.attachments).toHaveLength(1);
    expect(llm.calls[0]?.images).toHaveLength(1);
    expect(sent).toHaveLength(1);
  });

  it('says so when an image cannot be fetched or the content is not text or image', async () => {
    await connect(a);
    imageFails = true;
    const ref = { url: 'https://novac2c.cdn.weixin.qq.com/c2c/download?x=1', aesKey: null };
    updates.push(
      batch(
        'cur-1',
        inbound('m1', { items: [{ kind: 'image', ref }] }),
        inbound('m2', { items: [{ kind: 'image', ref: null }] }),
        inbound('m3', { items: [{ kind: 'unsupported' }] }),
      ),
    );
    await receive(a);
    await stack.drain();
    expect(sent.map((s) => s.text)).toEqual([
      WECHAT_IMAGE_FAILED_REPLY,
      WECHAT_IMAGE_FAILED_REPLY,
      WECHAT_UNSUPPORTED_REPLY,
    ]);
    expect(await conversation(a)).toEqual([]);
  });

  it('marks the connection expired when WeChat ends it, and removes the login', async () => {
    await connect(a);
    updates.push({ kind: 'expired' });
    expect(await receive(a)).toBe('stop');
    expect((await status(a)).state).toBe('expired');
    const [row] = (await rows(a)).rows;
    expect(row).toMatchObject({
      status: 'expired',
      credential_ciphertext: null,
      reply_context_ciphertext: null,
    });
    expect(await stack.services.channelsSystemRepo.liveConnections()).toEqual([]);
  });

  it('a network error keeps the connection', async () => {
    await connect(a);
    updates.push({ kind: 'error' });
    expect(await receive(a)).toBe('error');
    expect((await status(a)).state).toBe('active');
  });

  it('disconnect removes the login and stops replies; only the owner can do it', async () => {
    await connect(a);
    updates.push(batch('cur-1', inbound('m1')));
    llm.push(extraction());
    await receive(a);

    await req(b, 'POST', '/api/channels/wechat/disconnect');
    expect((await status(a)).state).toBe('active');

    expect((await req(a, 'POST', '/api/channels/wechat/disconnect')).statusCode).toBe(200);
    expect((await status(a)).state).toBe('none');
    const [row] = (await rows(a)).rows;
    expect(row).toMatchObject({ status: 'disconnected', credential_ciphertext: null, sync_cursor: null });
    // The reply to the message received before the disconnect stays in the App only.
    await stack.drain();
    expect(sent).toEqual([]);
    expect((await conversation(a)).map((m) => m.direction)).toEqual(['in', 'out']);
  });

  it('a new scan replaces the old connection', async () => {
    await connect(a);
    await connect(a, 'student-a-new@im.wechat');
    expect((await rows(a)).rows.map((r) => r.status)).toEqual(['disconnected', 'active']);
    expect(await stack.services.channelsSystemRepo.liveConnections()).toHaveLength(1);
  });

  it('is off without the channel key', async () => {
    const { CHANNEL_CREDENTIAL_KEY: _k, ...config } = testConfig;
    const off = await buildTestStack(dbs, { config, wechatClient: client });
    const c = await registerUser(off.app, dbs, 'c');
    const get = await off.app.inject({
      method: 'GET',
      url: '/api/channels/wechat',
      headers: { cookie: c.cookie },
    });
    expect(get.json().state).toBe('off');
    const start = await off.app.inject({
      method: 'POST',
      url: '/api/channels/wechat/connect',
      headers: { cookie: c.cookie },
    });
    expect(start.statusCode).toBe(503);
    expect(qrCount).toBe(0);
  });

  it('only students on WECHAT_USER_IDS see it; one taken off the list loses the connection', async () => {
    await connect(a);
    const listed = await buildTestStack(dbs, {
      config: { ...testConfig, WECHAT_USER_IDS: [b.id] },
      llm: llm.client,
      wechatClient: client,
    });
    const as = (user: TestUser, method: 'GET' | 'POST', url: string) =>
      listed.app.inject({ method, url, headers: { cookie: user.cookie } });
    expect((await as(b, 'GET', '/api/channels/wechat')).json().state).toBe('none');
    expect((await as(a, 'GET', '/api/channels/wechat')).json().state).toBe('off');
    expect((await as(a, 'POST', '/api/channels/wechat/connect')).statusCode).toBe(503);
    expect(qrCount).toBe(1); // only the connect before the list existed

    // a was connected before being left off the list: the loop ends the connection, no poll.
    const [conn] = await listed.services.channelsSystemRepo.liveConnections();
    if (!conn) throw new Error('no live connection');
    expect(await listed.services.channels.receiveOnce(conn)).toBe('stop');
    expect(cursors).toHaveLength(0);
    expect((await rows(a)).rows.map((r) => [r.status, r.credential_ciphertext])).toEqual([
      ['disconnected', null],
    ]);
  });

  it('nobody may use it when WECHAT_USER_IDS is empty, even with the key', async () => {
    const { WECHAT_USER_IDS: _ids, ...config } = testConfig;
    const off = await buildTestStack(dbs, { config, wechatClient: client });
    const get = await off.app.inject({
      method: 'GET',
      url: '/api/channels/wechat',
      headers: { cookie: a.cookie },
    });
    expect(get.json().state).toBe('off');
  });

  it('the manager keeps a loop per live connection and stops it after a disconnect', async () => {
    await connect(a);
    llm.push(extraction());
    updates.push(batch('cur-1', inbound('m1')));
    const manager = startChannelManager({
      channels: stack.services.channels,
      systemRepo: stack.services.channelsSystemRepo,
      log: silentLog,
      refreshMs: 20,
      retryMs: 5,
      minIntervalMs: 10,
    });
    await expect.poll(async () => (await conversation(a)).length, { timeout: 3000 }).toBe(1);
    await req(a, 'POST', '/api/channels/wechat/disconnect');
    const before = cursors.length;
    await new Promise((r) => setTimeout(r, 100));
    const settled = cursors.length;
    await new Promise((r) => setTimeout(r, 100));
    expect(cursors.length).toBe(settled);
    expect(settled - before).toBeLessThan(5);
    await manager.stop();
  });
});
