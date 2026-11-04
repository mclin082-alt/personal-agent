import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { migrateOnce } from '../../../test/db.ts';
import { buildApp } from '../../app.ts';
import { systemHeartbeats } from '../../db/schema.ts';
import { createDatabase, type Database } from '../../platform/db.ts';
import { startJobs } from '../../platform/jobs.ts';
import { handleHeartbeat, registerSystemJobs, workerStatus } from './index.ts';

const config = { LOG_LEVEL: 'silent', WORKER_STALE_AFTER_SECONDS: 180 } as const;

describe('workerStatus', () => {
  const now = new Date('2026-11-03T12:00:00Z');
  it('reports missing, ok and stale', () => {
    expect(workerStatus(null, now, 180)).toBe('missing');
    expect(workerStatus(new Date('2026-11-03T11:59:00Z'), now, 180)).toBe('ok');
    expect(workerStatus(new Date('2026-11-03T11:56:00Z'), now, 180)).toBe('stale');
  });
});

describe('GET /api/healthz', () => {
  let database: Database;

  beforeAll(async () => {
    database = createDatabase(await migrateOnce());
  });
  beforeEach(async () => {
    await database.db.delete(systemHeartbeats);
  });
  afterAll(async () => {
    await database.close();
  });

  it('returns 200 with db ok and worker missing before any heartbeat', async () => {
    const app = await buildApp({ config, db: database.db });
    const res = await app.inject({ method: 'GET', url: '/api/healthz' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      status: 'degraded',
      db: 'ok',
      worker: { status: 'missing', lastBeatAt: null },
    });
    await app.close();
  });

  it('reports worker ok after a heartbeat', async () => {
    const beat = new Date('2026-11-03T12:00:00.000Z');
    await handleHeartbeat(database.db, beat);
    const app = await buildApp({ config, db: database.db, now: () => new Date('2026-11-03T12:01:00Z') });
    const res = await app.inject({ method: 'GET', url: '/api/healthz' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      status: 'ok',
      db: 'ok',
      worker: { status: 'ok', lastBeatAt: beat.toISOString() },
    });
    await app.close();
  });

  it('returns 503 when the database is unreachable', async () => {
    const broken = createDatabase('postgres://nobody:nothing@127.0.0.1:1/none');
    const app = await buildApp({ config, db: broken.db });
    const res = await app.inject({ method: 'GET', url: '/api/healthz' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ status: 'degraded', db: 'down' });
    await app.close();
    await broken.close();
  });
});

describe('worker heartbeat job', () => {
  it('processes the heartbeat job through the queue and records it', async () => {
    const url = await migrateOnce();
    const database = createDatabase(url);
    await database.db.delete(systemHeartbeats);
    const jobs = await startJobs(url);
    try {
      await registerSystemJobs(jobs, database.db);
      const deadline = Date.now() + 15_000;
      let rows: unknown[] = [];
      while (Date.now() < deadline) {
        rows = await database.db.select().from(systemHeartbeats);
        if (rows.length > 0) break;
        await new Promise((r) => setTimeout(r, 250));
      }
      expect(rows).toHaveLength(1);
    } finally {
      await jobs.stop({ graceful: false, timeout: 1_000 });
      await database.close();
    }
  });
});
