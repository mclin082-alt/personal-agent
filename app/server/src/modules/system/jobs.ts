import type { Db } from '../../platform/db.ts';
import type { Jobs } from '../../platform/jobs.ts';
import { WORKER_HEARTBEAT_NAME } from './health.ts';
import { recordHeartbeat } from './repo.ts';

export const HEARTBEAT_QUEUE = 'system-heartbeat';

export async function handleHeartbeat(db: Db, now: Date = new Date()): Promise<void> {
  await recordHeartbeat(db, WORKER_HEARTBEAT_NAME, now);
}

/** 注册心跳 job：每分钟一次，启动时立即一次。 */
export async function registerSystemJobs(jobs: Jobs, db: Db): Promise<void> {
  await jobs.createQueue(HEARTBEAT_QUEUE);
  await jobs.work(HEARTBEAT_QUEUE, async () => {
    await handleHeartbeat(db);
  });
  await jobs.schedule(HEARTBEAT_QUEUE, '* * * * *');
  await jobs.send(HEARTBEAT_QUEUE, {});
}
