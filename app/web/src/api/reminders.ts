import type { ReminderSettings, RemindersState, TaskView } from '@pa/domain';

/** Reminders by Web Push (ADR 0035). */

async function call<T>(method: string, url: string, body?: object): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(String(res.status));
  return (res.status === 204 ? null : await res.json()) as T;
}

export const fetchReminders = () => call<RemindersState>('GET', '/api/reminders');
export const putReminderSettings = (s: ReminderSettings) =>
  call<RemindersState>('PUT', '/api/reminders/settings', s);
export const removeDevice = (id: string) => call<RemindersState>('DELETE', `/api/reminders/devices/${id}`);
export const sendTestReminder = () => call<{ sent: number; failed: number }>('POST', '/api/reminders/test');
export const reportOpened = (id: string) => call<null>('POST', `/api/reminders/${id}/opened`);
export const putTaskAlert = (taskId: string, alertMinutes: number | null, alertOff: boolean) =>
  call<TaskView>('PUT', `/api/tasks/${taskId}/alert`, { alertMinutes, alertOff });

/** Where the student is, for the home-screen guide (design: five states). */
export type DeviceState =
  | 'in_app_browser'
  | 'safari_not_installed'
  | 'not_allowed'
  | 'denied'
  | 'ready'
  | 'unsupported';

const ua = () => navigator.userAgent;
export const isIos = () =>
  /iPhone|iPad|iPod/.test(ua()) || (/Macintosh/.test(ua()) && navigator.maxTouchPoints > 1);
const inAppBrowser = () => /MicroMessenger|xhsdiscover|Weibo|QQ\/|DingTalk|Lark|Feishu/i.test(ua());

export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function iosVersion(): number | null {
  const m = ua().match(/OS (\d+)_(\d+)/);
  return m ? Number(m[1]) + Number(m[2]) / 100 : null;
}

export function deviceState(): DeviceState {
  if (inAppBrowser()) return 'in_app_browser';
  if (!isIos()) return 'unsupported';
  const v = iosVersion();
  if (v !== null && v < 16.04) return 'unsupported';
  if (!isStandalone()) return 'safari_not_installed';
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window))
    return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'default') return 'not_allowed';
  return 'ready';
}

/** e.g. "iPhone · iOS 18.1", shown in the device list. */
export function deviceLabel(): string {
  const kind =
    /iPad/.test(ua()) || (/Macintosh/.test(ua()) && navigator.maxTouchPoints > 1) ? 'iPad' : 'iPhone';
  const m = ua().match(/OS (\d+)_(\d+)/);
  return m ? `${kind} · iOS ${m[1]}.${m[2]}` : kind;
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** This device's subscription, if the browser has one. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Asks iOS for permission (must start from a tap) and registers this device. */
export async function turnOn(publicKey: string): Promise<RemindersState> {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('denied');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  const subscribe = () =>
    reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  sub ??= await subscribe();
  try {
    return await call<RemindersState>('POST', '/api/reminders/subscribe', {
      subscription: sub.toJSON(),
      label: deviceLabel(),
    });
  } catch {
    // An old subscription may belong to another key: renew it once.
    await sub.unsubscribe();
    sub = await subscribe();
    return call<RemindersState>('POST', '/api/reminders/subscribe', {
      subscription: sub.toJSON(),
      label: deviceLabel(),
    });
  }
}

/** This device stops receiving reminders (the switch, and before logout: RR-16). */
export async function turnOff(): Promise<RemindersState | null> {
  const sub = await currentSubscription();
  if (!sub) return null;
  const state = await call<RemindersState>('POST', '/api/reminders/unsubscribe', { endpoint: sub.endpoint });
  await sub.unsubscribe().catch(() => undefined);
  return state;
}
