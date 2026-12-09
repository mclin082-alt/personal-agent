import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sessions, users } from '../../src/db/schema.ts';
import { type AppDb, assertRlsEnforced, createAppDatabase, withUserScope } from '../../src/platform/db.ts';
import { unsafeCreateUserScope } from '../../src/platform/scope.ts';
import { openTestDatabases, resetUserData, type TestDatabases } from '../db.ts';
import { buildTestApp, ownerColumn, registerUser, type TestUser, userTables } from './harness.ts';

/** drizzle wraps driver errors; return the PostgreSQL message. */
async function pgError(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (err) {
    const cause = (err as { cause?: { message?: string } }).cause;
    return cause?.message ?? (err as Error).message;
  }
  throw new Error('expected the query to fail');
}

/** ADR 0015 validation, against a real PostgreSQL. */
describe('PostgreSQL row-level security', () => {
  let dbs: TestDatabases;
  let a: TestUser;
  let b: TestUser;
  let tables: string[];

  beforeAll(async () => {
    dbs = await openTestDatabases();
    await resetUserData(dbs.owner);
    const app = await buildTestApp(dbs);
    a = await registerUser(app, dbs, 'alice');
    b = await registerUser(app, dbs, 'bob');
    await app.close();
    // Give every user table rows for both users where S1 does not already create them.
    for (const [u, tag] of [
      [a.id, 'a'],
      [b.id, 'b'],
    ] as const) {
      await dbs.owner.db.execute(sql`
        insert into password_resets (user_id, token_hash, expires_at)
        values (${u}, ${`rls-test-${tag}`}, now() + interval '1 hour')`);
      const m = await dbs.owner.db.execute<{ id: string }>(sql`
        insert into messages (user_id, direction, channel, content_hash, text, status)
        values (${u}, 'in', 'webapp', ${`hash-${tag}`}, 'fixture', 'processed') returning id`);
      const messageId = m.rows[0]?.id;
      const t = await dbs.owner.db.execute<{ id: string }>(sql`
        insert into tasks (user_id, type, title, state, dedupe_key, source_message_id)
        values (${u}, 'submit', 'fixture', 'planned', ${`k-${tag}`}, ${messageId}) returning id`);
      const taskId = t.rows[0]?.id;
      await dbs.owner.db.execute(sql`
        insert into task_proposals (user_id, message_id, extracted, field_confidence, needs_info, status, task_id)
        values (${u}, ${messageId}, '{}', '{}', 'no', 'accepted', ${taskId})`);
      await dbs.owner.db.execute(sql`
        insert into task_events (user_id, task_id, actor, event, to_state) values (${u}, ${taskId}, 'user', 'confirm', 'planned')`);
      await dbs.owner.db.execute(sql`
        insert into attachments (user_id, message_id, kind, mime, size, name, storage_key, sha256, position)
        values (${u}, ${messageId}, 'image', 'image/jpeg', 1, 'x', ${`key-${tag}`}, 'h', 0)`);
      await dbs.owner.db.execute(sql`
        insert into llm_usage (user_id, message_id, model, status) values (${u}, ${messageId}, 'fixture', 'ok')`);
      await dbs.owner.db.execute(sql`
        insert into luckin_orders (user_id, message_id, status, request, preview, previewed_at)
        values (${u}, ${messageId}, 'previewed', '{}', '{}', now())`);
      await dbs.owner.db.execute(sql`
        insert into memories (user_id, name, body, data) values (${u}, 'coffee', 'fixture', '{}')`);
      await dbs.owner.db.execute(sql`
        insert into memory_log (user_id, file, kind, line, source, note)
        values (${u}, 'memory', 'added', 'fixture', 'chat', 'fixture')`);
      await dbs.owner.db.execute(sql`
        insert into memory_pages (user_id, kind, name, body) values (${u}, 'person', 'fixture', 'fixture')`);
      await dbs.owner.db.execute(sql`
        insert into memory_claims (user_id, kind, salience, text, quote, speaker, evidence, confidence, status)
        values (${u}, 'fact', 'medium', 'fixture', 'fixture', 'user', '[]', 0.9, 'active')`);
      await dbs.owner.db.execute(sql`
        insert into memory_entries (user_id, path, line, body, source_type)
        values (${u}, 'MEMORY.md', 1, 'fixture', 'memory')`);
      await dbs.owner.db.execute(sql`
        insert into memory_runs (user_id, trigger, status) values (${u}, 'quiet', 'ok')`);
      await dbs.owner.db.execute(sql`
        insert into artifacts (user_id, message_id, kind, title, body, sources)
        values (${u}, ${messageId}, 'report', 'fixture', 'fixture', '[]')`);
      await dbs.owner.db.execute(sql`
        insert into goals (user_id, message_id, plan, status) values (${u}, ${messageId}, '{}', 'proposed')`);
      const run = await dbs.owner.db.execute<{ id: string }>(sql`
        insert into agent_runs (user_id, trigger, message_id, status)
        values (${u}, 'message', ${messageId}, 'done') returning id`);
      await dbs.owner.db.execute(sql`
        insert into agent_events (user_id, run_id, seq, kind, payload)
        values (${u}, ${run.rows[0]?.id}, 0, 'start', '{}')`);
      await dbs.owner.db.execute(sql`
        insert into channel_connections (user_id, channel, status, external_account_ref, external_user_ref)
        values (${u}, 'wechat', 'active', ${`bot-${tag}`}, ${`wx-${tag}`})`);
      await dbs.owner.db.execute(sql`
        insert into push_subscriptions (user_id, endpoint, p256dh, auth, label)
        values (${u}, ${`https://web.push.apple.com/${tag}`}, 'p', 'a', 'iPhone')`);
      await dbs.owner.db.execute(sql`
        insert into reminder_settings (user_id, default_alert_minutes)
        values (${u}, 10)`);
      await dbs.owner.db.execute(sql`
        insert into reminders (user_id, task_id, slot, anchor_at, send_at, state)
        values (${u}, ${taskId}, 'deadline_soon', now(), now(), 'sent')`);
      await dbs.owner.db.execute(sql`
        insert into proactive_settings (user_id, looks) values (${u}, '{morning}')`);
      await dbs.owner.db.execute(sql`
        insert into proactive_runs (user_id, trigger, slot_key, decision)
        values (${u}, 'morning', 'morning:2026-12-02', 'skip')`);
    }
    tables = await userTables(dbs.owner.db);
  });
  afterAll(async () => {
    await dbs.close();
  });

  it('finds the S1 and S2 user tables', () => {
    expect(tables).toEqual(
      expect.arrayContaining([
        'agent_events',
        'agent_runs',
        'artifacts',
        'attachments',
        'channel_connections',
        'goals',
        'llm_usage',
        'luckin_orders',
        'memories',
        'messages',
        'password_resets',
        'proactive_runs',
        'proactive_settings',
        'push_subscriptions',
        'reminder_settings',
        'reminders',
        'sessions',
        'task_events',
        'task_proposals',
        'tasks',
        'users',
      ]),
    );
  });

  it('every user table has RLS enabled and forced, with a policy for pa_app', async () => {
    const result = await dbs.owner.db.execute<{
      relname: string;
      rls: boolean;
      forced: boolean;
      policies: number;
    }>(sql`
      select c.relname, c.relrowsecurity as rls, c.relforcerowsecurity as forced,
        (select count(*)::int from pg_policies p
          where p.schemaname = 'public' and p.tablename = c.relname and 'pa_app' = any(p.roles)) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'`);
    const byName = new Map(result.rows.map((r) => [r.relname, r]));
    for (const table of tables) {
      expect(byName.get(table), table).toMatchObject({ rls: true, forced: true });
      expect(byName.get(table)?.policies, table).toBeGreaterThan(0);
    }
  });

  it('pa_app is not superuser, has no BYPASSRLS and owns no table', async () => {
    const roles = await dbs.owner.db.execute<{ rolname: string; rolsuper: boolean; rolbypassrls: boolean }>(
      sql`select rolname, rolsuper, rolbypassrls from pg_roles where rolname in ('pa_app', 'pa_system') order by rolname`,
    );
    expect(roles.rows).toEqual([
      { rolname: 'pa_app', rolsuper: false, rolbypassrls: false },
      { rolname: 'pa_system', rolsuper: false, rolbypassrls: true },
    ]);
    const owned = await dbs.owner.db.execute(
      sql`select tablename from pg_tables where tableowner in ('pa_app', 'pa_system')`,
    );
    expect(owned.rows).toEqual([]);
    await expect(assertRlsEnforced(dbs.app.db)).resolves.toBeUndefined();
  });

  it('assertRlsEnforced refuses the owner and pa_system connections', async () => {
    await expect(assertRlsEnforced(dbs.owner.db as AppDb)).rejects.toThrow(/pa_app/);
    await expect(assertRlsEnforced(dbs.system.db as unknown as AppDb)).rejects.toThrow(/pa_app/);
  });

  it('pa_app with no app.user_id set reads zero rows from every user table', async () => {
    for (const table of tables) {
      const all = await dbs.owner.db.execute(sql`select 1 from ${sql.identifier(table)}`);
      expect(all.rows.length, `${table} has fixture rows`).toBeGreaterThan(0);
      const seen = await dbs.app.db.execute(sql`select * from ${sql.identifier(table)}`);
      expect(seen.rows, table).toEqual([]);
    }
  });

  it("with A's scope, select * without where returns only A's rows", async () => {
    for (const table of tables) {
      const col = ownerColumn(table);
      const owners = await withUserScope(dbs.app.db, unsafeCreateUserScope(a.id), async (tx) => {
        const r = await tx.execute<{ owner: string }>(
          sql`select ${sql.identifier(col)}::text as owner from ${sql.identifier(table)}`,
        );
        return r.rows.map((x) => x.owner);
      });
      expect(owners.length, table).toBeGreaterThan(0);
      expect(new Set(owners), table).toEqual(new Set([a.id]));
    }
  });

  it("with A's scope, inserting B's rows is rejected and B's rows cannot be updated or deleted", async () => {
    const scopeA = unsafeCreateUserScope(a.id);
    expect(
      await pgError(
        withUserScope(dbs.app.db, scopeA, (tx) =>
          tx
            .insert(sessions)
            .values({ idHash: 'forged', userId: b.id, expiresAt: new Date(Date.now() + 60_000) }),
        ),
      ),
    ).toMatch(/row-level security/);
    const changed = await withUserScope(dbs.app.db, scopeA, async (tx) => {
      const u = await tx
        .update(users)
        .set({ displayName: 'hacked' })
        .where(sql`${users.id} = ${b.id}`)
        .returning({ id: users.id });
      const d = await tx
        .delete(sessions)
        .where(sql`${sessions.userId} = ${b.id}`)
        .returning({ id: sessions.idHash });
      return u.length + d.length;
    });
    expect(changed).toBe(0);
    // Moving A's own row to B is also rejected (WITH CHECK).
    expect(
      await pgError(
        withUserScope(dbs.app.db, scopeA, (tx) =>
          tx.execute(sql`update password_resets set user_id = ${b.id} where user_id = ${a.id}`),
        ),
      ),
    ).toMatch(/row-level security/);
    const bName = await dbs.owner.db.execute<{ display_name: string }>(
      sql`select display_name from users where id = ${b.id}`,
    );
    expect(bName.rows[0]?.display_name).toBe('bob');
  });

  it("a pooled connection reused after A's transaction does not carry A's identity", async () => {
    const single = createAppDatabase(dbs.urls.app, { max: 1 });
    try {
      const inA = await withUserScope(single.db, unsafeCreateUserScope(a.id), async (tx) => {
        const r = await tx.execute<{ id: string }>(sql`select id::text from users`);
        return r.rows.map((x) => x.id);
      });
      expect(inA).toEqual([a.id]);
      // Same physical connection, no scope: nothing.
      const after = await single.db.execute(
        sql`select current_setting('app.user_id', true) as v, count(*)::int as n from users`,
      );
      expect(after.rows[0]).toMatchObject({ n: 0 });
      // Same connection, B's scope: only B.
      const inB = await withUserScope(single.db, unsafeCreateUserScope(b.id), async (tx) => {
        const r = await tx.execute<{ id: string }>(sql`select id::text from users`);
        return r.rows.map((x) => x.id);
      });
      expect(inB).toEqual([b.id]);
      // A transaction that fails also leaves no identity behind.
      await expect(
        withUserScope(single.db, unsafeCreateUserScope(a.id), async (tx) => {
          await tx.execute(sql`select 1/0`);
        }),
      ).rejects.toThrow();
      const afterError = await single.db.execute<{ n: number }>(sql`select count(*)::int as n from users`);
      expect(afterError.rows[0]?.n).toBe(0);
    } finally {
      await single.close();
    }
  });

  it('the agent run log is append-only for pa_app, even for its owner (ADR 0028)', async () => {
    const scopeA = unsafeCreateUserScope(a.id);
    expect(
      await pgError(
        withUserScope(dbs.app.db, scopeA, (tx) => tx.execute(sql`update agent_events set kind = 'x'`)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await pgError(withUserScope(dbs.app.db, scopeA, (tx) => tx.execute(sql`delete from agent_events`))),
    ).toMatch(/permission denied/);
    expect(
      await pgError(withUserScope(dbs.app.db, scopeA, (tx) => tx.execute(sql`delete from agent_runs`))),
    ).toMatch(/permission denied/);
  });

  it('pa_app cannot read invites at all', async () => {
    expect(await pgError(dbs.app.db.execute(sql`select * from invites`))).toMatch(/permission denied/);
  });
});
