import { afterEach, describe, expect, it, vi } from 'vitest';
import webpush from 'web-push';
import { createPushTest, pushTestRequestSchema, TEST_PAYLOAD, vapidKeys } from './service.ts';

const sub = {
  endpoint: 'https://web.push.apple.com/QGuQyavXutnMfz',
  keys: { p256dh: 'BNcRd', auth: 'tBHI' },
};
const log = { info: vi.fn(), warn: vi.fn() };
const vapid = { publicKey: 'pub', privateKey: 'priv', subject: 'https://example.org' };

describe('push test', () => {
  afterEach(() => vi.useRealTimers());

  it('accepts only known push services over https and the offered delays', () => {
    expect(pushTestRequestSchema.safeParse({ subscription: sub, delaySeconds: 60 }).success).toBe(true);
    const bad = (endpoint: string) =>
      pushTestRequestSchema.safeParse({ subscription: { ...sub, endpoint }, delaySeconds: 60 }).success;
    expect(bad('https://evil.example.com/x')).toBe(false);
    expect(bad('http://web.push.apple.com/x')).toBe(false);
    expect(bad('https://web.push.apple.com.evil.com/x')).toBe(false);
    expect(pushTestRequestSchema.safeParse({ subscription: sub, delaySeconds: 7 }).success).toBe(false);
  });

  it('derives the same public key as the library from the private key', () => {
    const pair = webpush.generateVAPIDKeys();
    expect(vapidKeys(pair.privateKey, 'https://example.org').publicKey).toBe(pair.publicKey);
  });

  it('is off without keys', () => {
    const p = createPushTest({ vapid: null, log });
    expect(p.publicKey).toBeNull();
    expect(p.schedule('u1', sub, 10)).toBe('off');
  });

  it('sends once after the delay, records the status, and refuses a second pending test', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-13T10:00:00Z') });
    const send = vi.fn().mockResolvedValue({ statusCode: 201 });
    const p = createPushTest({ vapid, log, send });
    expect(p.schedule('u1', sub, 60)).toBe('ok');
    expect(p.schedule('u1', sub, 60)).toBe('busy');
    expect(p.last('u1')).toMatchObject({ state: 'pending', dueAt: '2026-11-13T10:01:00.000Z' });
    expect(p.last('u2')).toBeNull();
    await vi.advanceTimersByTimeAsync(59_000);
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(send).toHaveBeenCalledWith(sub, TEST_PAYLOAD);
    expect(p.last('u1')).toMatchObject({ state: 'sent', status: 201, service: 'web.push.apple.com' });
    expect(p.schedule('u1', sub, 10)).toBe('ok');
    p.close();
  });

  it('records a refusal from the push service', async () => {
    vi.useFakeTimers();
    const send = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('x'), { statusCode: 403, body: 'BadJwtToken' }));
    const p = createPushTest({ vapid, log, send });
    p.schedule('u1', sub, 10);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(p.last('u1')).toMatchObject({ state: 'failed', status: 403, error: 'BadJwtToken' });
  });
});
