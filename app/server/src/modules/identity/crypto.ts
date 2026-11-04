import { createHash, randomBytes, randomInt } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

// Algorithm.Argon2id; the library exports it as an ambient const enum, so use its value.
const ARGON2ID = 2;

/** argon2id with the library defaults (m=19456 KiB, t=2, p=1; OWASP minimum). ADR 0013. */
export async function hashPassword(password: string): Promise<string> {
  return hash(password, { algorithm: ARGON2ID });
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

/** A valid hash of a random password, verified against when the login name does not exist so timing does not reveal it. */
let dummyHash: Promise<string> | null = null;
export function dummyPasswordHash(): Promise<string> {
  dummyHash ??= hashPassword(randomBytes(16).toString('hex'));
  return dummyHash;
}

/** 256-bit random token for session cookies and reset links. */
export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Tokens and invite codes are high-entropy, so a fast hash is enough; only the hash is stored. */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

// Crockford base32 without I, L, O, U: easy to read aloud and type on a phone.
const INVITE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const INVITE_LENGTH = 12; // 60 bits

/** Display form XXXX-XXXX-XXXX. */
export function generateInviteCode(): string {
  let code = '';
  for (let i = 0; i < INVITE_LENGTH; i++) code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}`;
}

/** Uppercase, drop separators, map look-alike letters, so a hand-typed code still matches. */
export function normalizeInviteCode(raw: string): string {
  return raw.toUpperCase().replace(/[\s-]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
}

export function inviteCodeHash(raw: string): string {
  return sha256Hex(normalizeInviteCode(raw));
}
