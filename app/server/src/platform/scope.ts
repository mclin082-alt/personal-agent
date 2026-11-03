/**
 * UserScope: the first parameter of every user-data read or write (Stage 1 architecture §1.4, PRD F01).
 * userId may come only from the server session or a verified channel connection, never from a request body, a prompt or model output.
 * From S1 on it is created by the identity module; all other code only receives it and never constructs it.
 */
declare const userScopeBrand: unique symbol;

export interface UserScope {
  readonly userId: string;
  readonly [userScopeBrand]: true;
}

/** For the identity module (and tests) only. */
export function unsafeCreateUserScope(userId: string): UserScope {
  if (!userId) throw new Error('UserScope requires a userId');
  return { userId } as UserScope;
}
