import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { z } from 'zod';
import { createDatabase } from '../platform/db.ts';

const migrationsFolder = fileURLToPath(new URL('../../db/migrations', import.meta.url));

/** Runtime roles created by the migrations (ADR 0015). */
const RUNTIME_ROLES = ['pa_app', 'pa_system'] as const;

export interface RoleLogin {
  readonly role: (typeof RUNTIME_ROLES)[number];
  readonly password: string;
}

/** Extracts the role password from APP_DATABASE_URL / SYSTEM_DATABASE_URL; the user name must match the role. */
export function roleLoginFromUrl(role: RoleLogin['role'], url: string | undefined): RoleLogin | null {
  if (!url) return null;
  const parsed = new URL(url);
  const user = decodeURIComponent(parsed.username);
  if (user !== role) throw new Error(`${role} URL must connect as user ${role}`);
  const password = decodeURIComponent(parsed.password);
  if (!password) throw new Error(`${role} URL must include a password`);
  return { role, password };
}

/**
 * Applies migrations as the table owner, then gives the runtime roles LOGIN with the
 * passwords from their URLs. Passwords live only in the environment, never in Git.
 */
export async function runMigrations(ownerUrl: string, logins: readonly RoleLogin[] = []): Promise<void> {
  const database = createDatabase(ownerUrl, { max: 1 });
  try {
    await migrate(database.db, { migrationsFolder });
    for (const { role, password } of logins) {
      const stmt = await database.db.execute<{ stmt: string }>(
        sql`select format('ALTER ROLE %I WITH LOGIN PASSWORD %L', ${role}::text, ${password}::text) as stmt`,
      );
      const text = stmt.rows[0]?.stmt;
      if (!text) throw new Error('could not build ALTER ROLE statement');
      await database.db.execute(sql.raw(text));
    }
  } finally {
    await database.close();
  }
}

const envSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  APP_DATABASE_URL: z.string().optional(),
  SYSTEM_DATABASE_URL: z.string().optional(),
});

export function loginsFromEnv(env: NodeJS.ProcessEnv): { ownerUrl: string; logins: RoleLogin[] } {
  const e = envSchema.parse(env);
  const logins = [
    roleLoginFromUrl('pa_app', e.APP_DATABASE_URL),
    roleLoginFromUrl('pa_system', e.SYSTEM_DATABASE_URL),
  ].filter((l): l is RoleLogin => l !== null);
  return { ownerUrl: e.DATABASE_URL, logins };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { ownerUrl, logins } = loginsFromEnv(process.env);
  await runMigrations(ownerUrl, logins);
  console.log(`migrations applied; login enabled for: ${logins.map((l) => l.role).join(', ') || 'none'}`);
}
