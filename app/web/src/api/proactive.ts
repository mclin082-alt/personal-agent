import type { ProactiveSettings, ProactiveState } from '@pa/domain';

/** The proactive loop (ADR 0041): Settings → 主动找你 and the chat's 「有用 · 没用」. */

async function call<T>(method: string, url: string, body?: object): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(String(res.status));
  return (res.status === 204 ? null : await res.json()) as T;
}

export const fetchProactive = () => call<ProactiveState>('GET', '/api/proactive');
export const putProactiveSettings = (s: ProactiveSettings) =>
  call<ProactiveState>('PUT', '/api/proactive/settings', s);
export const startLook = () => call<{ queued: boolean }>('POST', '/api/proactive/look');
export const reportProactiveOpened = (runId: string) =>
  call<null>('POST', `/api/proactive/runs/${runId}/opened`);
export const sendProactiveFeedback = (runId: string, feedback: 'useful' | 'not_useful') =>
  call<null>('POST', `/api/proactive/runs/${runId}/feedback`, { feedback });
