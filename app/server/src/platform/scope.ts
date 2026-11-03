/**
 * UserScope：所有用户数据读写的第一个参数（Stage 1 架构 §1.4、PRD F01）。
 * userId 只能来自服务器会话或已校验的渠道连接，绝不来自请求体、prompt 或模型输出。
 * S1 起由 identity 模块创建；其他代码只接收、不构造。
 */
declare const userScopeBrand: unique symbol;

export interface UserScope {
  readonly userId: string;
  readonly [userScopeBrand]: true;
}

/** 仅供 identity 模块（及测试）调用。 */
export function unsafeCreateUserScope(userId: string): UserScope {
  if (!userId) throw new Error('UserScope requires a userId');
  return { userId } as UserScope;
}
