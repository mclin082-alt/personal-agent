import { type HealthResponse, healthResponseSchema } from '@pa/domain';

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const res = await fetch('/api/healthz', signal ? { signal } : {});
  // A 503 also carries a structured body, so validate it against the schema too.
  return healthResponseSchema.parse(await res.json());
}
