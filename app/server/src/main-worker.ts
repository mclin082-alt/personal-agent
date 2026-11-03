import { registerSystemJobs } from './modules/system/index.ts';
import { loadConfig } from './platform/config.ts';
import { createDatabase } from './platform/db.ts';
import { startJobs } from './platform/jobs.ts';
import { createLogger } from './platform/logger.ts';

const config = loadConfig();
const log = createLogger(config.LOG_LEVEL);
const database = createDatabase(config.DATABASE_URL);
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
