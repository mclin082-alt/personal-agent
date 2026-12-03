import {
  type AuthErrorCode,
  DATA_NOTICE_VERSION,
  errorResponseSchema,
  type LoginRequest,
  type MeResponse,
  meResponseSchema,
  type RegisterRequest,
  type ResetPasswordRequest,
} from '@pa/domain';

export class ApiError extends Error {
  constructor(readonly code: AuthErrorCode | 'network') {
    super(code);
  }
}

async function post(url: string, body: object): Promise<void> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError('network');
  }
  if (res.ok) return;
  const parsed = errorResponseSchema.safeParse(await res.json().catch(() => null));
  throw new ApiError(parsed.success ? parsed.data.error : 'network');
}

/** null when not logged in. */
export async function fetchMe(signal?: AbortSignal): Promise<MeResponse | null> {
  const res = await fetch('/api/me', { credentials: 'same-origin', ...(signal ? { signal } : {}) });
  if (res.status === 401) return null;
  if (!res.ok) throw new ApiError('network');
  return meResponseSchema.parse(await res.json());
}

export const register = (req: RegisterRequest) => post('/api/auth/register', req);
/** Guest trial (ADR 0038): tapping 「先试试」 accepts the data notice shown next to it. */
export const startGuest = () => post('/api/auth/guest', { dataNoticeVersion: DATA_NOTICE_VERSION });
/** Today demo (ADR 0042): the /today page signs the visitor into the shared demo account. */
export const startDemo = () => post('/api/auth/demo', {});
export const login = (req: LoginRequest) => post('/api/auth/login', req);
export const logout = () => post('/api/auth/logout', {});
export const resetPassword = (req: ResetPasswordRequest) => post('/api/auth/reset', req);

/** UI strings (product text, Chinese). */
export const ERROR_TEXT: Record<AuthErrorCode | 'network', string> = {
  invalid_request: '请检查填写内容：密码至少 8 位。',
  identifier_invalid: '请填写正确的手机号或邮箱。',
  invite_invalid: '注册码无效、已关闭或已过期。',
  invite_full: '这一批注册名额已满。请关注我们小红书的下一次开放。',
  identifier_taken: '这个手机号或邮箱已经注册，请直接登录。',
  invalid_credentials: '账号或密码不正确。',
  reset_invalid: '重置链接无效、已使用或已过期，请联系我们重新获取。',
  rate_limited: '尝试次数过多，请稍后再试。',
  unauthenticated: '请先登录。',
  guest_limit: '试用的次数用完了，注册后继续用，试过的内容都还在。',
  guest_off: '今天试用的人太多了，请注册后使用。',
  account_required: '注册后才能用这个功能。',
  demo_off: '演示账号还没准备好，请稍后再试。',
  network: '无法连接服务器，请稍后再试。',
};

export function errorText(err: unknown): string {
  return err instanceof ApiError ? ERROR_TEXT[err.code] : ERROR_TEXT.network;
}
