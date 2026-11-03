import Fastify, { type FastifyInstance } from 'fastify';
import { registerSystemRoutes } from './modules/system/index.ts';
import type { Config } from './platform/config.ts';
import type { Db } from './platform/db.ts';
import { loggerOptions } from './platform/logger.ts';

export interface AppDeps {
  readonly config: Pick<Config, 'LOG_LEVEL' | 'WORKER_STALE_AFTER_SECONDS'>;
  readonly db: Db;
  readonly now?: () => Date;
}

/** 构建 api 应用；所有 HTTP 路由挂在 /api 下。测试直接用 app.inject()。 */
export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: loggerOptions(deps.config.LOG_LEVEL) });
  await app.register(
    async (api) => {
      registerSystemRoutes(api, {
        db: deps.db,
        staleAfterSeconds: deps.config.WORKER_STALE_AFTER_SECONDS,
        ...(deps.now ? { now: deps.now } : {}),
      });
    },
    { prefix: '/api' },
  );
  return app;
}
