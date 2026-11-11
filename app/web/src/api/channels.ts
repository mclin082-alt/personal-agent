import {
  type WechatConnectPollResponse,
  type WechatConnectStartResponse,
  type WechatStatusResponse,
  wechatConnectPollResponseSchema,
  wechatConnectStartResponseSchema,
  wechatStatusResponseSchema,
} from '@pa/domain';

/** WeChat channel (ADR 0031). */
async function call(method: 'GET' | 'POST', url: string, body?: object): Promise<unknown> {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(`http ${res.status}`);
  return res.json();
}

export async function fetchWechatStatus(): Promise<WechatStatusResponse> {
  return wechatStatusResponseSchema.parse(await call('GET', '/api/channels/wechat'));
}
export async function startWechatConnect(): Promise<WechatConnectStartResponse> {
  return wechatConnectStartResponseSchema.parse(await call('POST', '/api/channels/wechat/connect'));
}
export async function pollWechatConnect(verifyCode?: string): Promise<WechatConnectPollResponse> {
  return wechatConnectPollResponseSchema.parse(
    await call('POST', '/api/channels/wechat/connect/poll', verifyCode ? { verifyCode } : {}),
  );
}
export async function disconnectWechat(): Promise<void> {
  await call('POST', '/api/channels/wechat/disconnect');
}
