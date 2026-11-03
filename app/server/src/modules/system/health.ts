import type { HealthResponse } from '@pa/domain';
import type { Db } from '../../platform/db.ts';
import { lastHeartbeat, pingDb } from './repo.ts';

export const WORKER_HEARTBEAT_NAME = 'worker';

export function workerStatus(
  lastBeatAt: Date | null,
  now: Date,
  staleAfterSeconds: number,
): HealthResponse['worker']['status'] {
  if (!lastBeatAt) return 'missing';
  return now.getTime() - lastBeatAt.getTime() > staleAfterSeconds * 1000 ? 'stale' : 'ok';
}

export async function getHealth(db: Db, now: Date, staleAfterSeconds: number): Promise<HealthResponse> {
  if (!(await pingDb(db))) {
    return { status: 'degraded', db: 'down', worker: { status: 'missing', lastBeatAt: null } };
  }
  const beat = await lastHeartbeat(db, WORKER_HEARTBEAT_NAME);
  const worker = workerStatus(beat, now, staleAfterSeconds);
  return {
    status: worker === 'ok' ? 'ok' : 'degraded',
    db: 'ok',
    worker: { status: worker, lastBeatAt: beat ? beat.toISOString() : null },
  };
}
