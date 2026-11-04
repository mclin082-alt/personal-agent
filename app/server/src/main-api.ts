import { buildApp } from './app.ts';
import { loadConfig } from './platform/config.ts';
import { createDatabase } from './platform/db.ts';

const config = loadConfig();
const database = createDatabase(config.DATABASE_URL);
const app = await buildApp({ config, db: database.db });

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'api shutting down');
  await app.close();
  await database.close();
  process.exit(0);
};
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));

await app.listen({ port: config.PORT, host: config.HOST });
