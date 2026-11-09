import type { LuckinErrorCode } from '@pa/domain';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { type Identity, requireUser, scopeOf } from '../identity/index.ts';
import type { Luckin, LuckinResult } from './service.ts';

const STATUS: Record<LuckinErrorCode, number> = {
  invalid_request: 400,
  not_found: 404,
  preview_expired: 409,
  not_previewed: 409,
  unavailable: 503,
};

const idParams = z.object({ id: z.uuid() });

function send<T>(reply: FastifyReply, r: LuckinResult<T>) {
  return r.ok ? reply.send(r.value) : reply.code(STATUS[r.error]).send({ error: r.error });
}

export function registerLuckinRoutes(
  app: FastifyInstance,
  deps: { luckin: Luckin; identity: Identity },
): void {
  const { luckin } = deps;
  const auth = { preHandler: requireUser(deps.identity) };
  const bad = (reply: FastifyReply) => reply.code(400).send({ error: 'invalid_request' });

  app.get('/luckin/orders', auth, async (req, reply) =>
    reply.send({ orders: await luckin.list(scopeOf(req)) }),
  );

  /** The card's one button: creates the order from the stored preview, at most once. */
  app.post('/luckin/orders/:id/confirm', auth, async (req, reply) => {
    const p = idParams.safeParse(req.params);
    if (!p.success) return bad(reply);
    return send(reply, await luckin.confirm(scopeOf(req), p.data.id));
  });

  app.post('/luckin/orders/:id/refresh', auth, async (req, reply) => {
    const p = idParams.safeParse(req.params);
    if (!p.success) return bad(reply);
    return send(reply, await luckin.refreshPreview(scopeOf(req), p.data.id));
  });

  app.get('/luckin/orders/:id/status', auth, async (req, reply) => {
    const p = idParams.safeParse(req.params);
    if (!p.success) return bad(reply);
    return send(reply, await luckin.status(scopeOf(req), p.data.id));
  });
}
