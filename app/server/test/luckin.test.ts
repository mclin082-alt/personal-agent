import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createLuckinClient,
  type LuckinClient,
  type LuckinOrderRequest,
  LuckinRejected,
  LuckinUnavailable,
} from '../src/modules/luckin/index.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { fakeLlm, toolCall } from './fake-llm.ts';
import { buildTestStack, registerUser, type TestUser } from './isolation/harness.ts';

/** LK01: Luckin order through a preview card and one confirm (docs/experiments/LK01-luckin-mcp-order.md). */
describe('luckin ordering', () => {
  let dbs: TestDatabases;
  let llm: ReturnType<typeof fakeLlm>;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;
  let creates: LuckinOrderRequest[];
  let createResult: () => Promise<Awaited<ReturnType<LuckinClient['createOrder']>>>;
  let clock: Date;

  const client: LuckinClient = {
    async shops() {
      return [
        { deptId: 1, deptName: '已打烊店', address: 'x', open: false },
        { deptId: 2, deptName: '校园店', address: '图书馆一层', open: true },
      ];
    },
    async searchProducts(deptId, query) {
      return query.includes('不存在')
        ? []
        : [{ productId: 2500, skuCode: `SKU-${deptId}`, name: '标准美式' }];
    },
    async preview(deptId, products) {
      return {
        aboutTime: Date.UTC(2026, 10, 9, 10, 30),
        discountPrice: 10.79,
        totalInitialPrice: 13,
        shopInfo: { deptName: deptId === 2 ? '校园店' : '?', address: '图书馆一层' },
        productInfoList: products.map((p) => ({
          productId: p.productId,
          skuCode: p.skuCode,
          name: '标准美式',
          amount: p.amount,
          additionDesc: '大杯/冰',
          initPrice: 13,
        })),
        couponCodeList: ['COUPON-1'],
      };
    },
    async createOrder(req) {
      creates.push(req);
      return createResult();
    },
    async orderDetail() {
      return { orderStatus: 30, orderStatusName: '制作中', takeMealCodeInfo: { code: 'A123' } };
    },
  };

  const req = (user: TestUser, method: 'GET' | 'POST', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie: user.cookie }, ...(payload ? { payload } : {}) });
  async function ask(user: TestUser, text: string, args: object) {
    llm.push(toolCall('order_luckin', args));
    await req(user, 'POST', '/api/messages', { text });
    await stack.drain();
    return (await req(user, 'GET', '/api/conversation')).json().messages.at(-1);
  }
  const orders = async (user: TestUser) => (await req(user, 'GET', '/api/luckin/orders')).json().orders;

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    creates = [];
    clock = new Date('2026-11-09T10:00:00Z');
    createResult = async () => ({
      orderIdStr: '9001',
      payOrderUrl: 'https://pay.example/1',
      payOrderQrCodeUrl: 'https://pay.example/qr/1',
      discountPrice: 10.79,
      needPay: true,
    });
    await app?.close();
    // Register first, then build the stack that enables Luckin for alice only.
    const first = await buildTestStack(dbs);
    a = await registerUser(first.app, dbs, 'alice');
    b = await registerUser(first.app, dbs, 'bob');
    await first.app.close();
    llm = fakeLlm();
    stack = await buildTestStack(dbs, {
      llm: llm.client,
      now: () => clock,
      luckinClient: client,
      config: {
        ...testConfig,
        LUCKIN_USER_IDS: [a.id],
        LUCKIN_LOCATION: { longitude: 116.31, latitude: 39.99 },
      },
    });
    app = stack.app;
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('offers order_luckin only to enabled students', async () => {
    llm.push('你好', '你好');
    await req(a, 'POST', '/api/messages', { text: '你好' });
    await req(b, 'POST', '/api/messages', { text: '你好' });
    await stack.drain();
    const names = llm.calls.map((c) => c.tools?.map((t) => t.name));
    expect(names).toContainEqual([
      'propose_task',
      'propose_goal',
      'find_my_tasks',
      'get_weather',
      'order_luckin',
    ]);
    expect(names).toContainEqual(['propose_task', 'propose_goal', 'find_my_tasks', 'get_weather']);
  });

  it('a drink request gives a preview card from Luckin and creates no order', async () => {
    const reply = await ask(a, '来杯冰美式', { drink: '冰美式' });
    expect(reply.text).toBe(
      '瑞幸校园店：标准美式（大杯/冰），实付 ¥10.79，已用优惠，原价 ¥13。确认无误后点「下单并去付款」。',
    );
    const [o] = await orders(a);
    expect(o).toMatchObject({ status: 'previewed', previewExpired: false, payUrl: null });
    expect(o.preview).toMatchObject({
      storeName: '校园店',
      price: 10.79,
      items: [{ name: '标准美式', options: '大杯/冰' }],
    });
    expect(creates).toEqual([]);
  });

  it('confirm creates exactly the previewed order, once', async () => {
    await ask(a, '来杯冰美式', { drink: '冰美式' });
    const [o] = await orders(a);
    const [r1, r2] = await Promise.all([
      req(a, 'POST', `/api/luckin/orders/${o.id}/confirm`),
      req(a, 'POST', `/api/luckin/orders/${o.id}/confirm`),
    ]);
    expect([r1.statusCode, r2.statusCode]).toEqual([200, 200]);
    expect(creates).toEqual([
      {
        deptId: 2,
        productList: [{ productId: 2500, skuCode: 'SKU-2', amount: 1 }],
        longitude: 116.31,
        latitude: 39.99,
        couponCodeList: ['COUPON-1'],
      },
    ]);
    const third = (await req(a, 'POST', `/api/luckin/orders/${o.id}/confirm`)).json();
    expect(third).toMatchObject({
      status: 'created',
      payUrl: 'https://pay.example/1',
      orderStatusName: '待付款',
    });
    expect(creates).toHaveLength(1);
  });

  it('another student cannot see or confirm the card', async () => {
    await ask(a, '来杯冰美式', { drink: '冰美式' });
    const [o] = await orders(a);
    expect(await orders(b)).toEqual([]);
    expect((await req(b, 'POST', `/api/luckin/orders/${o.id}/confirm`)).statusCode).toBe(503);
    expect(creates).toEqual([]);
  });

  it('a timeout on create marks the order unknown and is never retried', async () => {
    createResult = async () => {
      throw new LuckinUnavailable('timeout');
    };
    await ask(a, '来杯冰美式', { drink: '冰美式' });
    const [o] = await orders(a);
    const r = (await req(a, 'POST', `/api/luckin/orders/${o.id}/confirm`)).json();
    expect(r).toMatchObject({ status: 'unknown' });
    expect(r.failure).toContain('不要重复下单');
    await req(a, 'POST', `/api/luckin/orders/${o.id}/confirm`);
    expect(creates).toHaveLength(1);
  });

  it('a refusal from Luckin marks the order failed with its message', async () => {
    createResult = async () => {
      throw new LuckinRejected('门店已打烊');
    };
    await ask(a, '来杯冰美式', { drink: '冰美式' });
    const [o] = await orders(a);
    const r = (await req(a, 'POST', `/api/luckin/orders/${o.id}/confirm`)).json();
    expect(r).toMatchObject({ status: 'failed', failure: '门店已打烊' });
  });

  it('a preview older than 10 minutes must be refreshed before ordering', async () => {
    await ask(a, '来杯冰美式', { drink: '冰美式' });
    const [o] = await orders(a);
    clock = new Date(clock.getTime() + 11 * 60_000);
    const stale = await req(a, 'POST', `/api/luckin/orders/${o.id}/confirm`);
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toEqual({ error: 'preview_expired' });
    expect(creates).toEqual([]);
    const refreshed = (await req(a, 'POST', `/api/luckin/orders/${o.id}/refresh`)).json();
    expect(refreshed).toMatchObject({ status: 'previewed', previewExpired: false });
    expect((await req(a, 'POST', `/api/luckin/orders/${o.id}/confirm`)).json()).toMatchObject({
      status: 'created',
    });
  });

  it('status comes from Luckin; the pickup code is shown but not stored', async () => {
    await ask(a, '来杯冰美式', { drink: '冰美式' });
    const [o] = await orders(a);
    await req(a, 'POST', `/api/luckin/orders/${o.id}/confirm`);
    const s = (await req(a, 'GET', `/api/luckin/orders/${o.id}/status`)).json();
    expect(s).toMatchObject({ orderStatusCode: 30, orderStatusName: '制作中', pickupCode: 'A123' });
    const [listed] = await orders(a);
    expect(listed).toMatchObject({ orderStatusName: '制作中', pickupCode: null });
  });

  it('no matching drink gives a plain answer and no card', async () => {
    const reply = await ask(a, '来杯不存在的饮品', { drink: '不存在的饮品' });
    expect(reply.text).toContain('没有找到这款饮品');
    expect(await orders(a)).toEqual([]);
  });
});

describe('luckin MCP client', () => {
  const respond = (body: unknown, status = 200) =>
    (async () =>
      new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })) as typeof fetch;
  const wrap = (inner: unknown) => ({
    jsonrpc: '2.0',
    id: 1,
    result: { content: [{ type: 'text', text: JSON.stringify(inner) }] },
  });

  it('sends the token only as a bearer header and unwraps {code, data}', async () => {
    let seen: RequestInit | undefined;
    const c = createLuckinClient({
      url: 'https://mcp.invalid/mcp',
      token: 'tok',
      fetch: (async (_u: string, init: RequestInit) => {
        seen = init;
        return new Response(
          JSON.stringify(
            wrap({
              code: 0,
              msg: 'success',
              data: [{ deptId: 1, deptName: 'A', address: 'x', workStatus: '营业中' }],
            }),
          ),
        );
      }) as typeof fetch,
    });
    expect(await c.shops(1, 2, null)).toEqual([{ deptId: 1, deptName: 'A', address: 'x', open: true }]);
    expect((seen?.headers as Record<string, string> | undefined)?.authorization).toBe('Bearer tok');
    expect(String(seen?.body)).not.toContain('tok');
  });

  it('code ≠ 0 is a refusal; a bad answer or HTTP error is "unavailable"', async () => {
    const make = (f: typeof fetch) =>
      createLuckinClient({ url: 'https://mcp.invalid/mcp', token: 't', fetch: f });
    await expect(
      make(respond(wrap({ code: 5, msg: '库存不足', data: null }))).orderDetail('1'),
    ).rejects.toBeInstanceOf(LuckinRejected);
    await expect(make(respond('not json')).orderDetail('1')).rejects.toBeInstanceOf(LuckinUnavailable);
    await expect(make(respond('{}', 502)).orderDetail('1')).rejects.toBeInstanceOf(LuckinUnavailable);
  });

  it('reads an event-stream answer', async () => {
    const sse = `event: message\ndata: ${JSON.stringify(wrap({ code: 0, data: { orderStatus: 80, orderStatusName: '已完成' } }))}\n\n`;
    const c = createLuckinClient({ url: 'https://mcp.invalid/mcp', token: 't', fetch: respond(sse) });
    expect(await c.orderDetail('1')).toMatchObject({ orderStatus: 80 });
  });
});
