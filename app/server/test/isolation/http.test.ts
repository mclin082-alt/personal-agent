import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDatabases, resetUserData, type TestDatabases } from '../db.ts';
import { buildTestApp, listRoutes, registerUser, type TestUser } from './harness.ts';

/** Routes reachable without a session. Every other route must answer 401 without one. */
const PUBLIC_ROUTES = new Set([
  'GET /api/healthz',
  'GET /api/site',
  'POST /api/auth/register',
  'POST /api/auth/guest',
  // The Today demo door (ADR 0042): signs in as the shared seeded account, 403 until seeded.
  'POST /api/auth/demo',
  'POST /api/auth/login',
  'POST /api/auth/reset',
]);

describe('HTTP two-user isolation', () => {
  let dbs: TestDatabases;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;

  beforeAll(async () => {
    dbs = await openTestDatabases();
    await resetUserData(dbs.owner);
    app = await buildTestApp(dbs);
    a = await registerUser(app, dbs, 'alice');
    b = await registerUser(app, dbs, 'bob');
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('every non-public route rejects requests without a session', async () => {
    const routes = listRoutes(app);
    expect(routes).toEqual(
      expect.arrayContaining([...PUBLIC_ROUTES, 'GET /api/me', 'POST /api/auth/logout']),
    );
    for (const route of routes) {
      if (PUBLIC_ROUTES.has(route)) continue;
      const [method, path] = route.split(' ') as ['GET' | 'POST' | 'PATCH', string];
      const url = path.replace(/:\w+/g, '00000000-0000-4000-8000-000000000000');
      const res = await app.inject({ method, url });
      expect(res.statusCode, route).toBe(401);
      const forged = await app.inject({ method, url, headers: { cookie: 'pa_session=forged-token' } });
      expect(forged.statusCode, `${route} with forged cookie`).toBe(401);
    }
  });

  it('each session sees only its own profile; user ids in query, body or headers are ignored', async () => {
    const meA = await app.inject({ method: 'GET', url: '/api/me', headers: { cookie: a.cookie } });
    const meB = await app.inject({ method: 'GET', url: '/api/me', headers: { cookie: b.cookie } });
    expect(meA.json()).toMatchObject({ id: a.id, loginIdentifier: a.loginIdentifier });
    expect(meB.json()).toMatchObject({ id: b.id, loginIdentifier: b.loginIdentifier });
    const forged = await app.inject({
      method: 'GET',
      url: `/api/me?user_id=${b.id}&userId=${b.id}`,
      headers: { cookie: a.cookie, 'x-user-id': b.id },
    });
    expect(forged.json().id).toBe(a.id);
  });

  it("A logging out does not end B's session", async () => {
    const extra = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { loginIdentifier: a.loginIdentifier, password: a.password },
    });
    const cookieA2 = extra.headers['set-cookie'];
    expect(extra.statusCode).toBe(200);
    const out = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie: String(Array.isArray(cookieA2) ? cookieA2[0] : cookieA2).split(';')[0] ?? '' },
    });
    expect(out.statusCode).toBe(204);
    expect(
      (await app.inject({ method: 'GET', url: '/api/me', headers: { cookie: b.cookie } })).statusCode,
    ).toBe(200);
    expect(
      (await app.inject({ method: 'GET', url: '/api/me', headers: { cookie: a.cookie } })).statusCode,
    ).toBe(200);
  });
});
