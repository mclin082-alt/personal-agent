import { buildApp } from './app.ts';
import { loadConfig } from './platform/config.ts';
import { assertRlsEnforced, createAppDatabase } from './platform/db.ts';
import { createSystemDatabase } from './platform/db-system.ts';

const config = loadConfig();
const appDatabase = createAppDatabase(config.APP_DATABASE_URL);
const systemDatabase = createSystemDatabase(config.SYSTEM_DATABASE_URL, { max: 5 });
// Refuse to serve if the "app" URL could bypass RLS (e.g. pointed at the owner by mistake).
await assertRlsEnforced(appDatabase.db);
const app = await buildApp({ config, db: appDatabase.db, systemDb: systemDatabase.db });

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'api shutting down');
  await app.close();
  await Promise.all([appDatabase.close(), systemDatabase.close()]);
  process.exit(0);
};
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));

await app.listen({ port: config.PORT, host: config.HOST });
