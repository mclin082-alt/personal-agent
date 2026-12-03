import { z } from 'zod';

/**
 * Login identifier (ADR 0013): a mainland phone number or an email, unverified in the first release.
 * Normalization is shared by the server and the web app so both agree on what is "the same" login name.
 */
export interface LoginIdentifier {
  readonly kind: 'phone' | 'email';
  readonly value: string;
}

const PHONE_RE = /^1[3-9]\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Phone: strip spaces, dashes, brackets and a +86 / 0086 prefix. Email: trim and lowercase. */
export function normalizeLoginIdentifier(raw: string): LoginIdentifier | null {
  const trimmed = raw.trim();
  if (trimmed.includes('@')) {
    const value = trimmed.toLowerCase();
    return value.length <= 254 && EMAIL_RE.test(value) ? { kind: 'email', value } : null;
  }
  let digits = trimmed.replace(/[\s\-()]/g, '');
  if (digits.startsWith('+86')) digits = digits.slice(3);
  else if (digits.startsWith('0086')) digits = digits.slice(4);
  return PHONE_RE.test(digits) ? { kind: 'phone', value: digits } : null;
}

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

const password = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);
const loginIdentifier = z.string().min(1).max(254);

/**
 * Version of the data notice shown on the sign-up form (ADR 0029). Bump it when the notice text
 * changes; the server stores the version each account accepted.
 */
export const DATA_NOTICE_VERSION = '2026-11-14';

export const registerRequestSchema = z.object({
  /**
   * Required when registration mode is `invite`; ignored when `open`. Either a single-use invite
   * code or a shared sign-up code with a cap (ADR 0029).
   */
  inviteCode: z.string().max(64).optional(),
  /** The student ticked "I have read the data notice" for this version (ADR 0029). */
  dataNoticeVersion: z.literal(DATA_NOTICE_VERSION),
  loginIdentifier,
  password,
  displayName: z.string().trim().min(1).max(40).optional(),
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

export const loginRequestSchema = z.object({
  loginIdentifier,
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const resetPasswordRequestSchema = z.object({
  token: z.string().min(1).max(128),
  newPassword: password,
});
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;

/** Starts a guest trial (ADR 0038). The visitor accepts the data notice by starting it. */
export const guestRequestSchema = z.object({
  dataNoticeVersion: z.literal(DATA_NOTICE_VERSION),
});
export type GuestRequest = z.infer<typeof guestRequestSchema>;

export const meResponseSchema = z.object({
  id: z.uuid(),
  displayName: z.string().nullable(),
  /** Null for a guest (ADR 0038). */
  loginIdentifier: z.string().nullable(),
  identifierKind: z.enum(['phone', 'email']).nullable(),
  identifierVerified: z.boolean(),
  /** A guest has no login name yet and can send only a few messages (ADR 0038). */
  guest: z.boolean(),
  /** Messages a guest can still send; null for an account. */
  guestMessagesLeft: z.number().int().nonnegative().nullable(),
  /** The shared Today demo account (ADR 0042): the web app shows the demo banner and starters. */
  demo: z.boolean(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

export const authErrorCodes = [
  'invalid_request',
  'identifier_invalid',
  'invite_invalid',
  /** A shared sign-up code that has reached its cap (ADR 0029). */
  'invite_full',
  'identifier_taken',
  'invalid_credentials',
  'reset_invalid',
  'rate_limited',
  'unauthenticated',
  /** A guest has used all trial messages; sign up to continue (ADR 0038). */
  'guest_limit',
  /** The guest trial is off, or today's guest places are taken (ADR 0038). */
  'guest_off',
  /** This needs an account, not a guest trial (notifications, WeChat; ADR 0038). */
  'account_required',
  /** The demo account has not been seeded on this host (ADR 0042). */
  'demo_off',
] as const;
export type AuthErrorCode = (typeof authErrorCodes)[number];

export const errorResponseSchema = z.object({ error: z.enum(authErrorCodes) });
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
