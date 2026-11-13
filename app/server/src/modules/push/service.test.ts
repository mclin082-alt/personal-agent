import { describe, expect, it, vi } from 'vitest';
import webpush from 'web-push';
import { createPush, isGoneStatus, isPushEndpoint, vapidKeys } from './service.ts';

describe('push', () => {
  it('RR-14 accepts only known push services over https', () => {
    expect(isPushEndpoint('https://web.push.apple.com/QGuQyavXutnMfz')).toBe(true);
    expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/x')).toBe(true);
    expect(isPushEndpoint('https://evil.example.com/x')).toBe(false);
    expect(isPushEndpoint('http://web.push.apple.com/x')).toBe(false);
    expect(isPushEndpoint('https://web.push.apple.com.evil.com/x')).toBe(false);
    expect(isPushEndpoint('not a url')).toBe(false);
  });

  it('derives the same public key as the library from the private key', () => {
    const pair = webpush.generateVAPIDKeys();
    expect(vapidKeys(pair.privateKey, 'https://example.org').publicKey).toBe(pair.publicKey);
  });

  it('is off without keys, and passes sends through with them', async () => {
    expect(createPush(null)).toEqual({ publicKey: null, send: null });
    const send = vi.fn().mockResolvedValue({ statusCode: 201 });
    const p = createPush({ publicKey: 'pub', privateKey: 'priv', subject: 'https://example.org' }, send);
    expect(p.publicKey).toBe('pub');
    await p.send?.({ endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'a', auth: 'b' } }, '{}', {
      ttlSeconds: 60,
    });
    expect(send).toHaveBeenCalledOnce();
  });

  it('404 and 410 mean the device is gone', () => {
    expect(isGoneStatus(410)).toBe(true);
    expect(isGoneStatus(404)).toBe(true);
    expect(isGoneStatus(500)).toBe(false);
    expect(isGoneStatus(null)).toBe(false);
  });
});
