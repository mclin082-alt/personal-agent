import { MEMORY_NAMES, memoryDocInputSchema } from '@pa/domain';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type Identity, requireUser, scopeOf } from '../identity/index.ts';
import type { Memory } from './service.ts';

const nameParams = z.object({ name: z.enum(MEMORY_NAMES) });

export function registerMemoryRoutes(
  app: FastifyInstance,
  deps: { memory: Memory; identity: Identity },
): void {
  const { memory } = deps;
  const auth = { preHandler: requireUser(deps.identity) };

  app.get('/memories', auth, async (req, reply) => reply.send({ memories: await memory.list(scopeOf(req)) }));

  // The memory document (ADR 0043): the student saves the whole text. 409 when the model (or
  // another tab) changed it since it was loaded; the current text comes back.
  app.put('/memories/memory', auth, async (req, reply) => {
    const b = memoryDocInputSchema.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'invalid_body' });
    const r = await memory.saveDocument(scopeOf(req), b.data.body, b.data.version);
    return r.ok
      ? reply.send({ memory: r.memory })
      : reply.code(409).send({ error: 'memory_changed', memory: r.memory });
  });

  app.delete('/memories/:name', auth, async (req, reply) => {
    const p = nameParams.safeParse(req.params);
    if (!p.success) return reply.code(404).send({ error: 'not_found' });
    return (await memory.remove(scopeOf(req), p.data.name))
      ? reply.code(204).send()
      : reply.code(404).send({ error: 'not_found' });
  });
}
