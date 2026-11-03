import { runMigrations } from '../src/scripts/migrate.ts';

/** 集成测试使用的数据库。CI 与本地都通过 DATABASE_URL 提供；未提供时测试失败而不是跳过。 */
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
