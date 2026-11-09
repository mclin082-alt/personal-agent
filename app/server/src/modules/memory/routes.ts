import { MEMORY_NAMES } from '@pa/domain';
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

  app.delete('/memories/:name', auth, async (req, reply) => {
    const p = nameParams.safeParse(req.params);
    if (!p.success) return reply.code(404).send({ error: 'not_found' });
    return (await memory.remove(scopeOf(req), p.data.name))
      ? reply.code(204).send()
      : reply.code(404).send({ error: 'not_found' });
  });
}
