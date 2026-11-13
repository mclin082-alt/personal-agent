import { createECDH } from 'node:crypto';
import webpush from 'web-push';

/**
 * Web Push sending (ADR 0035; first built as the RM01 part C test). Knows nothing about tasks:
 * the reminders module decides what to send and to whom.
 */

/** Push services we are willing to POST to. Anything else would let a student make us call any URL. */
const PUSH_HOSTS = [
  /^web\.push\.apple\.com$/,
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^[a-z0-9-]+\.notify\.windows\.com$/,
];

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}

export interface PushTarget {
  readonly endpoint: string;
  readonly keys: { readonly p256dh: string; readonly auth: string };
}

export interface PushPayload {
  readonly title: string;
  readonly body: string;
  /** Opened when the notification is tapped; same origin. */
  readonly url: string;
  /** Same tag replaces an older notification on the device. */
  readonly tag?: string;
}

export interface SendOptions {
  /** Seconds the push service may hold it while the device is offline. */
  readonly ttlSeconds: number;
}

/** Resolves with the push service's HTTP status; rejects with `statusCode` on refusal. */
export type PushSend = (to: PushTarget, payload: string, o: SendOptions) => Promise<{ statusCode: number }>;

export interface VapidKeys {
  readonly publicKey: string;
  readonly privateKey: string;
  /** `mailto:` or an https URL; Apple requires one. */
  readonly subject: string;
}

/** The key pair from the private key alone (P-256), so the host keeps one secret. */
export function vapidKeys(privateKey: string, subject: string): VapidKeys {
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(Buffer.from(privateKey, 'base64url'));
  return { publicKey: ecdh.getPublicKey().toString('base64url'), privateKey, subject };
}

export interface Push {
  /** Null when VAPID keys are not configured: reminders are off. */
  readonly publicKey: string | null;
  /** Null when off. */
  readonly send: PushSend | null;
}

export function createPush(vapid: VapidKeys | null, send?: PushSend): Push {
  if (!vapid) return { publicKey: null, send: send ?? null };
  return {
    publicKey: vapid.publicKey,
    send:
      send ??
      ((to, payload, o) =>
        webpush.sendNotification(to, payload, {
          vapidDetails: vapid,
          TTL: Math.max(60, Math.round(o.ttlSeconds)),
          urgency: 'high',
          timeout: 15_000,
        })),
  };
}

/** The device is gone (app removed, permission withdrawn): stop sending to it. */
export function isGoneStatus(status: number | null): boolean {
  return status === 404 || status === 410;
}
