import { type ChannelErrorCode, wechatConnectPollRequestSchema } from '@pa/domain';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { type Identity, requireAccount, requireUser, scopeOf } from '../identity/index.ts';
import type { ChannelResult, Channels } from './service.ts';

const STATUS: Record<ChannelErrorCode, number> = {
  invalid_request: 400,
  unavailable: 503,
  upstream_failed: 502,
};

function send<T>(reply: FastifyReply, r: ChannelResult<T>) {
  return r.ok ? reply.send(r.value) : reply.code(STATUS[r.error]).send({ error: r.error });
}

export function registerChannelRoutes(
  app: FastifyInstance,
  deps: { channels: Channels; identity: Identity },
): void {
  const { channels } = deps;
  const auth = { preHandler: requireUser(deps.identity) };
  // Connecting WeChat needs an account, not a guest trial (ADR 0038).
  const account = { preHandler: requireAccount(deps.identity) };

  app.get('/channels/wechat', auth, async (req, reply) => reply.send(await channels.status(scopeOf(req))));

  /** Starts (or returns the running) connect attempt: a QR code the student scans in WeChat. */
  app.post('/channels/wechat/connect', account, async (req, reply) =>
    send(reply, await channels.startConnect(scopeOf(req))),
  );

  /** One poll of the attempt; waits a while on WeChat, so the page can call it in a loop. */
  app.post('/channels/wechat/connect/poll', account, async (req, reply) => {
    const body = wechatConnectPollRequestSchema.safeParse(req.body ?? {});
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' });
    return send(reply, await channels.pollConnect(scopeOf(req), body.data.verifyCode));
  });

  app.post('/channels/wechat/disconnect', auth, async (req, reply) => {
    await channels.disconnect(scopeOf(req));
    return reply.send({ ok: true });
  });
}
