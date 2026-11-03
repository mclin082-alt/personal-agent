import { runMigrations } from '../src/scripts/migrate.ts';

/** Database used by integration tests. CI and local runs both provide it via DATABASE_URL; if missing, tests fail rather than skip. */
export function testDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is required for integration tests (see .env.example)');
  }
  return url;
}

let migrated = false;
export async function migrateOnce(): Promise<string> {
  const url = testDatabaseUrl();
  if (!migrated) {
    await runMigrations(url);
    migrated = true;
  }
  return url;
}
