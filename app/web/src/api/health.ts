import { type HealthResponse, healthResponseSchema } from '@pa/domain';

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const res = await fetch('/api/healthz', signal ? { signal } : {});
  // 503 也带有结构化响应体，同样按 schema 校验。
  return healthResponseSchema.parse(await res.json());
}
