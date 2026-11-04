import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  testConfig as config,
  migrateOnce,
  openTestDatabases,
  type TestDatabases,
} from '../../../test/db.ts';
import { buildApp } from '../../app.ts';
import { systemHeartbeats } from '../../db/schema.ts';
import { createAppDatabase, createDatabase } from '../../platform/db.ts';
import { startJobs } from '../../platform/jobs.ts';
import { handleHeartbeat, registerSystemJobs, workerStatus } from './index.ts';

describe('workerStatus', () => {
  const now = new Date('2026-11-03T12:00:00Z');
  it('reports missing, ok and stale', () => {
    expect(workerStatus(null, now, 180)).toBe('missing');
    expect(workerStatus(new Date('2026-11-03T11:59:00Z'), now, 180)).toBe('ok');
    expect(workerStatus(new Date('2026-11-03T11:56:00Z'), now, 180)).toBe('stale');
  });
});

describe('GET /api/healthz', () => {
  let dbs: TestDatabases;

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await dbs.owner.db.delete(systemHeartbeats);
  });
  afterAll(async () => {
    await dbs.close();
  });

  it('returns 200 with db ok and worker missing before any heartbeat', async () => {
    const app = await buildApp({ config, db: dbs.app.db, systemDb: dbs.system.db });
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
    await handleHeartbeat(dbs.app.db, beat);
    const app = await buildApp({
      config,
      db: dbs.app.db,
      systemDb: dbs.system.db,
      now: () => new Date('2026-11-03T12:01:00Z'),
    });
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
    const broken = createAppDatabase('postgres://nobody:nothing@127.0.0.1:1/none');
    const app = await buildApp({ config, db: broken.db, systemDb: dbs.system.db });
    const res = await app.inject({ method: 'GET', url: '/api/healthz' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ status: 'degraded', db: 'down' });
    await app.close();
    await broken.close();
  });
});

describe('worker heartbeat job', () => {
  it('processes the heartbeat job through the queue and records it', async () => {
    const urls = await migrateOnce();
    const owner = createDatabase(urls.owner);
    const database = createAppDatabase(urls.app);
    await owner.db.delete(systemHeartbeats);
    const jobs = await startJobs(urls.owner);
    try {
      await registerSystemJobs(jobs, database.db);
      const deadline = Date.now() + 15_000;
      let rows: unknown[] = [];
      while (Date.now() < deadline) {
        rows = await owner.db.select().from(systemHeartbeats);
        if (rows.length > 0) break;
        await new Promise((r) => setTimeout(r, 250));
      }
      expect(rows).toHaveLength(1);
    } finally {
      await jobs.stop({ graceful: false, timeout: 1_000 });
      await database.close();
      await owner.close();
    }
  });
});
