import type { Db } from '../../platform/db.ts';
import type { Jobs } from '../../platform/jobs.ts';
import { WORKER_HEARTBEAT_NAME } from './health.ts';
import { recordHeartbeat } from './repo.ts';

export const HEARTBEAT_QUEUE = 'system-heartbeat';

export async function handleHeartbeat(db: Db, now: Date = new Date()): Promise<void> {
  await recordHeartbeat(db, WORKER_HEARTBEAT_NAME, now);
}

/** Registers the heartbeat job: once a minute, and once immediately at startup. */
export async function registerSystemJobs(jobs: Jobs, db: Db): Promise<void> {
  await jobs.createQueue(HEARTBEAT_QUEUE);
  await jobs.work(HEARTBEAT_QUEUE, async () => {
    await handleHeartbeat(db);
  });
  await jobs.schedule(HEARTBEAT_QUEUE, '* * * * *');
  await jobs.send(HEARTBEAT_QUEUE, {});
}
