import { z } from 'zod';
import type { Jobs } from '../../platform/jobs.ts';
import { scopeForTrustedJob } from '../identity/index.ts';
import { AGENT_STEP_QUEUE, type Agent } from './runtime.ts';

/** Job payloads carry ids only, never message text. */
const payloadSchema = z.object({ userId: z.uuid(), runId: z.uuid() });

export async function handleAgentStepJob(agent: Agent, data: unknown): Promise<void> {
  const p = payloadSchema.parse(data);
  await agent.step(scopeForTrustedJob(p.userId), p.runId);
}

export async function registerAgentJobs(jobs: Jobs, agent: Agent): Promise<void> {
  await jobs.createQueue(AGENT_STEP_QUEUE, { retryLimit: 2, retryDelay: 5 });
  await jobs.work<{ userId: string; runId: string }>(AGENT_STEP_QUEUE, async (batch) => {
    for (const job of batch) await handleAgentStepJob(agent, job.data);
  });
}
