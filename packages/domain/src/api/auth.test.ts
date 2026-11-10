import { describe, expect, it } from 'vitest';
import { DATA_NOTICE_VERSION, normalizeLoginIdentifier, registerRequestSchema } from './auth.ts';

describe('normalizeLoginIdentifier', () => {
  it('normalizes phone numbers', () => {
    for (const raw of [
      '13812345678',
      ' 138 1234 5678 ',
      '+86 138-1234-5678',
      '+8613812345678',
      '008613812345678',
    ]) {
      expect(normalizeLoginIdentifier(raw)).toEqual({ kind: 'phone', value: '13812345678' });
    }
  });

  it('rejects invalid phone numbers', () => {
    for (const raw of ['', '1381234567', '138123456789', '23812345678', '12812345678', 'abc']) {
      expect(normalizeLoginIdentifier(raw)).toBeNull();
    }
  });

  it('lowercases and trims emails', () => {
    expect(normalizeLoginIdentifier('  Student@PKU.edu.CN ')).toEqual({
      kind: 'email',
      value: 'student@pku.edu.cn',
    });
  });

  it('rejects invalid emails', () => {
    for (const raw of ['@x.cn', 'a@b', 'a b@c.cn', `${'a'.repeat(250)}@x.cn`]) {
      expect(normalizeLoginIdentifier(raw)).toBeNull();
    }
  });
});

describe('registerRequestSchema', () => {
  it('enforces password length', () => {
    const base = { loginIdentifier: '13812345678', inviteCode: 'X', dataNoticeVersion: DATA_NOTICE_VERSION };
    expect(registerRequestSchema.safeParse({ ...base, password: 'short' }).success).toBe(false);
    expect(registerRequestSchema.safeParse({ ...base, password: 'a'.repeat(129) }).success).toBe(false);
    expect(registerRequestSchema.safeParse({ ...base, password: 'long enough' }).success).toBe(true);
  });
});
