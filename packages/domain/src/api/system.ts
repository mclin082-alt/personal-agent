import { z } from 'zod';

export const workerHealthSchema = z.object({
  status: z.enum(['ok', 'stale', 'missing']),
  lastBeatAt: z.iso.datetime().nullable(),
});

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  db: z.enum(['ok', 'down']),
  worker: workerHealthSchema,
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
