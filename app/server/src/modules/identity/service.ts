import { type AuthErrorCode, type MeResponse, normalizeLoginIdentifier } from '@pa/domain';
import type { AppDb } from '../../platform/db.ts';
import { type UserScope, unsafeCreateUserScope } from '../../platform/scope.ts';
import type { Storage } from '../../platform/storage.ts';
import {
  dummyPasswordHash,
  generateInviteCode,
  hashPassword,
  inviteCodeHash,
  normalizeInviteCode,
  randomToken,
  sha256Hex,
  verifyPassword,
} from './crypto.ts';
import { DEFAULT_RATE_LIMITS, type IdentityRateLimits, RateLimiter } from './rate-limit.ts';
import { deleteSession, getProfile } from './repo.ts';
import type { IdentitySystemRepo, SignupCodeInfo } from './system-repo.ts';

export interface IdentityOptions {
  readonly appDb: AppDb;
  readonly systemRepo: IdentitySystemRepo;
  readonly registrationMode: 'invite' | 'open';
  readonly sessionTtlDays: number;
  readonly rateLimits?: IdentityRateLimits;
  readonly now?: () => Date;
}

/** A new session: the raw token goes only into the cookie. */
export interface IssuedSession {
  readonly token: string;
  readonly expiresAt: Date;
}

export type Result<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: AuthErrorCode };

export interface RegisterInput {
  readonly inviteCode?: string | undefined;
  readonly dataNoticeVersion: string;
  readonly loginIdentifier: string;
  readonly password: string;
  readonly displayName?: string | undefined;
}

export interface Identity {
  register(input: RegisterInput, clientIp: string): Promise<Result<IssuedSession>>;
  login(loginIdentifier: string, password: string, clientIp: string): Promise<Result<IssuedSession>>;
  /** The only way the rest of the server obtains a UserScope: from a valid session token. */
  authenticate(sessionToken: string | undefined): Promise<UserScope | null>;
  logout(scope: UserScope, sessionToken: string): Promise<void>;
  me(scope: UserScope): Promise<MeResponse | null>;
  resetPassword(token: string, newPassword: string, clientIp: string): Promise<Result<null>>;
}

const fail = (error: AuthErrorCode) => ({ ok: false, error }) as const;

export function createIdentity(opts: IdentityOptions): Identity {
  const now = opts.now ?? (() => new Date());
  const limits = opts.rateLimits ?? DEFAULT_RATE_LIMITS;
  const nowMs = () => now().getTime();
  const loginPerIdentifier = new RateLimiter(limits.loginPerIdentifier, nowMs);
  const loginPerIp = new RateLimiter(limits.loginPerIp, nowMs);
  const registerPerIp = new RateLimiter(limits.registerPerIp, nowMs);

  const newSession = () => {
    const token = randomToken();
    const expiresAt = new Date(now().getTime() + opts.sessionTtlDays * 86_400_000);
    return { token, record: { idHash: sha256Hex(token), expiresAt } };
  };

  return {
    async register(input, clientIp) {
      if (registerPerIp.isLimited(clientIp)) return fail('rate_limited');
      registerPerIp.hit(clientIp);

      const identifier = normalizeLoginIdentifier(input.loginIdentifier);
      if (!identifier) return fail('identifier_invalid');
      let inviteHash: string | null = null;
      if (opts.registrationMode === 'invite') {
        if (!input.inviteCode) return fail('invite_invalid');
        inviteHash = inviteCodeHash(input.inviteCode);
      }
      const passwordHash = await hashPassword(input.password);
      const session = newSession();
      const result = await opts.systemRepo.register(
        {
          loginIdentifier: identifier.value,
          identifierKind: identifier.kind,
          passwordHash,
          displayName: input.displayName ?? null,
          dataNoticeVersion: input.dataNoticeVersion,
        },
        inviteHash,
        session.record,
        now(),
      );
      if (result.kind !== 'ok') return fail(result.kind);
      return { ok: true, value: { token: session.token, expiresAt: session.record.expiresAt } };
    },

    async login(loginIdentifier, password, clientIp) {
      if (loginPerIp.isLimited(clientIp)) return fail('rate_limited');
      loginPerIp.hit(clientIp);
      const identifier = normalizeLoginIdentifier(loginIdentifier);
      // Unknown and malformed names get the same answer as a wrong password.
      const key = identifier?.value ?? `invalid:${loginIdentifier.trim().toLowerCase()}`;
      if (loginPerIdentifier.isLimited(key)) return fail('rate_limited');

      const user = identifier ? await opts.systemRepo.findLoginUser(identifier.value) : null;
      const valid = await verifyPassword(user?.passwordHash ?? (await dummyPasswordHash()), password);
      if (!user || !valid) {
        loginPerIdentifier.hit(key);
        return fail('invalid_credentials');
      }
      loginPerIdentifier.reset(key);
      const session = newSession();
      await opts.systemRepo.createSession(user.id, session.record);
      return { ok: true, value: { token: session.token, expiresAt: session.record.expiresAt } };
    },

    async authenticate(sessionToken) {
      if (!sessionToken || sessionToken.length > 128) return null;
      const userId = await opts.systemRepo.findSessionUser(sha256Hex(sessionToken), now());
      return userId ? unsafeCreateUserScope(userId) : null;
    },

    async logout(scope, sessionToken) {
      await deleteSession(scope, opts.appDb, sha256Hex(sessionToken));
    },

    async me(scope) {
      const p = await getProfile(scope, opts.appDb);
      if (!p) return null;
      return {
        id: p.id,
        displayName: p.displayName,
        loginIdentifier: p.loginIdentifier,
        identifierKind: p.identifierKind,
        identifierVerified: p.identifierVerifiedAt !== null,
      };
    },

    async resetPassword(token, newPassword, clientIp) {
      if (registerPerIp.isLimited(clientIp)) return fail('rate_limited');
      registerPerIp.hit(clientIp);
      const passwordHash = await hashPassword(newPassword);
      const ok = await opts.systemRepo.consumeReset(sha256Hex(token), passwordHash, now());
      return ok ? { ok: true, value: null } : fail('reset_invalid');
    },
  };
}

// ---------------------------------------------------------------------------
// Admin operations (ADR 0013 §4, used by scripts/admin.ts). They print secrets to the
// admin's terminal only; nothing is logged or sent automatically.
// ---------------------------------------------------------------------------

export async function createInviteCodes(
  repo: IdentitySystemRepo,
  count: number,
  createdBy: string,
  expiresAt: Date,
): Promise<string[]> {
  const codes = Array.from({ length: count }, generateInviteCode);
  await repo.createInvites(codes.map(inviteCodeHash), createdBy, expiresAt);
  return codes;
}

/** Shared sign-up codes are chosen by the owner, readable in a post: 4 to 20 letters or digits. */
const SIGNUP_CODE_RE = /^[0-9A-Z]{4,20}$/;

export type SignupCodeResult =
  | { readonly ok: true; readonly normalized: string }
  | { readonly ok: false; readonly error: 'format' | 'exists' };

/**
 * A shared sign-up code with a cap (ADR 0029), e.g. one code printed in a 小红书 post for the first
 * 100 accounts. Stored as a hash like an invite; the normalized form is what students may type.
 */
export async function createSignupCode(
  repo: IdentitySystemRepo,
  code: string,
  label: string,
  maxUses: number,
  expiresAt: Date,
): Promise<SignupCodeResult> {
  const normalized = normalizeInviteCode(code);
  if (!SIGNUP_CODE_RE.test(normalized)) return { ok: false, error: 'format' };
  const created = await repo.createSignupCode(inviteCodeHash(code), label, maxUses, expiresAt);
  return created ? { ok: true, normalized } : { ok: false, error: 'exists' };
}

export function disableSignupCode(repo: IdentitySystemRepo, code: string, now: Date = new Date()) {
  return repo.disableSignupCode(inviteCodeHash(code), now);
}

export function disableAllSignupCodes(repo: IdentitySystemRepo, now: Date = new Date()) {
  return repo.disableAllSignupCodes(now);
}

export function listSignupCodes(repo: IdentitySystemRepo): Promise<SignupCodeInfo[]> {
  return repo.listSignupCodes();
}

/** Returns the raw reset token, or null if the login name matches no user. */
export async function createResetToken(
  repo: IdentitySystemRepo,
  loginIdentifier: string,
  expiresAt: Date,
  now: Date = new Date(),
): Promise<string | null> {
  const identifier = normalizeLoginIdentifier(loginIdentifier);
  if (!identifier) return null;
  const token = randomToken();
  const created = await repo.createReset(identifier.value, sha256Hex(token), expiresAt, now);
  return created ? token : null;
}

export interface DeletedAccount {
  readonly userId: string;
  readonly files: number;
  /** Files that could not be removed from disk; the caller reports them. */
  readonly fileErrors: number;
}

/**
 * Deletes one account on request (ADR 0032, promised in the sign-up data notice): the account,
 * its sessions, messages, tasks, goals, memories, documents, agent runs, Luckin orders and WeChat
 * connection go in one transaction; then its uploaded files are removed from disk. Model-usage
 * rows stay without the account, so the monthly spend is still right. Backups expire on their
 * own after about a week. Returns null when no account has that login name.
 */
export async function deleteAccount(
  repo: IdentitySystemRepo,
  storage: Storage,
  loginIdentifier: string,
): Promise<DeletedAccount | null> {
  const identifier = normalizeLoginIdentifier(loginIdentifier);
  if (!identifier) return null;
  const deleted = await repo.deleteAccount(identifier.value);
  if (!deleted) return null;
  let fileErrors = 0;
  for (const key of deleted.storageKeys) {
    try {
      await storage.delete(key);
    } catch {
      fileErrors += 1;
    }
  }
  return { userId: deleted.userId, files: deleted.storageKeys.length, fileErrors };
}
