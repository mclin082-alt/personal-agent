import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from '../db/schema.ts';
import type { UserScope } from './scope.ts';

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

declare const appDbBrand: unique symbol;
/** Handle connected as pa_app: RLS always applies. The only handle user-data code may use. */
export type AppDb = Db & { readonly [appDbBrand]: true };

export interface Database<D extends Db = Db> {
  readonly db: D;
  readonly pool: pg.Pool;
  close(): Promise<void>;
}

export interface PoolOptions {
  readonly max?: number;
}

export function createDatabase(connectionString: string, options: PoolOptions = {}): Database {
  const pool = new pg.Pool({ connectionString, max: options.max ?? 10 });
  const db = drizzle(pool, { schema });
  return { db, pool, close: () => pool.end() };
}

/** Connects as pa_app. Use assertRlsEnforced at startup to refuse a misconfigured URL. */
export function createAppDatabase(connectionString: string, options: PoolOptions = {}): Database<AppDb> {
  return createDatabase(connectionString, options) as Database<AppDb>;
}

/**
 * Runs fn in one pa_app transaction whose user is scope.userId (ADR 0015).
 * SET LOCAL (set_config with is_local = true) ends with the transaction, so a pooled
 * connection never carries one student's identity into the next request.
 */
export async function withUserScope<T>(db: AppDb, scope: UserScope, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${scope.userId}, true)`);
    return fn(tx);
  });
}

export class RoleConfigError extends Error {
  override readonly name = 'RoleConfigError';
}

/** Refuses to run if the "app" handle could bypass RLS (superuser, BYPASSRLS, or table owner). */
export async function assertRlsEnforced(db: AppDb): Promise<void> {
  const result = await db.execute<{ rolsuper: boolean; rolbypassrls: boolean; owns: boolean }>(sql`
    select r.rolsuper, r.rolbypassrls,
      exists (select 1 from pg_tables t where t.schemaname = 'public' and t.tableowner = current_user) as owns
    from pg_roles r where r.rolname = current_user`);
  const row = result.rows[0];
  if (!row || row.rolsuper || row.rolbypassrls || row.owns) {
    throw new RoleConfigError(
      'APP_DATABASE_URL must connect as pa_app (no superuser, no BYPASSRLS, no owner)',
    );
  }
}
