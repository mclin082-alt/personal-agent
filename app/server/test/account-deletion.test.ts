import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createIdentitySystemRepo, deleteAccount } from '../src/modules/identity/index.ts';
import { monthlySpendFen } from '../src/platform/llm-budget.ts';
import { createLocalStorage } from '../src/platform/storage.ts';
import { openTestDatabases, resetUserData, type TestDatabases, testConfig } from './db.ts';
import { extraction, fakeLlm } from './fake-llm.ts';
import { buildTestStack, ownerColumn, registerUser, type TestUser, userTables } from './isolation/harness.ts';
import { file, multipart } from './multipart.ts';

const PNG = readFileSync(new URL('./fixtures/notice.png', import.meta.url));

/** `pnpm admin delete-user` (ADR 0032): the deletion promised in the sign-up data notice. */
describe('account deletion', () => {
  let dbs: TestDatabases;
  let vision: ReturnType<typeof fakeLlm>;
  let stack: Awaited<ReturnType<typeof buildTestStack>>;
  let app: FastifyInstance;
  let a: TestUser;
  let b: TestUser;
  const storage = createLocalStorage(testConfig.STORAGE_DIR);
  const fileOf = (key: string) => path.join(path.resolve(testConfig.STORAGE_DIR), key.slice(0, 2), key);

  const upload = (user: TestUser) => {
    const body = multipart([{ name: 'text', value: '帮我看看' }, file(PNG, 'notice.png', 'image/png')]);
    return app.inject({
      method: 'POST',
      url: '/api/messages/upload',
      payload: body.payload,
      headers: { ...body.headers, cookie: user.cookie },
    });
  };
  /** Rows per user table owned by this user id. */
  async function rowsOf(userId: string): Promise<Record<string, number>> {
    const out: Record<string, number> = {};
    for (const table of await userTables(dbs.owner.db)) {
      const r = await dbs.owner.db.execute<{ n: number }>(
        sql`select count(*)::int as n from ${sql.identifier(table)} where ${sql.identifier(ownerColumn(table))} = ${userId}`,
      );
      out[table] = r.rows[0]?.n ?? 0;
    }
    return out;
  }
  const storageKeys = async (userId: string) =>
    (
      await dbs.owner.db.execute<{ storage_key: string }>(
        sql`select storage_key from attachments where user_id = ${userId}`,
      )
    ).rows.map((r) => r.storage_key);

  beforeAll(async () => {
    dbs = await openTestDatabases();
  });
  beforeEach(async () => {
    await resetUserData(dbs.owner);
    vision = fakeLlm([], 'vision-model');
    await app?.close();
    stack = await buildTestStack(dbs, { llm: fakeLlm().client, visionLlm: vision.client });
    app = stack.app;
    a = await registerUser(app, dbs, 'alice');
    b = await registerUser(app, dbs, 'bob');
    for (const user of [a, b]) {
      expect((await upload(user)).statusCode).toBe(202);
      vision.push(extraction());
      await stack.drain();
    }
  });
  afterAll(async () => {
    await app.close();
    await dbs.close();
  });

  it('removes the account, everything it owns and its files; keeps the cost without the account', async () => {
    const [aKey] = await storageKeys(a.id);
    const [bKey] = await storageKeys(b.id);
    if (!aKey || !bKey) throw new Error('uploads missing');
    expect(existsSync(fileOf(aKey))).toBe(true);
    const spentBefore = await monthlySpendFen(dbs.system.db, new Date());
    expect(spentBefore).toBeGreaterThan(0);
    const bBefore = await rowsOf(b.id);

    const result = await deleteAccount(
      createIdentitySystemRepo(dbs.system.db),
      storage,
      a.loginIdentifier.toUpperCase(),
    );
    expect(result).toEqual({ userId: a.id, files: 1, fileErrors: 0 });

    // Every user table is empty for a; the file is gone; a's session no longer works.
    expect(Object.values(await rowsOf(a.id)).every((n) => n === 0)).toBe(true);
    expect(existsSync(fileOf(aKey))).toBe(false);
    const me = await app.inject({ method: 'GET', url: '/api/me', headers: { cookie: a.cookie } });
    expect(me.statusCode).toBe(401);

    // Cost rows stay, without the account, so the monthly breaker still counts them.
    const orphaned = await dbs.owner.db.execute<{ n: number }>(
      sql`select count(*)::int as n from llm_usage where user_id is null`,
    );
    expect(orphaned.rows[0]?.n).toBe(1);
    expect(await monthlySpendFen(dbs.system.db, new Date())).toBe(spentBefore);

    // The other student is untouched.
    expect(await rowsOf(b.id)).toEqual(bBefore);
    expect(existsSync(fileOf(bKey))).toBe(true);
    const bMe = await app.inject({ method: 'GET', url: '/api/me', headers: { cookie: b.cookie } });
    expect(bMe.statusCode).toBe(200);

    // Running it again finds nothing.
    expect(
      await deleteAccount(createIdentitySystemRepo(dbs.system.db), storage, a.loginIdentifier),
    ).toBeNull();
  });

  it('returns null for an unknown or malformed login and deletes nothing', async () => {
    const repo = createIdentitySystemRepo(dbs.system.db);
    expect(await deleteAccount(repo, storage, 'nobody@example.edu.cn')).toBeNull();
    expect(await deleteAccount(repo, storage, 'not a login')).toBeNull();
    const users = await dbs.owner.db.execute<{ n: number }>(sql`select count(*)::int as n from users`);
    expect(users.rows[0]?.n).toBe(2);
  });
});
