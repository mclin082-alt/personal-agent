import type { FastifyInstance } from 'fastify';
import { type Identity, requireUser, scopeOf } from '../identity/index.ts';
import { type PushTest, pushTestRequestSchema } from './service.ts';

export function registerPushRoutes(app: FastifyInstance, deps: { push: PushTest; identity: Identity }): void {
  const { push } = deps;
  const auth = { preHandler: requireUser(deps.identity) };

  app.get('/push/test', auth, async (req, reply) =>
    reply.send({ publicKey: push.publicKey, last: push.last(scopeOf(req).userId) }),
  );

  app.post('/push/test', auth, async (req, reply) => {
    const b = pushTestRequestSchema.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'invalid_body' });
    const r = push.schedule(scopeOf(req).userId, b.data.subscription, b.data.delaySeconds);
    if (r === 'off') return reply.code(503).send({ error: 'push_off' });
    if (r === 'busy') return reply.code(409).send({ error: 'push_test_pending' });
    return reply.code(202).send({ last: push.last(scopeOf(req).userId) });
  });
}
