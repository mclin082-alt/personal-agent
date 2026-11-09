import { z } from 'zod';

/**
 * Luckin coffee orders through Luckin's official MCP (experiment LK01,
 * docs/experiments/LK01-luckin-mcp-order.md). The model only names the drink; store, item,
 * price and pickup time on the card come from Luckin's `previewOrder`. An order is created only
 * when the student presses the card's button, with exactly the previewed store and items.
 */

export const orderLuckinArgsSchema = z.object({
  /** null = the student's usual drink, from the coffee memory file (LK01-E03). */
  drink: z
    .string()
    .nullish()
    .transform((s) => s?.trim().slice(0, 40) || null),
  store: z
    .string()
    .nullish()
    .transform((s) => s?.trim().slice(0, 30) || null),
});
export type OrderLuckinArgs = z.infer<typeof orderLuckinArgsSchema>;

export const LUCKIN_ORDER_STATUSES = ['previewed', 'creating', 'created', 'unknown', 'failed'] as const;
export type LuckinOrderStatus = (typeof LUCKIN_ORDER_STATUSES)[number];

/** A preview older than this must be refreshed before ordering: prices and coupons change. */
export const LUCKIN_PREVIEW_TTL_MS = 10 * 60_000;

export const luckinItemSchema = z.object({
  name: z.string(),
  amount: z.number().int().positive(),
  /** Options as one line, e.g. "大杯/冰/不另外加糖". */
  options: z.string(),
});

export const luckinPreviewSchema = z.object({
  storeName: z.string(),
  storeAddress: z.string(),
  items: z.array(luckinItemSchema),
  /** Price after coupons, in yuan. */
  price: z.number().nonnegative(),
  /** Price before coupons, in yuan. */
  listPrice: z.number().nonnegative(),
  /** Estimated pickup time, ISO 8601, or null when Luckin did not say. */
  pickupAt: z.string().nullable(),
});
export type LuckinPreview = z.infer<typeof luckinPreviewSchema>;

export const luckinOrderViewSchema = z.object({
  id: z.uuid(),
  messageId: z.uuid(),
  status: z.enum(LUCKIN_ORDER_STATUSES),
  preview: luckinPreviewSchema,
  previewedAt: z.string(),
  /** True when the preview is too old to order from and must be refreshed first. */
  previewExpired: z.boolean(),
  payUrl: z.string().nullable(),
  payQrUrl: z.string().nullable(),
  /** Luckin's order status name ("待付款", "制作中" …), from the last status check. */
  orderStatusName: z.string().nullable(),
  /** Luckin's order status code: 10 unpaid, 20 ordered, 30 making, 60 ready, 80 done, 100 cancelled. */
  orderStatusCode: z.number().int().nullable(),
  /** Pickup code from a live status check; never stored. */
  pickupCode: z.string().nullable(),
  failure: z.string().nullable(),
});
export type LuckinOrderView = z.infer<typeof luckinOrderViewSchema>;

export const luckinOrderListResponseSchema = z.object({ orders: z.array(luckinOrderViewSchema) });

export type LuckinErrorCode =
  | 'invalid_request'
  | 'not_found'
  | 'preview_expired'
  | 'not_previewed'
  | 'unavailable';

export const LUCKIN_ERROR_TEXT: Record<LuckinErrorCode, string> = {
  invalid_request: '请求无效。',
  not_found: '没有找到这张订单卡。',
  preview_expired: '预览已超过 10 分钟，价格和优惠可能变了。请先刷新预览。',
  not_previewed: '这张卡已经下过单或已失效。',
  unavailable: '瑞幸服务暂时连不上，请稍后再试。',
};

function yuan(n: number): string {
  return `¥${n.toFixed(2).replace(/\.?0+$/, '')}`;
}

/** Chat reply that goes with the card. Facts come from Luckin's preview, never from the model. */
export function luckinPreviewReply(p: LuckinPreview): string {
  const items = p.items
    .map((i) => `${i.name}${i.amount > 1 ? ` ×${i.amount}` : ''}（${i.options}）`)
    .join('、');
  const saved = p.listPrice > p.price ? `，已用优惠，原价 ${yuan(p.listPrice)}` : '';
  return `瑞幸${p.storeName}：${items}，实付 ${yuan(p.price)}${saved}。确认无误后点「下单并去付款」。`;
}

export const LUCKIN_NO_STORE_REPLY = '附近没有找到正在营业的瑞幸门店。可以换个门店名再试。';
export const LUCKIN_NO_PRODUCT_REPLY = '这家店没有找到这款饮品。可以换个说法，比如「冰美式」「生椰拿铁」。';
export const LUCKIN_UNAVAILABLE_REPLY = '瑞幸服务暂时连不上，请稍后再试。';
export const LUCKIN_NO_USUAL_REPLY = '我还不知道你常喝什么。告诉我饮品名，比如「冰美式」，付款后我会记住。';
export const LUCKIN_NOT_ENABLED_REPLY = '点咖啡功能还没有为你的账号开通。';
