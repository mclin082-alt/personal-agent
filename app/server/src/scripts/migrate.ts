import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { loadConfig } from '../platform/config.ts';
import { createDatabase } from '../platform/db.ts';

const migrationsFolder = fileURLToPath(new URL('../../db/migrations', import.meta.url));

export async function runMigrations(connectionString: string): Promise<void> {
  const database = createDatabase(connectionString);
  try {
    await migrate(database.db, { migrationsFolder });
  } finally {
    await database.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const config = loadConfig();
  await runMigrations(config.DATABASE_URL);
  console.log('migrations applied');
}
