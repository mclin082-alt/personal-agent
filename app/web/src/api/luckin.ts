import {
  LUCKIN_ERROR_TEXT,
  type LuckinErrorCode,
  type LuckinOrderView,
  luckinOrderListResponseSchema,
  luckinOrderViewSchema,
} from '@pa/domain';

/** Luckin ordering (LK01). Errors carry the server's code; the text is in LUCKIN_ERROR_TEXT. */
export class LuckinApiError extends Error {
  constructor(readonly code: LuckinErrorCode | 'network') {
    super(code);
  }
}

async function call(method: 'GET' | 'POST', url: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { method, credentials: 'same-origin' });
  } catch {
    throw new LuckinApiError('network');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const code = (json as { error?: string } | null)?.error;
    throw new LuckinApiError(code && code in LUCKIN_ERROR_TEXT ? (code as LuckinErrorCode) : 'network');
  }
  return json;
}

export async function fetchLuckinOrders(): Promise<LuckinOrderView[]> {
  return luckinOrderListResponseSchema.parse(await call('GET', '/api/luckin/orders')).orders;
}
export async function confirmLuckinOrder(id: string): Promise<LuckinOrderView> {
  return luckinOrderViewSchema.parse(await call('POST', `/api/luckin/orders/${id}/confirm`));
}
export async function refreshLuckinOrder(id: string): Promise<LuckinOrderView> {
  return luckinOrderViewSchema.parse(await call('POST', `/api/luckin/orders/${id}/refresh`));
}
export async function luckinOrderStatus(id: string): Promise<LuckinOrderView> {
  return luckinOrderViewSchema.parse(await call('GET', `/api/luckin/orders/${id}/status`));
}

export function luckinErrorText(err: unknown): string {
  if (err instanceof LuckinApiError && err.code !== 'network') return LUCKIN_ERROR_TEXT[err.code];
  return '无法连接服务器，请稍后再试。';
}
