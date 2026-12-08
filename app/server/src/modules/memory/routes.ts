import {
  ALIGNMENT_MAX_CHARS,
  DAILY_MAX_CHARS,
  EDITABLE_MEMORIES,
  hasSensitive,
  isDay,
  MEMORY_MAX_CHARS,
  MEMORY_NAMES,
  memoryDocInputSchema,
  PAGE_MAX_CHARS,
  pageInputSchema,
  parseLayerPath,
} from '@pa/domain';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type Identity, requireUser, scopeOf } from '../identity/index.ts';
import type { Memory } from './service.ts';

const nameParams = z.object({ name: z.enum(MEMORY_NAMES) });
const editableParams = z.object({ name: z.enum(EDITABLE_MEMORIES) });

export function registerMemoryRoutes(
  app: FastifyInstance,
  deps: { memory: Memory; identity: Identity },
): void {
  const { memory } = deps;
  const auth = { preHandler: requireUser(deps.identity) };

  app.get('/memories', auth, async (req, reply) => reply.send({ memories: await memory.list(scopeOf(req)) }));

  // The memory document (ADR 0043) and the assistant's own files (ADR 0045): the person saves the
  // whole text; empty text deletes it (an own file goes back to its default). 409 when the model
  // (or another tab) changed it since it was loaded; the current text comes back.
  app.put('/memories/:name', auth, async (req, reply) => {
    const p = editableParams.safeParse(req.params);
    if (!p.success) return reply.code(404).send({ error: 'not_found' });
    const b = memoryDocInputSchema.safeParse(req.body);
    if (!b.success || b.data.body.trim().length > MEMORY_MAX_CHARS[p.data.name])
      return reply.code(400).send({ error: 'invalid_body' });
    // ADR 0048 (Muse 1.6): passwords, codes, card and ID numbers never go into memory.
    if (hasSensitive(b.data.body)) return reply.code(422).send({ error: 'sensitive' });
    const r = await memory.saveDocument(scopeOf(req), p.data.name, b.data.body, b.data.version);
    return r.ok
      ? reply.send({ memory: r.memory })
      : reply.code(409).send({ error: 'memory_changed', memory: r.memory });
  });

  // The trail (ADR 0046): every change, per day; the person may delete a day.
  app.get('/memory-log', auth, async (req, reply) => reply.send({ days: await memory.log(scopeOf(req)) }));

  app.delete('/memory-log/:day', auth, async (req, reply) => {
    const p = z.object({ day: z.string().refine(isDay) }).safeParse(req.params);
    if (!p.success) return reply.code(404).send({ error: 'not_found' });
    return (await memory.removeLogDay(scopeOf(req), p.data.day))
      ? reply.code(204).send()
      : reply.code(404).send({ error: 'not_found' });
  });

  // ADR 0048: the files of the new layers (bank, people, groups, dreams). Pages and the synthesis
  // are saved as a whole text; pages, nights and the synthesis can be deleted. Path in `?path=`.
  app.get('/memory-files', auth, async (req, reply) =>
    reply.send({ files: await memory.files(scopeOf(req)) }),
  );

  const pathQuery = z.object({ path: z.string().max(200) });
  app.put('/memory-files', auth, async (req, reply) => {
    const q = pathQuery.safeParse(req.query);
    const where = q.success ? parseLayerPath(q.data.path) : null;
    if (!where || where.kind === 'dream') return reply.code(404).send({ error: 'not_found' });
    const b = pageInputSchema.safeParse(req.body);
    const max =
      where.kind === 'alignment'
        ? ALIGNMENT_MAX_CHARS
        : where.kind === 'daily'
          ? DAILY_MAX_CHARS
          : PAGE_MAX_CHARS;
    if (!b.success || b.data.body.trim().length > max) return reply.code(400).send({ error: 'invalid_body' });
    if (hasSensitive(b.data.body)) return reply.code(422).send({ error: 'sensitive' });
    const r = await memory.savePage(scopeOf(req), where.kind, where.name, b.data.body, b.data.version);
    return r.ok
      ? reply.send({ file: r.file })
      : reply.code(409).send({ error: 'memory_changed', file: r.file });
  });

  app.delete('/memory-files', auth, async (req, reply) => {
    const q = pathQuery.safeParse(req.query);
    const where = q.success ? parseLayerPath(q.data.path) : null;
    if (!where) return reply.code(404).send({ error: 'not_found' });
    return (await memory.removePage(scopeOf(req), where.kind, where.name))
      ? reply.code(204).send()
      : reply.code(404).send({ error: 'not_found' });
  });

  app.delete('/memories/:name', auth, async (req, reply) => {
    const p = nameParams.safeParse(req.params);
    if (!p.success) return reply.code(404).send({ error: 'not_found' });
    return (await memory.remove(scopeOf(req), p.data.name))
      ? reply.code(204).send()
      : reply.code(404).send({ error: 'not_found' });
  });
}
