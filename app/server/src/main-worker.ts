import { registerAgentJobs } from './modules/agent/index.ts';
import { registerChannelJobs, startChannelManager } from './modules/channels/index.ts';
import { registerDreamingJobs } from './modules/dreaming/index.ts';
import { registerProactiveJobs } from './modules/proactive/index.ts';
import { registerReminderJobs } from './modules/reminders/index.ts';
import { registerGuestPurgeJob, registerSystemJobs } from './modules/system/index.ts';
import { registerUnderstandingJobs } from './modules/understanding/index.ts';
import { registerUpkeepJobs } from './modules/upkeep/index.ts';
import { loadConfig } from './platform/config.ts';
import { assertRlsEnforced, createAppDatabase } from './platform/db.ts';
import { createSystemDatabase } from './platform/db-system.ts';
import { startJobs } from './platform/jobs.ts';
import { createLogger } from './platform/logger.ts';
import { createServices } from './services.ts';

const config = loadConfig();
const log = createLogger(config.LOG_LEVEL);
// User data and system tables go through pa_app. The job queue manages its own schema (DDL per
// queue), so it still connects as the table owner; revisit before S7 deployment.
const database = createAppDatabase(config.APP_DATABASE_URL);
await assertRlsEnforced(database.db);
// pa_system only for the global budget breaker (ADR 0014), the list of live WeChat connections
// (ADR 0031) and the reminder scan (ADR 0035).
const systemDatabase = createSystemDatabase(config.SYSTEM_DATABASE_URL, { max: 2 });
const jobs = await startJobs(config.DATABASE_URL);
jobs.on('error', (err) => log.error({ err: { message: err.message } }, 'job queue error'));

const services = createServices({ config, appDb: database.db, systemDb: systemDatabase.db, jobs, log });
if (!config.MODEL_API_KEY) log.warn('MODEL_API_KEY not set: messages will be saved but not understood');
await registerSystemJobs(jobs, database.db);
// Guest trial (ADR 0038): guests who never sign up are deleted after GUEST_TTL_DAYS.
await registerGuestPurgeJob(jobs, services.purgeGuests, log);
// The agent queue must exist before an understanding job can queue a run's first step.
if (services.agent) await registerAgentJobs(jobs, services.agent);
await registerUnderstandingJobs(jobs, services.understanding);
// WeChat (ADR 0031): reply delivery, and one receive loop per live connection.
await registerChannelJobs(jobs, services.channels);
// Reminders (ADR 0035): once a minute; off without VAPID_PRIVATE_KEY.
await registerReminderJobs(jobs, services.reminders);
if (!services.reminders.publicKey) log.warn('VAPID_PRIVATE_KEY not set: reminders are off');
// Proactive loop (ADR 0041): every 5 minutes, only for PROACTIVE_USER_IDS.
await registerProactiveJobs(jobs, services.proactive);
if (!config.PROACTIVE_USER_IDS.length) log.info('PROACTIVE_USER_IDS empty: the proactive loop is off');
// Memory upkeep (ADR 0046): every 10 minutes, the same list.
await registerUpkeepJobs(jobs, services.upkeep);
// Dreaming (ADR 0048): nightly at 03:40 Asia/Shanghai, the same list.
await registerDreamingJobs(jobs, services.dreaming);
const channelManager = config.CHANNEL_CREDENTIAL_KEY
  ? startChannelManager({ channels: services.channels, systemRepo: services.channelsSystemRepo, log })
  : null;
if (!channelManager) log.warn('CHANNEL_CREDENTIAL_KEY not set: the WeChat channel is off');
log.info('worker started');

const shutdown = async (signal: string) => {
  log.info({ signal }, 'worker shutting down');
  await channelManager?.stop();
  await jobs.stop({ graceful: true, timeout: 10_000 });
  await Promise.all([database.close(), systemDatabase.close()]);
  process.exit(0);
};
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));
