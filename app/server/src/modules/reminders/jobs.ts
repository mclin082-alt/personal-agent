import type { Jobs } from '../../platform/jobs.ts';
import type { Reminders } from './service.ts';

export const REMINDERS_QUEUE = 'reminders-tick';

/** Once a minute (ADR 0035). pg-boss runs one scheduled job per minute across workers. */
export async function registerReminderJobs(jobs: Jobs, reminders: Reminders): Promise<void> {
  await jobs.createQueue(REMINDERS_QUEUE);
  await jobs.work(REMINDERS_QUEUE, async () => {
    await reminders.tick();
  });
  await jobs.schedule(REMINDERS_QUEUE, '* * * * *');
}
