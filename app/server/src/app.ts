import cookie from '@fastify/cookie';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  createIdentity,
  createIdentitySystemRepo,
  type IdentityRateLimits,
  registerIdentityRoutes,
} from './modules/identity/index.ts';
import { registerSystemRoutes } from './modules/system/index.ts';
import type { Config } from './platform/config.ts';
import type { AppDb } from './platform/db.ts';
import type { SystemDb } from './platform/db-system.ts';
import { loggerOptions } from './platform/logger.ts';

export interface AppDeps {
  readonly config: Pick<
    Config,
    'LOG_LEVEL' | 'WORKER_STALE_AFTER_SECONDS' | 'REGISTRATION_MODE' | 'COOKIE_SECURE' | 'SESSION_TTL_DAYS'
  >;
  /** pa_app handle (RLS enforced). */
  readonly db: AppDb;
  /** pa_system handle; passed only into the identity system repo (ADR 0015 allowlist). */
  readonly systemDb: SystemDb;
  readonly now?: () => Date;
  readonly rateLimits?: IdentityRateLimits;
}

/** Builds the api app; all HTTP routes live under /api. Tests use app.inject() directly. */
export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: loggerOptions(deps.config.LOG_LEVEL) });
  await app.register(cookie);
  const identity = createIdentity({
    appDb: deps.db,
    systemRepo: createIdentitySystemRepo(deps.systemDb),
    registrationMode: deps.config.REGISTRATION_MODE,
    sessionTtlDays: deps.config.SESSION_TTL_DAYS,
    ...(deps.now ? { now: deps.now } : {}),
    ...(deps.rateLimits ? { rateLimits: deps.rateLimits } : {}),
  });
  await app.register(
    async (api) => {
      registerSystemRoutes(api, {
        db: deps.db,
        staleAfterSeconds: deps.config.WORKER_STALE_AFTER_SECONDS,
        ...(deps.now ? { now: deps.now } : {}),
      });
      registerIdentityRoutes(api, { identity, cookieSecure: deps.config.COOKIE_SECURE });
    },
    { prefix: '/api' },
  );
  return app;
}
