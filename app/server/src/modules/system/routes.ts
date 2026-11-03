import type { FastifyInstance } from 'fastify';
import type { Db } from '../../platform/db.ts';
import { getHealth } from './health.ts';

export interface SystemRouteDeps {
  readonly db: Db;
  readonly staleAfterSeconds: number;
  readonly now?: () => Date;
}

export function registerSystemRoutes(app: FastifyInstance, deps: SystemRouteDeps): void {
  const now = deps.now ?? (() => new Date());
  app.get('/healthz', async (_req, reply) => {
    const health = await getHealth(deps.db, now(), deps.staleAfterSeconds);
    // 数据库不可用才返回 503；worker 心跳过期只标记 degraded。
    return reply.code(health.db === 'ok' ? 200 : 503).send(health);
  });
}
