import { createECDH } from 'node:crypto';
import webpush from 'web-push';
import { z } from 'zod';

/**
 * Web Push delivery test (experiment RM01 part C, reactivated 2026-11-13). A student turns on
 * notifications on the home-screen app and asks for one test notification after a short delay; we
 * keep the subscription in memory only, send once, and remember the outcome so the page can show
 * when the server sent it and what the push service answered. No reminders, no table: if the test
 * passes, real reminders get their own ADR, table and RLS policy.
 */

/** Push services we are willing to POST to. Anything else would let a student make us call any URL. */
const PUSH_HOSTS = [
  /^web\.push\.apple\.com$/,
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^[a-z0-9-]+\.notify\.windows\.com$/,
];

export const TEST_DELAYS_SECONDS = [10, 60, 300] as const;

export const pushSubscriptionSchema = z.object({
  endpoint: z
    .url({ protocol: /^https$/ })
    .max(2048)
    .refine((u) => PUSH_HOSTS.some((h) => h.test(new URL(u).hostname)), 'unknown push service'),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

export const pushTestRequestSchema = z.object({
  subscription: pushSubscriptionSchema,
  delaySeconds: z.union(TEST_DELAYS_SECONDS.map((d) => z.literal(d))),
});

export interface PushTestState {
  readonly state: 'pending' | 'sent' | 'failed';
  readonly service: string;
  readonly requestedAt: string;
  readonly dueAt: string;
  readonly sentAt: string | null;
  /** HTTP status from the push service (201 = accepted). */
  readonly status: number | null;
  readonly error: string | null;
}

export type PushSend = (sub: PushSubscriptionInput, payload: string) => Promise<{ statusCode: number }>;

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

export interface PushTest {
  /** Null when VAPID keys are not configured: the feature is off. */
  readonly publicKey: string | null;
  schedule(userId: string, sub: PushSubscriptionInput, delaySeconds: number): 'ok' | 'off' | 'busy';
  last(userId: string): PushTestState | null;
  close(): void;
}

export const TEST_PAYLOAD = JSON.stringify({
  title: '提醒测试',
  body: '看到这条，说明手机能收到我们的提醒。',
  url: '/settings',
});

export function createPushTest(deps: {
  readonly vapid: VapidKeys | null;
  readonly log: { info(o: object, m: string): void; warn(o: object, m: string): void };
  readonly send?: PushSend;
  readonly now?: () => Date;
}): PushTest {
  const now = deps.now ?? (() => new Date());
  const vapid = deps.vapid;
  const send: PushSend | null =
    deps.send ??
    (vapid
      ? (sub, payload) =>
          webpush.sendNotification(sub, payload, {
            vapidDetails: vapid,
            TTL: 600,
            urgency: 'high',
            timeout: 15_000,
          })
      : null);
  const results = new Map<string, PushTestState>();
  const timers = new Set<NodeJS.Timeout>();

  return {
    publicKey: vapid?.publicKey ?? null,
    schedule(userId, sub, delaySeconds) {
      if (!send) return 'off';
      if (results.get(userId)?.state === 'pending') return 'busy';
      const requested = now();
      const base = {
        service: new URL(sub.endpoint).hostname,
        requestedAt: requested.toISOString(),
        dueAt: new Date(requested.getTime() + delaySeconds * 1000).toISOString(),
      };
      results.set(userId, { ...base, state: 'pending', sentAt: null, status: null, error: null });
      const timer = setTimeout(async () => {
        timers.delete(timer);
        const sentAt = now().toISOString();
        try {
          const res = await send(sub, TEST_PAYLOAD);
          results.set(userId, { ...base, state: 'sent', sentAt, status: res.statusCode, error: null });
          deps.log.info({ userId, service: base.service, status: res.statusCode }, 'push test sent');
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode ?? null;
          const error = String((e as { body?: string }).body || (e as Error).message || e).slice(0, 300);
          results.set(userId, { ...base, state: 'failed', sentAt, status, error });
          deps.log.warn({ userId, service: base.service, status, error }, 'push test failed');
        }
      }, delaySeconds * 1000);
      timers.add(timer);
      return 'ok';
    },
    last: (userId) => results.get(userId) ?? null,
    close() {
      for (const t of timers) clearTimeout(t);
      timers.clear();
    },
  };
}
