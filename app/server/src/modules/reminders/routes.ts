import {
  reminderSettingsSchema,
  subscribeRequestSchema,
  taskAlertRequestSchema,
  unsubscribeRequestSchema,
} from '@pa/domain';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { type Identity, requireAccount, requireUser, scopeOf } from '../identity/index.ts';
import { sendTaskResult, type Tasks } from '../tasks/index.ts';
import type { Reminders } from './service.ts';

const idParams = z.object({ id: z.uuid() });

export function registerReminderRoutes(
  app: FastifyInstance,
  deps: { reminders: Reminders; tasks: Tasks; identity: Identity },
): void {
  const { reminders } = deps;
  const auth = { preHandler: requireUser(deps.identity) };
  // Notifications need an account (ADR 0038): a guest's home-screen app would not share the session.
  const account = { preHandler: requireAccount(deps.identity) };
  const bad = (reply: FastifyReply) => reply.code(400).send({ error: 'invalid_request' });

  app.get('/reminders', auth, async (req, reply) => reply.send(await reminders.state(scopeOf(req))));

  app.post('/reminders/subscribe', account, async (req, reply) => {
    const b = subscribeRequestSchema.safeParse(req.body);
    if (!b.success) return bad(reply);
    const r = await reminders.subscribe(scopeOf(req), b.data.subscription, b.data.label);
    if (r === 'off') return reply.code(503).send({ error: 'push_off' });
    if (r === 'bad_endpoint') return bad(reply);
    return reply.send(await reminders.state(scopeOf(req)));
  });

  app.post('/reminders/unsubscribe', auth, async (req, reply) => {
    const b = unsubscribeRequestSchema.safeParse(req.body);
    if (!b.success) return bad(reply);
    await reminders.unsubscribe(scopeOf(req), b.data.endpoint);
    return reply.send(await reminders.state(scopeOf(req)));
  });

  app.delete('/reminders/devices/:id', auth, async (req, reply) => {
    const p = idParams.safeParse(req.params);
    if (!p.success) return bad(reply);
    await reminders.removeDevice(scopeOf(req), p.data.id);
    return reply.send(await reminders.state(scopeOf(req)));
  });

  app.put('/reminders/settings', auth, async (req, reply) => {
    const b = reminderSettingsSchema.safeParse(req.body);
    if (!b.success) return bad(reply);
    return reply.send(await reminders.setSettings(scopeOf(req), b.data));
  });

  app.post('/reminders/test', account, async (req, reply) => {
    const r = await reminders.test(scopeOf(req));
    if (r === 'off') return reply.code(503).send({ error: 'push_off' });
    if (r === 'no_device') return reply.code(409).send({ error: 'no_device' });
    return reply.send(r);
  });

  app.post('/reminders/:id/opened', auth, async (req, reply) => {
    const p = idParams.safeParse(req.params);
    if (!p.success) return bad(reply);
    await reminders.opened(scopeOf(req), p.data.id);
    return reply.code(204).send();
  });

  app.put('/tasks/:id/alert', auth, async (req, reply) => {
    const p = idParams.safeParse(req.params);
    const b = taskAlertRequestSchema.safeParse(req.body);
    if (!p.success || !b.success) return bad(reply);
    return sendTaskResult(reply, await deps.tasks.setAlert(scopeOf(req), p.data.id, b.data.alertMinutes));
  });
}
