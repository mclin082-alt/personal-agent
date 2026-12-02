import { proactiveFeedbackInputSchema, proactiveSettingsSchema } from '@pa/domain';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type Identity, requireUser, scopeOf } from '../identity/index.ts';
import type { Proactive } from './service.ts';

const idParams = z.object({ id: z.uuid() });

/** Settings → 主动找你 and the chat's 「有用 · 没用」 (ADR 0041). Only students on the list can change anything. */
export function registerProactiveRoutes(
  app: FastifyInstance,
  deps: { proactive: Proactive; identity: Identity },
): void {
  const { proactive } = deps;
  const auth = { preHandler: requireUser(deps.identity) };

  app.get('/proactive', auth, async (req, reply) => reply.send(await proactive.state(scopeOf(req))));

  app.put('/proactive/settings', auth, async (req, reply) => {
    const b = proactiveSettingsSchema.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'invalid_request' });
    const r = await proactive.setSettings(scopeOf(req), b.data);
    return r === 'not_enabled' ? reply.code(404).send({ error: 'not_found' }) : reply.send(r);
  });

  app.post('/proactive/look', auth, async (req, reply) => {
    const r = await proactive.requestLook(scopeOf(req));
    if (r === 'not_enabled') return reply.code(404).send({ error: 'not_found' });
    if (r === 'off') return reply.code(409).send({ error: 'off' });
    if (r === 'limit') return reply.code(429).send({ error: 'limit' });
    return reply.code(202).send({ queued: true });
  });

  app.post('/proactive/runs/:id/opened', auth, async (req, reply) => {
    const p = idParams.safeParse(req.params);
    if (!p.success) return reply.code(404).send({ error: 'not_found' });
    return (await proactive.opened(scopeOf(req), p.data.id))
      ? reply.code(204).send()
      : reply.code(404).send({ error: 'not_found' });
  });

  app.post('/proactive/runs/:id/feedback', auth, async (req, reply) => {
    const p = idParams.safeParse(req.params);
    const b = proactiveFeedbackInputSchema.safeParse(req.body);
    if (!p.success) return reply.code(404).send({ error: 'not_found' });
    if (!b.success) return reply.code(400).send({ error: 'invalid_request' });
    return (await proactive.feedback(scopeOf(req), p.data.id, b.data.feedback))
      ? reply.code(204).send()
      : reply.code(404).send({ error: 'not_found' });
  });
}
