import { PgBoss } from 'pg-boss';

/** 任务队列（PostgreSQL，ADR 0012）。job payload 只带 ID，不带正文。 */
export type Jobs = PgBoss;

export async function startJobs(connectionString: string): Promise<Jobs> {
  const boss = new PgBoss({ connectionString, schema: 'pgboss' });
  await boss.start();
  return boss;
}
