import { DATA_NOTICE_VERSION, type RunLimits } from '@pa/domain';
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { buildApp, routesOf } from '../../src/app.ts';
import { AGENT_STEP_QUEUE, handleAgentStepJob } from '../../src/modules/agent/index.ts';
import type { WechatClient } from '../../src/modules/channels/index.ts';
import { createIdentitySystemRepo, createInviteCodes } from '../../src/modules/identity/index.ts';
import {
  CHANNEL_DELIVER_QUEUE,
  type ChannelDeliverJob,
  UNDERSTANDING_QUEUE,
} from '../../src/modules/inbox/index.ts';
import type { LuckinClient } from '../../src/modules/luckin/index.ts';
import { handleProactiveLookJob, PROACTIVE_LOOK_QUEUE } from '../../src/modules/proactive/index.ts';
import type { PushSend } from '../../src/modules/push/index.ts';
import { handleUnderstandingJob } from '../../src/modules/understanding/index.ts';
import type { Weather } from '../../src/modules/weather/index.ts';
import type { WebSearch } from '../../src/modules/websearch/index.ts';
import type { AppDb, Db } from '../../src/platform/db.ts';
import type { JobSender } from '../../src/platform/jobs.ts';
import type { LlmClient } from '../../src/platform/llm.ts';
import type { BudgetGuard } from '../../src/platform/llm-budget.ts';
import { unsafeCreateUserScope } from '../../src/platform/scope.ts';
import { createServices } from '../../src/services.ts';
import { type TestConfig, type TestDatabases, testConfig } from '../db.ts';

/**
 * Two-user isolation harness (F01). Later steps add their routes and tables; the checks in
 * this folder discover user tables and authenticated routes automatically, so a new table
 * without RLS or a new route without requireUser fails here.
 */
export interface TestUser {
  readonly id: string;
  readonly loginIdentifier: string;
  readonly password: string;
  readonly cookie: string;
}

export interface TestStackOptions {
  readonly config?: TestConfig;
  readonly now?: () => Date;
  readonly llm?: LlmClient | null;
  readonly visionLlm?: LlmClient | null;
  readonly budget?: BudgetGuard;
  readonly db?: AppDb;
  /** Scripted weather service; tests default to none so they never reach the network. */
  readonly weather?: Weather | null;
  /** Scripted web search; tests default to none so they never reach the network. */
  readonly webSearch?: WebSearch | null;
  /** Scripted Luckin client; tests default to none so they never reach the network. */
  readonly luckinClient?: LuckinClient | null;
  /** Scripted WeChat client; tests default to one that fails, so they never reach the network. */
  readonly wechatClient?: WechatClient;
  /** Caps for one agent run (ADR 0028). */
  readonly runLimits?: RunLimits;
  /** Recorder for Web Push sends (ADR 0035); with it, reminders are on. */
  readonly pushSend?: PushSend;
}

export interface SentJob {
  readonly name: string;
  readonly data: object;
}

/** App plus its services and a recorder for queued jobs (the worker is not running in tests). */
export async function buildTestStack(dbs: TestDatabases, o: TestStackOptions = {}) {
  const config = o.config ?? testConfig;
  const sent: SentJob[] = [];
  const jobs: JobSender = {
    send: async (name, data) => {
      sent.push({ name, data });
      return 'job';
    },
  };
  const services = createServices({
    config,
    appDb: dbs.app.db,
    systemDb: dbs.system.db,
    jobs,
    log: silentLog,
    llm: o.llm === undefined ? null : o.llm,
    ...(o.visionLlm !== undefined ? { visionLlm: o.visionLlm } : {}),
    ...(o.budget ? { budget: o.budget } : {}),
    ...(o.weather !== undefined ? { weather: o.weather } : { weather: null }),
    webSearch: o.webSearch ?? null,
    luckinClient: o.luckinClient ?? null,
    wechatClient: o.wechatClient ?? offlineWechat,
    ...(o.now ? { now: o.now } : {}),
    ...(o.runLimits ? { runLimits: o.runLimits } : {}),
    ...(o.pushSend ? { pushSend: o.pushSend } : {}),
  });
  const app = await buildApp({ config, db: o.db ?? dbs.app.db, services, ...(o.now ? { now: o.now } : {}) });
  /** Runs every queued understanding job and agent step, as the worker would. */
  const drain = async () => {
    while (sent.length > 0) {
      const job = sent.shift() as SentJob;
      if (job.name === UNDERSTANDING_QUEUE) await handleUnderstandingJob(services.understanding, job.data);
      if (job.name === AGENT_STEP_QUEUE && services.agent) await handleAgentStepJob(services.agent, job.data);
      if (job.name === PROACTIVE_LOOK_QUEUE) await handleProactiveLookJob(services.proactive, job.data);
      if (job.name === CHANNEL_DELIVER_QUEUE) {
        const { userId, messageId } = job.data as ChannelDeliverJob;
        await services.channels.deliver(unsafeCreateUserScope(userId), messageId);
      }
    }
  };
  return { app, services, sent, drain };
}

export async function buildTestApp(dbs: TestDatabases, o: TestStackOptions = {}) {
  return (await buildTestStack(dbs, o)).app;
}

const offline = async (): Promise<never> => {
  throw new Error('no WeChat in this test');
};
const offlineWechat: WechatClient = {
  startLogin: offline,
  pollLogin: offline,
  getUpdates: offline,
  sendText: offline,
  downloadImage: offline,
};

export const silentLog = { info: () => undefined, warn: () => undefined, error: () => undefined };

export async function inviteCode(dbs: TestDatabases, days = 14): Promise<string> {
  const [code] = await createInviteCodes(
    createIdentitySystemRepo(dbs.system.db),
    1,
    'test',
    new Date(Date.now() + days * 86_400_000),
  );
  if (!code) throw new Error('no invite code');
  return code;
}

export function sessionCookie(setCookie: string | string[] | undefined): string {
  const header = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  const pair = header?.split(';')[0];
  if (!pair?.startsWith('pa_session=')) throw new Error('no session cookie');
  return pair;
}

let counter = 0;
export async function registerUser(
  app: FastifyInstance,
  dbs: TestDatabases,
  label: string,
): Promise<TestUser> {
  counter += 1;
  const loginIdentifier = `${label}.${counter}@example.edu.cn`;
  const password = `pw-${label}-${counter}-long`;
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: {
      inviteCode: await inviteCode(dbs),
      loginIdentifier,
      password,
      displayName: label,
      dataNoticeVersion: DATA_NOTICE_VERSION,
    },
  });
  if (res.statusCode !== 201) throw new Error(`register failed: ${res.statusCode} ${res.body}`);
  const cookie = sessionCookie(res.headers['set-cookie']);
  const me = await app.inject({ method: 'GET', url: '/api/me', headers: { cookie } });
  return { id: me.json().id, loginIdentifier, password, cookie };
}

/** Public tables holding user data: `users` plus every table with a `user_id` column. */
export async function userTables(owner: Db): Promise<string[]> {
  const result = await owner.execute<{ table_name: string }>(sql`
    select distinct c.table_name from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
      and (c.column_name = 'user_id' or c.table_name = 'users')
    order by c.table_name`);
  return result.rows.map((r) => r.table_name);
}

/** The owner column of a user table. */
export function ownerColumn(table: string): string {
  return table === 'users' ? 'id' : 'user_id';
}

/** `METHOD /path` for every route the app serves. */
export function listRoutes(app: FastifyInstance): string[] {
  return routesOf(app);
}
