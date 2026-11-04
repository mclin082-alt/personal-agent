import { registerSystemJobs } from './modules/system/index.ts';
import { loadConfig } from './platform/config.ts';
import { createAppDatabase } from './platform/db.ts';
import { startJobs } from './platform/jobs.ts';
import { createLogger } from './platform/logger.ts';

const config = loadConfig();
const log = createLogger(config.LOG_LEVEL);
// System tables are reached through pa_app. The job queue manages its own schema (DDL per queue),
// so it still connects as the table owner; revisit before S7 deployment.
const database = createAppDatabase(config.APP_DATABASE_URL);
const jobs = await startJobs(config.DATABASE_URL);
jobs.on('error', (err) => log.error({ err: { message: err.message } }, 'job queue error'));

await registerSystemJobs(jobs, database.db);
log.info('worker started');

const shutdown = async (signal: string) => {
  log.info({ signal }, 'worker shutting down');
  await jobs.stop({ graceful: true, timeout: 10_000 });
  await database.close();
  process.exit(0);
};
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));
