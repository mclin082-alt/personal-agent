import { z } from 'zod';
import type { Jobs } from '../../platform/jobs.ts';
import { scopeForTrustedJob } from '../identity/index.ts';
import { PROACTIVE_LOOK_QUEUE, type Proactive } from './service.ts';

export const PROACTIVE_TICK_QUEUE = 'proactive-tick';

/** Job payloads carry ids only. */
const lookPayload = z.object({ userId: z.uuid(), runId: z.uuid() });

export async function handleProactiveLookJob(proactive: Proactive, data: unknown): Promise<void> {
  const p = lookPayload.parse(data);
  await proactive.runQueued(scopeForTrustedJob(p.userId), p.runId);
}

/**
 * ADR 0041: every 5 minutes, the due looks of the students on `PROACTIVE_USER_IDS` (an empty list
 * does nothing); and the manual looks students start in Settings. A look is never retried: its
 * slot is claimed once, and a failure is its decision row.
 */
export async function registerProactiveJobs(jobs: Jobs, proactive: Proactive): Promise<void> {
  await jobs.createQueue(PROACTIVE_TICK_QUEUE);
  await jobs.work(PROACTIVE_TICK_QUEUE, async () => {
    await proactive.tick();
  });
  await jobs.schedule(PROACTIVE_TICK_QUEUE, '*/5 * * * *');
  await jobs.createQueue(PROACTIVE_LOOK_QUEUE, { retryLimit: 0 });
  await jobs.work<{ userId: string; runId: string }>(PROACTIVE_LOOK_QUEUE, async (batch) => {
    for (const job of batch) await handleProactiveLookJob(proactive, job.data);
  });
}
