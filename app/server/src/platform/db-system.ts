import { createDatabase, type Database, type Db, type PoolOptions } from './db.ts';

/**
 * pa_system handle (BYPASSRLS). ADR 0015: only allowlisted files may import this module;
 * `pnpm boundaries` fails otherwise (see SYSTEM_DB_ALLOWLIST in scripts/boundaries.ts).
 * Every use must be a cross-user or pre-login path; anything that knows its user uses
 * withUserScope on the pa_app handle instead.
 */
declare const systemDbBrand: unique symbol;
export type SystemDb = Db & { readonly [systemDbBrand]: true };

export function createSystemDatabase(
  connectionString: string,
  options: PoolOptions = {},
): Database<SystemDb> {
  return createDatabase(connectionString, options) as Database<SystemDb>;
}
