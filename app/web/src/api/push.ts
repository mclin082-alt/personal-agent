/** Web Push test (RM01 part C). The server sends one test notification after a delay. */
export interface PushTestState {
  readonly state: 'pending' | 'sent' | 'failed';
  readonly service: string;
  readonly requestedAt: string;
  readonly dueAt: string;
  readonly sentAt: string | null;
  readonly status: number | null;
  readonly error: string | null;
}

export interface PushTestInfo {
  readonly publicKey: string | null;
  readonly last: PushTestState | null;
}

export async function fetchPushTest(): Promise<PushTestInfo> {
  const res = await fetch('/api/push/test', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('push');
  return (await res.json()) as PushTestInfo;
}

export async function requestPushTest(
  subscription: PushSubscriptionJSON,
  delaySeconds: number,
): Promise<void> {
  const res = await fetch('/api/push/test', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription, delaySeconds }),
  });
  if (res.status === 409) throw new Error('pending');
  if (!res.ok) throw new Error('push');
}
