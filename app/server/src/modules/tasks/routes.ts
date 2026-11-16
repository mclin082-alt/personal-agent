import {
  confirmGoalRequestSchema,
  confirmProposalRequestSchema,
  createTaskRequestSchema,
  currentMonth,
  editTaskRequestSchema,
  monthSchema,
  type TaskErrorCode,
} from '@pa/domain';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { AppDb } from '../../platform/db.ts';
import { type Identity, requireUser, scopeOf } from '../identity/index.ts';
import { calendarMonth, dashboard } from './dashboard.ts';
import type { TaskResult, Tasks } from './service.ts';

const STATUS: Record<TaskErrorCode, number> = {
  invalid_request: 400,
  not_found: 404,
  invalid_transition: 409,
  already_decided: 409,
  duplicate_task: 409,
  not_reprocessable: 409,
  unauthenticated: 401,
};

const idParams = z.object({ id: z.uuid() });

export interface TaskRouteDeps {
  readonly tasks: Tasks;
  readonly identity: Identity;
  readonly appDb: AppDb;
  readonly now: () => Date;
}

export function sendTaskResult<T>(reply: FastifyReply, r: TaskResult<T>, okStatus = 200) {
  if (!r.ok) return reply.code(STATUS[r.error]).send({ error: r.error });
  return r.value === null ? reply.code(204).send() : reply.code(okStatus).send(r.value);
}

export function registerTaskRoutes(app: FastifyInstance, deps: TaskRouteDeps): void {
  const { tasks } = deps;
  const auth = { preHandler: requireUser(deps.identity) };
  const bad = (reply: FastifyReply) => reply.code(400).send({ error: 'invalid_request' });

  app.post('/proposals/:id/confirm', auth, async (req, reply) => {
    const params = idParams.safeParse(req.params);
    const body = confirmProposalRequestSchema.safeParse(req.body ?? {});
    if (!params.success || !body.success) return bad(reply);
    return sendTaskResult(reply, await tasks.confirm(scopeOf(req), params.data.id, body.data.fields));
  });

  app.post('/proposals/:id/reject', auth, async (req, reply) => {
    const params = idParams.safeParse(req.params);
    if (!params.success) return bad(reply);
    return sendTaskResult(reply, await tasks.reject(scopeOf(req), params.data.id));
  });

  app.get('/dashboard', auth, async (req, reply) => {
    return reply.send(await dashboard(scopeOf(req), deps.appDb, deps.now()));
  });

  app.get('/calendar', auth, async (req, reply) => {
    const raw = (req.query as { month?: string } | undefined)?.month ?? currentMonth(deps.now());
    const month = monthSchema.safeParse(raw);
    if (!month.success) return bad(reply);
    return reply.send(await calendarMonth(scopeOf(req), deps.appDb, month.data));
  });

  app.get('/tasks', auth, async (req, reply) => {
    const all = (req.query as { all?: string } | undefined)?.all === '1';
    return reply.send({ tasks: await tasks.list(scopeOf(req), !all) });
  });

  app.post('/tasks', auth, async (req, reply) => {
    const body = createTaskRequestSchema.safeParse(req.body);
    if (!body.success) return bad(reply);
    // The form goes through the same door as the chat tool (ADR 0039); a duplicate is refused.
    const r = await tasks.saveNew(scopeOf(req), {
      fields: body.data.fields,
      repeat: body.data.repeat ?? null,
      source: { kind: 'form' },
      onDuplicate: 'refuse',
    });
    if (!r.ok) return sendTaskResult(reply, r);
    const added = r.value.kind === 'added' ? r.value.tasks : [r.value.task];
    // The first item answers the old shape; `tasks` lists every occurrence of a repeat.
    return reply.code(201).send({ ...added[0], tasks: added });
  });

  app.patch('/tasks/:id', auth, async (req, reply) => {
    const params = idParams.safeParse(req.params);
    const body = editTaskRequestSchema.safeParse(req.body);
    if (!params.success || !body.success) return bad(reply);
    const r = await tasks.saveEdit(scopeOf(req), params.data.id, body.data.fields, { kind: 'form' });
    return sendTaskResult(reply, r.ok ? { ok: true, value: r.value.task } : r);
  });

  // 「撤销」 under a reply (N17): the student's message whose added items are removed.
  app.post('/messages/:id/undo', auth, async (req, reply) => {
    const params = idParams.safeParse(req.params);
    if (!params.success) return bad(reply);
    return sendTaskResult(reply, await tasks.undoMessage(scopeOf(req), params.data.id));
  });

  app.post('/tasks/:id/cancel', auth, async (req, reply) => {
    const params = idParams.safeParse(req.params);
    if (!params.success) return bad(reply);
    return sendTaskResult(reply, await tasks.apply(scopeOf(req), params.data.id, 'cancel'));
  });

  app.post('/tasks/:id/done', auth, async (req, reply) => {
    const params = idParams.safeParse(req.params);
    if (!params.success) return bad(reply);
    return sendTaskResult(reply, await tasks.apply(scopeOf(req), params.data.id, 'mark_done'));
  });

  // Goals (ADR 0024).
  app.get('/goals', auth, async (req, reply) => {
    return reply.send({ goals: await tasks.listGoals(scopeOf(req)) });
  });

  app.get('/goals/:id/tasks', auth, async (req, reply) => {
    const params = idParams.safeParse(req.params);
    if (!params.success) return bad(reply);
    const r = await tasks.goalTasks(scopeOf(req), params.data.id);
    return sendTaskResult(reply, r.ok ? { ok: true, value: { tasks: r.value } } : r);
  });

  app.post('/goals/:id/confirm', auth, async (req, reply) => {
    const params = idParams.safeParse(req.params);
    const body = confirmGoalRequestSchema.safeParse(req.body ?? {});
    if (!params.success || !body.success) return bad(reply);
    return sendTaskResult(reply, await tasks.confirmGoal(scopeOf(req), params.data.id, body.data.plan));
  });

  app.post('/goals/:id/reject', auth, async (req, reply) => {
    const params = idParams.safeParse(req.params);
    if (!params.success) return bad(reply);
    return sendTaskResult(reply, await tasks.rejectGoal(scopeOf(req), params.data.id));
  });

  for (const [path, status] of [
    ['done', 'done'],
    ['drop', 'dropped'],
  ] as const) {
    app.post(`/goals/:id/${path}`, auth, async (req, reply) => {
      const params = idParams.safeParse(req.params);
      if (!params.success) return bad(reply);
      return sendTaskResult(reply, await tasks.closeGoal(scopeOf(req), params.data.id, status));
    });
  }
}
