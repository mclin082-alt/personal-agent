import type { UsageResponse } from '@pa/domain';
import type { FastifyInstance } from 'fastify';
import type { AppDb } from '../../platform/db.ts';
import { type UsageLimits, usageSummary } from '../../platform/usage.ts';
import { type Identity, requireUser, scopeOf } from '../identity/index.ts';

export function registerUsageRoutes(
  app: FastifyInstance,
  deps: { identity: Identity; appDb: AppDb; limits: UsageLimits; now: () => Date },
): void {
  app.get('/usage', { preHandler: requireUser(deps.identity) }, async (req, reply) => {
    const u = await usageSummary(scopeOf(req), deps.appDb, deps.limits, deps.now());
    const body: UsageResponse = {
      day: { ...u.day, resetsAt: u.day.resetsAt.toISOString() },
      week: { ...u.week, resetsAt: u.week.resetsAt.toISOString() },
    };
    return reply.send(body);
  });
}
