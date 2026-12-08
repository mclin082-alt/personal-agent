import { type AuthErrorCode, type MeResponse, normalizeLoginIdentifier, shanghaiWindows } from '@pa/domain';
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
import { countSentMessages, deleteSession, getProfile } from './repo.ts';
import type { IdentitySystemRepo, SignupCodeInfo } from './system-repo.ts';

export interface IdentityOptions {
  readonly appDb: AppDb;
  readonly systemRepo: IdentitySystemRepo;
  readonly registrationMode: 'invite' | 'open';
  readonly sessionTtlDays: number;
  readonly rateLimits?: IdentityRateLimits;
  /** Guest trial (ADR 0038); null or absent = off. Only offered with open registration. */
  readonly guestTrial?: GuestTrialOptions | null;
  /** Open registration: at most this many accounts (ADR 0038); null or absent = no cap. */
  readonly accountCap?: number | null;
  readonly now?: () => Date;
}

export interface GuestTrialOptions {
  /** Messages a guest can send before signing up. */
  readonly messageLimit: number;
  /** New guests per client IP per day. */
  readonly perIpDaily: number;
  /** New users (guests and accounts) per day for the whole site. */
  readonly dailyCap: number;
}

/**
 * The demo account (ADR 0042): one shared account, seeded by `pnpm seed:demo`, that the
 * /demo page (and /today, the first link sent out) signs visitors into so they can feel the read path in the first minute. The
 * reserved login name is the marker: `me` reports it as `demo`, and because the row has a login
 * name it is an account, not a guest — the guest purge (ADR 0038) never touches it, and its
 * trial-message count is not the all-time guest counter. Its password is random, set by the
 * seed script and never shown; the only way in is POST /auth/demo.
 */
export const DEMO_LOGIN_IDENTIFIER = 'today-demo@demo.invalid';

/** Whether the scope is a guest, and how many trial messages are left (null for an account). */
export interface GuestState {
  readonly guest: boolean;
  readonly messagesLeft: number | null;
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
  /**
   * New account, or, when `currentToken` is a guest's session, that guest turned into the account
   * with everything it sent (ADR 0038).
   */
  register(input: RegisterInput, clientIp: string, currentToken?: string): Promise<Result<IssuedSession>>;
  /**
   * Starts a guest trial (ADR 0038). `null` when `currentToken` is already a live session (nothing
   * new is created).
   */
  startGuest(
    dataNoticeVersion: string,
    clientIp: string,
    currentToken?: string,
  ): Promise<Result<IssuedSession | null>>;
  /**
   * A session for the demo account (ADR 0042), for the /demo and /today pages. `demo_off` when the account
   * has not been seeded on this host. `null` when `currentToken` is already the demo account's
   * session (nothing new is created).
   */
  startDemo(currentToken?: string): Promise<Result<IssuedSession | null>>;
  /** Trial size when the guest trial is on, else null (shown before login). */
  readonly guestMessageLimit: number | null;
  /** Invite mode: the sign-up form needs a code. Open mode: it does not (ADR 0038). */
  readonly signupCodeRequired: boolean;
  guestState(scope: UserScope): Promise<GuestState>;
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
  const trial = opts.registrationMode === 'open' && opts.guestTrial ? opts.guestTrial : null;
  const guestPerIp = new RateLimiter({ limit: trial?.perIpDaily ?? 0, windowMs: 86_400_000 }, nowMs);

  const authenticate = async (sessionToken: string | undefined): Promise<UserScope | null> => {
    if (!sessionToken || sessionToken.length > 128) return null;
    const userId = await opts.systemRepo.findSessionUser(sha256Hex(sessionToken), now());
    return userId ? unsafeCreateUserScope(userId) : null;
  };

  const guestState = async (scope: UserScope): Promise<GuestState> => {
    const p = await getProfile(scope, opts.appDb);
    if (!p || p.loginIdentifier !== null) return { guest: false, messagesLeft: null };
    const sent = await countSentMessages(scope, opts.appDb);
    return { guest: true, messagesLeft: Math.max(0, (trial?.messageLimit ?? 0) - sent) };
  };

  const newSession = () => {
    const token = randomToken();
    const expiresAt = new Date(now().getTime() + opts.sessionTtlDays * 86_400_000);
    return { token, record: { idHash: sha256Hex(token), expiresAt } };
  };

  return {
    guestMessageLimit: trial?.messageLimit ?? null,
    signupCodeRequired: opts.registrationMode === 'invite',
    guestState,

    async startGuest(dataNoticeVersion, clientIp, currentToken) {
      if (!trial) return fail('guest_off');
      if (currentToken && (await authenticate(currentToken))) return { ok: true, value: null };
      if (guestPerIp.isLimited(clientIp)) return fail('rate_limited');
      guestPerIp.hit(clientIp);
      const session = newSession();
      const at = now();
      const r = await opts.systemRepo.createGuest(
        session.record,
        at,
        shanghaiWindows(at).dayStart,
        trial.dailyCap,
        dataNoticeVersion,
      );
      if (r.kind !== 'ok') return fail('guest_off');
      return { ok: true, value: { token: session.token, expiresAt: session.record.expiresAt } };
    },

    async startDemo(currentToken) {
      const user = await opts.systemRepo.findLoginUser(DEMO_LOGIN_IDENTIFIER);
      if (!user) return fail('demo_off');
      const current = currentToken ? await authenticate(currentToken) : null;
      if (current?.userId === user.id) return { ok: true, value: null };
      const session = newSession();
      await opts.systemRepo.createSession(user.id, session.record);
      return { ok: true, value: { token: session.token, expiresAt: session.record.expiresAt } };
    },

    async register(input, clientIp, currentToken) {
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
      // A guest signing up keeps their row and data (ADR 0038).
      const current = currentToken ? await authenticate(currentToken) : null;
      const upgradeUserId = current && (await guestState(current)).guest ? current.userId : null;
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
        {
          upgradeUserId,
          accountCap: opts.registrationMode === 'open' ? (opts.accountCap ?? null) : null,
        },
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

    authenticate,

    async logout(scope, sessionToken) {
      await deleteSession(scope, opts.appDb, sha256Hex(sessionToken));
    },

    async me(scope) {
      const p = await getProfile(scope, opts.appDb);
      if (!p) return null;
      const g = await guestState(scope);
      return {
        id: p.id,
        displayName: p.displayName,
        loginIdentifier: p.loginIdentifier,
        identifierKind: p.identifierKind,
        identifierVerified: p.identifierVerifiedAt !== null,
        guest: g.guest,
        guestMessagesLeft: g.messagesLeft,
        demo: p.loginIdentifier === DEMO_LOGIN_IDENTIFIER,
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

/**
 * Deletes guests who never signed up, older than `ttlDays` (ADR 0038), with their uploaded files.
 * Run daily by the worker. Returns how many guests were deleted.
 */
export async function purgeOldGuests(
  repo: IdentitySystemRepo,
  storage: Storage,
  ttlDays: number,
  now: Date = new Date(),
): Promise<number> {
  const r = await repo.purgeGuests(new Date(now.getTime() - ttlDays * 86_400_000));
  for (const key of r.storageKeys) {
    try {
      await storage.delete(key);
    } catch {
      // A file left on disk is unreachable without its row; counted nowhere, harmless.
    }
  }
  return r.users;
}
