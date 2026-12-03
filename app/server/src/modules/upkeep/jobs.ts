import type { Jobs } from '../../platform/jobs.ts';
import type { Upkeep } from './service.ts';

export const UPKEEP_TICK_QUEUE = 'memory-upkeep-tick';

/** ADR 0046: every 10 minutes, a pass for each listed person whose conversation went quiet. */
export async function registerUpkeepJobs(jobs: Jobs, upkeep: Upkeep): Promise<void> {
  await jobs.createQueue(UPKEEP_TICK_QUEUE);
  await jobs.work(UPKEEP_TICK_QUEUE, async () => {
    await upkeep.tick();
  });
  await jobs.schedule(UPKEEP_TICK_QUEUE, '*/10 * * * *');
}
