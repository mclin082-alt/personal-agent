import { PgBoss } from 'pg-boss';

/** Job queue (PostgreSQL, ADR 0012). Job payloads carry IDs only, never message text. */
export type Jobs = PgBoss;

export async function startJobs(connectionString: string): Promise<Jobs> {
  const boss = new PgBoss({ connectionString, schema: 'pgboss' });
  await boss.start();
  return boss;
}
