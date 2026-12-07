import type { Jobs } from '../../platform/jobs.ts';
import type { Dreaming } from './service.ts';

export const DREAMING_TICK_QUEUE = 'memory-dreaming-tick';

/** ADR 0048: 19:40 UTC = 03:40 Asia/Shanghai, before the 04:00 day boundary. */
export async function registerDreamingJobs(jobs: Jobs, dreaming: Dreaming): Promise<void> {
  await jobs.createQueue(DREAMING_TICK_QUEUE);
  await jobs.work(DREAMING_TICK_QUEUE, async () => {
    await dreaming.tick();
  });
  await jobs.schedule(DREAMING_TICK_QUEUE, '40 19 * * *');
}
