import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import type { AppDeps } from '../src/app.ts';
import { type AppDb, createAppDatabase, createDatabase, type Database, type Db } from '../src/platform/db.ts';
import { createSystemDatabase, type SystemDb } from '../src/platform/db-system.ts';
import { loginsFromEnv, runMigrations } from '../src/scripts/migrate.ts';
import type { ServiceConfig } from '../src/services.ts';

/** Database URLs used by integration tests. CI and local runs both provide them; if missing, tests fail rather than skip. */
export interface TestUrls {
  readonly owner: string;
  readonly app: string;
  readonly system: string;
}

export function testDatabaseUrls(): TestUrls {
  const { DATABASE_URL: owner, APP_DATABASE_URL: app, SYSTEM_DATABASE_URL: system } = process.env;
  if (!owner || !app || !system) {
    throw new Error(
      'DATABASE_URL, APP_DATABASE_URL and SYSTEM_DATABASE_URL are required for integration tests (see .env.example)',
    );
  }
  return { owner, app, system };
}

let migrated = false;
export async function migrateOnce(): Promise<TestUrls> {
  const urls = testDatabaseUrls();
  if (!migrated) {
    const { ownerUrl, logins } = loginsFromEnv(process.env);
    await runMigrations(ownerUrl, logins);
    migrated = true;
  }
  return urls;
}

export type TestConfig = AppDeps['config'] & ServiceConfig;

export const testConfig: TestConfig = {
  LOG_LEVEL: 'silent',
  WORKER_STALE_AFTER_SECONDS: 180,
  REGISTRATION_MODE: 'invite',
  COOKIE_SECURE: true,
  TRUST_PROXY: false,
  SESSION_TTL_DAYS: 30,
  MODEL_BASE_URL: 'http://model.invalid/v1',
  MODEL_NAME: 'test-model',
  MODEL_VISION_NAME: 'test-vision-model',
  // Uploaded files in tests go to the git-ignored data directory.
  STORAGE_DIR: fileURLToPath(new URL('../data/test-uploads', import.meta.url)),
  MODEL_TIMEOUT_MS: 1_000,
  MODEL_MAX_OUTPUT_TOKENS: 2500,
  MODEL_PRICE_INPUT_FEN_PER_MTOK: 600,
  MODEL_PRICE_OUTPUT_FEN_PER_MTOK: 2000,
  LLM_DAILY_LIMIT: 15,
  LLM_WEEKLY_LIMIT: 50,
  LLM_MONTHLY_BUDGET_FEN: 300_000,
  // A fixed test-only key (32 zero bytes); never used outside tests.
  CHANNEL_CREDENTIAL_KEY: Buffer.alloc(32).toString('base64'),
  WECHAT_USER_IDS: 'all',
  PUBLIC_BASE_URL: 'https://app.example.test',
};

/** One pool per role: owner (fixtures and cleanup only), pa_app and pa_system. */
export interface TestDatabases {
  readonly urls: TestUrls;
  readonly owner: Database<Db>;
  readonly app: Database<AppDb>;
  readonly system: Database<SystemDb>;
  close(): Promise<void>;
}

export async function openTestDatabases(): Promise<TestDatabases> {
  const urls = await migrateOnce();
  const owner = createDatabase(urls.owner, { max: 2 });
  const app = createAppDatabase(urls.app, { max: 4 });
  const system = createSystemDatabase(urls.system, { max: 2 });
  return {
    urls,
    owner,
    app,
    system,
    close: async () => {
      await Promise.all([owner.close(), app.close(), system.close()]);
    },
  };
}

/** Removes all user data and invites (as owner). */
export async function resetUserData(owner: Database<Db>): Promise<void> {
  await owner.db.execute(
    sql`truncate users, sessions, password_resets, invites, messages, attachments, tasks, task_proposals, task_events, llm_usage, luckin_orders, goals, memories, memory_log, memory_pages, memory_claims, memory_entries, memory_runs, agent_runs, agent_events, artifacts, channel_connections, push_subscriptions, reminder_settings, reminders cascade`,
  );
}
