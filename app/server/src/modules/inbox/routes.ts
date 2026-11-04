import { sendMessageRequestSchema } from '@pa/domain';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type Identity, requireUser, scopeOf } from '../identity/index.ts';
import type { Inbox } from './service.ts';

const idParams = z.object({ id: z.uuid() });

export function registerInboxRoutes(app: FastifyInstance, deps: { inbox: Inbox; identity: Identity }): void {
  const { inbox } = deps;
  const auth = { preHandler: requireUser(deps.identity) };

  app.post('/messages', auth, async (req, reply) => {
    const body = sendMessageRequestSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' });
    const result = await inbox.send(scopeOf(req), body.data.text);
    return reply.code(result.duplicate ? 200 : 202).send(result);
  });

  app.get('/conversation', auth, async (req, reply) => {
    return reply.send({ messages: await inbox.conversation(scopeOf(req)) });
  });

  app.post('/messages/:id/reprocess', auth, async (req, reply) => {
    const params = idParams.safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: 'invalid_request' });
    if (!(await inbox.reprocess(scopeOf(req), params.data.id))) {
      return reply.code(409).send({ error: 'not_reprocessable' });
    }
    return reply.code(202).send({ ok: true });
  });
}
