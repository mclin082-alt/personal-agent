import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.ts';
import { createIdentitySystemRepo, createInviteCodes } from '../../src/modules/identity/index.ts';
import type { Db } from '../../src/platform/db.ts';
import { type TestDatabases, testConfig } from '../db.ts';

/**
 * Two-user isolation harness (F01). Later steps add their routes and tables; the checks in
 * this folder discover user tables and authenticated routes automatically, so a new table
 * without RLS or a new route without requireUser fails here.
 */
export interface TestUser {
  readonly id: string;
  readonly loginIdentifier: string;
  readonly password: string;
  readonly cookie: string;
}

export async function buildTestApp(
  dbs: TestDatabases,
  overrides: Partial<Parameters<typeof buildApp>[0]> = {},
) {
  return buildApp({ config: testConfig, db: dbs.app.db, systemDb: dbs.system.db, ...overrides });
}

export async function inviteCode(dbs: TestDatabases, days = 14): Promise<string> {
  const [code] = await createInviteCodes(
    createIdentitySystemRepo(dbs.system.db),
    1,
    'test',
    new Date(Date.now() + days * 86_400_000),
  );
  if (!code) throw new Error('no invite code');
  return code;
}

export function sessionCookie(setCookie: string | string[] | undefined): string {
  const header = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  const pair = header?.split(';')[0];
  if (!pair?.startsWith('pa_session=')) throw new Error('no session cookie');
  return pair;
}

let counter = 0;
export async function registerUser(
  app: FastifyInstance,
  dbs: TestDatabases,
  label: string,
): Promise<TestUser> {
  counter += 1;
  const loginIdentifier = `${label}.${counter}@example.edu.cn`;
  const password = `pw-${label}-${counter}-long`;
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { inviteCode: await inviteCode(dbs), loginIdentifier, password, displayName: label },
  });
  if (res.statusCode !== 201) throw new Error(`register failed: ${res.statusCode} ${res.body}`);
  const cookie = sessionCookie(res.headers['set-cookie']);
  const me = await app.inject({ method: 'GET', url: '/api/me', headers: { cookie } });
  return { id: me.json().id, loginIdentifier, password, cookie };
}

/** Public tables holding user data: `users` plus every table with a `user_id` column. */
export async function userTables(owner: Db): Promise<string[]> {
  const result = await owner.execute<{ table_name: string }>(sql`
    select distinct c.table_name from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
      and (c.column_name = 'user_id' or c.table_name = 'users')
    order by c.table_name`);
  return result.rows.map((r) => r.table_name);
}

/** The owner column of a user table. */
export function ownerColumn(table: string): string {
  return table === 'users' ? 'id' : 'user_id';
}

/** `METHOD /path` for every route the app serves, from Fastify's route tree. */
export function listRoutes(app: FastifyInstance): string[] {
  const out = new Set<string>();
  for (const line of app.printRoutes({ commonPrefix: false }).split('\n')) {
    const m = line.match(/(\/\S*) \(([^)]+)\)/);
    if (!m?.[1] || !m[2]) continue;
    for (const method of m[2].split(',').map((s) => s.trim())) {
      if (method !== 'HEAD') out.add(`${method} ${m[1]}`);
    }
  }
  return [...out].sort();
}
