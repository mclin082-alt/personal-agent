import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import { MAX_ATTACHMENTS, MAX_FILE_BYTES } from '@pa/domain';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerArtifactRoutes } from './modules/artifacts/index.ts';
import { registerChannelRoutes } from './modules/channels/index.ts';
import { registerIdentityRoutes } from './modules/identity/index.ts';
import { registerInboxRoutes } from './modules/inbox/index.ts';
import { registerLuckinRoutes } from './modules/luckin/index.ts';
import { registerMemoryRoutes } from './modules/memory/index.ts';
import { registerProactiveRoutes } from './modules/proactive/index.ts';
import { registerReminderRoutes } from './modules/reminders/index.ts';
import { registerSystemRoutes } from './modules/system/index.ts';
import { registerTaskRoutes } from './modules/tasks/index.ts';
import { registerUsageRoutes } from './modules/understanding/index.ts';
import type { Config } from './platform/config.ts';
import type { AppDb } from './platform/db.ts';
import { loggerOptions } from './platform/logger.ts';
import type { Services } from './services.ts';

export interface AppDeps {
  readonly config: Pick<
    Config,
    'LOG_LEVEL' | 'WORKER_STALE_AFTER_SECONDS' | 'COOKIE_SECURE' | 'TRUST_PROXY'
  > & {
    readonly SUPPORT_CONTACT?: string | undefined;
  };
  /** pa_app handle (RLS enforced), for the health check. */
  readonly db: AppDb;
  readonly services: Services;
  readonly now?: () => Date;
}

const registeredRoutes = new WeakMap<FastifyInstance, string[]>();

/** `METHOD /path` of every route (HEAD excluded), for the isolation tests. */
export function routesOf(app: FastifyInstance): string[] {
  return [...(registeredRoutes.get(app) ?? [])].sort();
}

/** Builds the api app; all HTTP routes live under /api. Tests use app.inject() directly. */
export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({
    logger: loggerOptions(deps.config.LOG_LEVEL),
    bodyLimit: 64 * 1024,
    trustProxy: deps.config.TRUST_PROXY,
  });
  const routes: string[] = [];
  registeredRoutes.set(app, routes);
  app.addHook('onRoute', (r) => {
    for (const m of [r.method].flat()) if (m !== 'HEAD') routes.push(`${m} ${r.url}`);
  });
  await app.register(cookie);
  // Upload limits (ADR 0017); the inbox repeats the content checks.
  await app.register(multipart, {
    limits: {
      fileSize: MAX_FILE_BYTES,
      files: MAX_ATTACHMENTS,
      fields: 2,
      fieldSize: 16 * 1024,
      parts: MAX_ATTACHMENTS + 2,
    },
  });
  const { identity, inbox, tasks, luckin, limits, now } = deps.services;
  await app.register(
    async (api) => {
      registerSystemRoutes(api, {
        db: deps.db,
        staleAfterSeconds: deps.config.WORKER_STALE_AFTER_SECONDS,
        supportContact: deps.config.SUPPORT_CONTACT ?? null,
        guestMessageLimit: identity.guestMessageLimit,
        signupCodeRequired: identity.signupCodeRequired,
        ...(deps.now ? { now: deps.now } : {}),
      });
      registerIdentityRoutes(api, { identity, cookieSecure: deps.config.COOKIE_SECURE });
      registerInboxRoutes(api, { inbox, identity });
      registerLuckinRoutes(api, { luckin, identity });
      registerChannelRoutes(api, { channels: deps.services.channels, identity });
      registerMemoryRoutes(api, { memory: deps.services.memory, identity });
      registerProactiveRoutes(api, { proactive: deps.services.proactive, identity });
      registerReminderRoutes(api, { reminders: deps.services.reminders, tasks, identity });
      registerArtifactRoutes(api, { artifacts: deps.services.artifacts, identity });
      registerTaskRoutes(api, { tasks, identity, appDb: deps.services.appDb, now });
      registerUsageRoutes(api, { identity, appDb: deps.services.appDb, limits, now });
    },
    { prefix: '/api' },
  );
  return app;
}
