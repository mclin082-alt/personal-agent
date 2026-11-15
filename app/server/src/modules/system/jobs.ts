import type { Db } from '../../platform/db.ts';
import type { Jobs } from '../../platform/jobs.ts';
import { WORKER_HEARTBEAT_NAME } from './health.ts';
import { recordHeartbeat } from './repo.ts';

export const HEARTBEAT_QUEUE = 'system-heartbeat';

export async function handleHeartbeat(db: Db, now: Date = new Date()): Promise<void> {
  await recordHeartbeat(db, WORKER_HEARTBEAT_NAME, now);
}

export const GUEST_PURGE_QUEUE = 'system-guest-purge';

/** Daily at 04:10 Asia/Shanghai (20:10 UTC): deletes guests who never signed up (ADR 0038). */
export async function registerGuestPurgeJob(
  jobs: Jobs,
  purge: () => Promise<number>,
  log: { info: (o: object, m: string) => void },
): Promise<void> {
  await jobs.createQueue(GUEST_PURGE_QUEUE);
  await jobs.work(GUEST_PURGE_QUEUE, async () => {
    const n = await purge();
    if (n > 0) log.info({ guests: n }, 'old guests deleted');
  });
  await jobs.schedule(GUEST_PURGE_QUEUE, '10 20 * * *');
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
