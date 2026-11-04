import { z } from 'zod';
import type { Jobs } from '../../platform/jobs.ts';
import { scopeForTrustedJob } from '../identity/index.ts';
import { UNDERSTANDING_QUEUE } from '../inbox/index.ts';
import type { Understanding } from './service.ts';

const payloadSchema = z.object({ userId: z.uuid(), messageId: z.uuid() });

export async function handleUnderstandingJob(understanding: Understanding, data: unknown): Promise<void> {
  const p = payloadSchema.parse(data);
  await understanding.process(scopeForTrustedJob(p.userId), p.messageId);
}

export async function registerUnderstandingJobs(jobs: Jobs, understanding: Understanding): Promise<void> {
  await jobs.createQueue(UNDERSTANDING_QUEUE, { retryLimit: 2, retryDelay: 10 });
  await jobs.work<{ userId: string; messageId: string }>(UNDERSTANDING_QUEUE, async (batch) => {
    for (const job of batch) await handleUnderstandingJob(understanding, job.data);
  });
}
