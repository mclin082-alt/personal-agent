import { z } from 'zod';

/**
 * Minimal client for Luckin's official MCP (streamable HTTP, JSON-RPC). Checked on 2026-11-09
 * (LK01-E01): the endpoint is stateless (no initialize or session id needed for tools/call),
 * answers plain JSON, and wraps each tool result as text `{code, msg, data}` with code 0 = ok.
 *
 * The token is the user's personal Luckin token. It is sent only in the Authorization header,
 * never logged and never shown to the model.
 */

export interface LuckinProduct {
  readonly productId: number;
  readonly skuCode: string;
  readonly amount: number;
}

/** Exactly what createOrder receives; stored with the preview so confirming sends the same. */
export interface LuckinOrderRequest {
  readonly deptId: number;
  readonly productList: readonly LuckinProduct[];
  readonly longitude: number;
  readonly latitude: number;
  readonly couponCodeList: readonly string[];
}

export interface LuckinShop {
  readonly deptId: number;
  readonly deptName: string;
  readonly address: string;
  readonly open: boolean;
}

/** Thrown when Luckin answered and said no (code ≠ 0): the outcome is known. */
export class LuckinRejected extends Error {
  override readonly name = 'LuckinRejected';
  constructor(readonly msg: string) {
    super('luckin rejected the call');
  }
}

/** Thrown for network errors, timeouts and unreadable answers: the outcome is unknown. */
export class LuckinUnavailable extends Error {
  override readonly name = 'LuckinUnavailable';
  constructor(readonly kind: 'network' | 'timeout' | 'http' | 'protocol') {
    super(`luckin unavailable: ${kind}`);
  }
}

const shopSchema = z.object({
  deptId: z.number(),
  deptName: z.string(),
  address: z.string().default(''),
  workStatus: z.string().nullish(),
});

const productSchema = z.object({
  productId: z.number(),
  productName: z.string(),
  skuCode: z.string(),
});

const previewSchema = z.object({
  aboutTime: z.number().nullish(),
  discountPrice: z.number(),
  shopInfo: z.object({ deptName: z.string(), address: z.string().default('') }),
  productInfoList: z.array(
    z.object({
      productId: z.number(),
      skuCode: z.string(),
      name: z.string(),
      amount: z.number(),
      additionDesc: z.string().nullish(),
      initPrice: z.number().nullish(),
    }),
  ),
  couponCodeList: z.array(z.string()).nullish(),
  totalInitialPrice: z.number().nullish(),
});
export type LuckinPreviewData = z.infer<typeof previewSchema>;

const createSchema = z.object({
  orderId: z.union([z.number(), z.string()]).nullish(),
  orderIdStr: z.string().nullish(),
  payOrderUrl: z.string().nullish(),
  payOrderQrCodeUrl: z.string().nullish(),
  discountPrice: z.number().nullish(),
  needPay: z.boolean().nullish(),
});
export type LuckinCreateData = z.infer<typeof createSchema>;

const detailSchema = z.object({
  orderStatus: z.number().nullish(),
  orderStatusName: z.string().nullish(),
  takeMealCodeInfo: z.object({ code: z.string().nullish() }).nullish(),
});
export type LuckinDetailData = z.infer<typeof detailSchema>;

export interface LuckinClient {
  shops(longitude: number, latitude: number, name: string | null): Promise<LuckinShop[]>;
  searchProducts(
    deptId: number,
    query: string,
  ): Promise<{ productId: number; skuCode: string; name: string }[]>;
  preview(deptId: number, products: readonly LuckinProduct[]): Promise<LuckinPreviewData>;
  createOrder(req: LuckinOrderRequest): Promise<LuckinCreateData>;
  orderDetail(orderId: string): Promise<LuckinDetailData>;
}

export interface LuckinClientOptions {
  readonly url: string;
  readonly token: string;
  readonly timeoutMs?: number;
  readonly fetch?: typeof fetch;
}

const envelopeSchema = z.object({
  result: z
    .object({
      content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
      isError: z.boolean().optional(),
    })
    .optional(),
  error: z.object({ message: z.string().optional() }).optional(),
});
const toolResultSchema = z.object({ code: z.number(), msg: z.string().nullish(), data: z.unknown() });

/** The JSON-RPC body: plain JSON, or the last `data:` line of an event stream. */
function parseBody(text: string): unknown {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) return JSON.parse(trimmed);
  const data = trimmed
    .split('\n')
    .filter((l) => l.startsWith('data:'))
    .map((l) => l.slice(5).trim())
    .at(-1);
  if (!data) throw new Error('empty body');
  return JSON.parse(data);
}

export function createLuckinClient(opts: LuckinClientOptions): LuckinClient {
  const doFetch = opts.fetch ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 15_000;
  let nextId = 1;

  async function callTool<T>(name: string, args: object, schema: z.ZodType<T>): Promise<T> {
    let res: Response;
    try {
      res = await doFetch(opts.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          authorization: `Bearer ${opts.token}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: nextId++,
          method: 'tools/call',
          params: { name, arguments: args },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new LuckinUnavailable((err as Error).name === 'TimeoutError' ? 'timeout' : 'network');
    }
    if (!res.ok) throw new LuckinUnavailable('http');
    let body: unknown;
    try {
      body = parseBody(await res.text());
    } catch (err) {
      throw new LuckinUnavailable((err as Error).name === 'TimeoutError' ? 'timeout' : 'protocol');
    }
    const env = envelopeSchema.safeParse(body);
    const text = env.success ? env.data.result?.content.find((c) => c.type === 'text')?.text : undefined;
    if (!env.success || !text) throw new LuckinUnavailable('protocol');
    let inner: z.infer<typeof toolResultSchema>;
    try {
      const parsed = toolResultSchema.safeParse(JSON.parse(text));
      if (!parsed.success) throw new Error('shape');
      inner = parsed.data;
    } catch {
      // A tool error answered in words (isError) is still Luckin saying no.
      if (env.data.result?.isError) throw new LuckinRejected(text.slice(0, 200));
      throw new LuckinUnavailable('protocol');
    }
    if (inner.code !== 0) throw new LuckinRejected((inner.msg ?? '').slice(0, 200));
    const data = schema.safeParse(inner.data);
    if (!data.success) throw new LuckinUnavailable('protocol');
    return data.data;
  }

  return {
    async shops(longitude, latitude, name) {
      const rows = await callTool(
        'queryShopList',
        { longitude, latitude, ...(name ? { deptName: name } : {}) },
        z.array(shopSchema),
      );
      return rows.map((r) => ({
        deptId: r.deptId,
        deptName: r.deptName,
        address: r.address,
        open: r.workStatus == null || r.workStatus === '营业中',
      }));
    },
    async searchProducts(deptId, query) {
      const rows = await callTool('searchProductForMcp', { deptId, query }, z.array(productSchema));
      return rows.map((r) => ({ productId: r.productId, skuCode: r.skuCode, name: r.productName }));
    },
    preview: (deptId, productList) => callTool('previewOrder', { deptId, productList }, previewSchema),
    createOrder: (req) =>
      callTool(
        'createOrder',
        {
          deptId: req.deptId,
          productList: req.productList,
          longitude: req.longitude,
          latitude: req.latitude,
          ...(req.couponCodeList.length > 0 ? { couponCodeList: req.couponCodeList } : {}),
        },
        createSchema,
      ),
    orderDetail: (orderId) => callTool('queryOrderDetailInfo', { orderId }, detailSchema),
  };
}
