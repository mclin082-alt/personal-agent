import type { FastifyInstance } from 'fastify';
import type { Db } from '../../platform/db.ts';
import { getHealth } from './health.ts';

export interface SystemRouteDeps {
  readonly db: Db;
  readonly staleAfterSeconds: number;
  /** Public contact line (ADR 0030); null = the web app shows a generic line. */
  readonly supportContact: string | null;
  /** Guest trial size (ADR 0038); null = off, the login page shows no 「先试试」. */
  readonly guestMessageLimit?: number | null;
  /** Whether the sign-up form shows the code field (ADR 0038). */
  readonly signupCodeRequired?: boolean;
  readonly now?: () => Date;
}

export function registerSystemRoutes(app: FastifyInstance, deps: SystemRouteDeps): void {
  const now = deps.now ?? (() => new Date());
  app.get('/healthz', async (_req, reply) => {
    const health = await getHealth(deps.db, now(), deps.staleAfterSeconds);
    // Return 503 only when the database is unavailable; a stale worker heartbeat only marks the status degraded.
    return reply.code(health.db === 'ok' ? 200 : 503).send(health);
  });
  // Public, before login: only text the owner chose to publish.
  app.get('/site', async () => ({
    supportContact: deps.supportContact,
    guestMessageLimit: deps.guestMessageLimit ?? null,
    signupCodeRequired: deps.signupCodeRequired ?? true,
  }));
}
