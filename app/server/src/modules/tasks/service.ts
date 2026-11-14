import {
  DEFAULT_ALERT_MINUTES,
  dedupeKey,
  expandGoalPlan,
  type FieldConfidence,
  type GoalPlan,
  type GoalView,
  goalPlanSchema,
  goalProgress,
  initialStateOnConfirm,
  nextGoalTask,
  type ProposalDraft,
  type ProposalView,
  sameTaskFields,
  type TaskErrorCode,
  type TaskEvent,
  type TaskFields,
  type TaskView,
  transition,
  withStart,
} from '@pa/domain';
import { type AppDb, type Tx, withUserScope } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';
import * as goalsRepo from './goals-repo.ts';
import * as repo from './repo.ts';

/**
 * Tasks and proposals (F05, F06). A task exists only after the student confirms; every state
 * change goes through the domain state machine with actor = user or system, never the model.
 */
export type TaskResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: TaskErrorCode };
const fail = (error: TaskErrorCode) => ({ ok: false, error }) as const;

export interface NewProposal {
  readonly messageId: string;
  readonly draft: Extract<ProposalDraft, { kind: 'proposal' }>;
  /** A question proposal this one answers; it is marked superseded. */
  readonly supersedes: string | null;
  /** Order within the message when one message holds several new items (chat round 2). */
  readonly seq?: number;
}

/** A card still waiting for the student, with when it was made (chat round 2). */
export interface OpenCard {
  readonly proposal: ProposalView;
  readonly createdAt: Date;
}

export interface Tasks {
  /** Idempotent per message. Applies task-level dedup: an open task with the same key becomes the target. */
  createProposal(scope: UserScope, p: NewProposal): Promise<ProposalView>;
  confirm(scope: UserScope, proposalId: string, edited?: TaskFields): Promise<TaskResult<TaskView>>;
  reject(scope: UserScope, proposalId: string): Promise<TaskResult<null>>;
  proposalViews(scope: UserScope, ids: readonly string[]): Promise<Map<string, ProposalView>>;
  /** Cards still waiting for the student since `since`, newest first, at most `limit`. */
  openCards(scope: UserScope, since: Date, limit: number): Promise<OpenCard[]>;
  /**
   * Changes a card still waiting for the student (chat round 2: "到十一点半" changes the card in
   * place). The fields come from `planEdit`; a card that now has its time no longer asks.
   */
  editProposal(scope: UserScope, proposalId: string, fields: TaskFields): Promise<TaskResult<ProposalView>>;
  /** For answers to a question: the proposal (and its message) still waiting on one. */
  openQuestion(scope: UserScope, since: Date): Promise<{ proposalId: string; messageId: string } | null>;
  list(scope: UserScope, openOnly: boolean): Promise<TaskView[]>;
  createManual(scope: UserScope, fields: TaskFields): Promise<TaskResult<TaskView>>;
  edit(scope: UserScope, taskId: string, fields: TaskFields): Promise<TaskResult<TaskView>>;
  /**
   * When to notify for this item (ADR 0035 round 2): an ordinary field, set from the task's
   * 提醒 row. Not a state change, so not through the state machine. Open tasks only.
   */
  setAlert(scope: UserScope, taskId: string, alertMinutes: number | null): Promise<TaskResult<TaskView>>;
  apply(
    scope: UserScope,
    taskId: string,
    event: Extract<TaskEvent, 'cancel' | 'mark_done'>,
  ): Promise<TaskResult<TaskView>>;

  // Goals (ADR 0024). A goal's tasks are created only when the student confirms its plan.
  /** Idempotent per message. */
  createGoalProposal(scope: UserScope, p: { messageId: string; plan: GoalPlan }): Promise<GoalView>;
  listGoals(scope: UserScope): Promise<GoalView[]>;
  goalTasks(scope: UserScope, goalId: string): Promise<TaskResult<TaskView[]>>;
  /** Proposed → active; creates the plan's tasks. An edited plan replaces the proposed one. */
  confirmGoal(scope: UserScope, goalId: string, edited?: GoalPlan): Promise<TaskResult<GoalView>>;
  rejectGoal(scope: UserScope, goalId: string): Promise<TaskResult<null>>;
  /** Active → done or dropped; open tasks still ahead are cancelled. */
  closeGoal(scope: UserScope, goalId: string, status: 'done' | 'dropped'): Promise<TaskResult<GoalView>>;
}

export function taskView(t: repo.TaskRow): TaskView {
  return {
    id: t.id,
    type: t.type,
    title: t.title,
    dueAt: t.dueAt ? t.dueAt.toISOString() : null,
    startAt: t.startAt ? t.startAt.toISOString() : null,
    location: t.location,
    requirements: t.requirements,
    goalId: t.goalId,
    repeat: t.repeatLabel,
    alertMinutes: t.alertMinutes,
    state: t.state,
    evidenceLevel: t.evidenceLevel,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

export function goalView(g: goalsRepo.GoalRow, tasks: readonly TaskView[], now: Date): GoalView {
  const done = tasks
    .filter((t) => t.state === 'completed')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return {
    id: g.id,
    status: g.status,
    plan: goalPlanSchema.parse(g.plan),
    messageId: g.messageId,
    createdAt: g.createdAt.toISOString(),
    progress: goalProgress(tasks, now),
    next: nextGoalTask(tasks, now),
    lastDone: done[0] ?? null,
  };
}

export function proposalView(p: repo.ProposalRow): ProposalView {
  return {
    id: p.id,
    status: p.status,
    fields: withStart(p.extracted as TaskFields),
    confidence: p.fieldConfidence as FieldConfidence,
    needsInfo: p.needsInfo === 'yes',
    question: p.question,
    targetTaskId: p.targetTaskId,
    taskId: p.taskId,
  };
}

/**
 * An update keeps what the new notice does not mention. Type and normalized title are part of
 * the dedup key that matched, so the existing wording is kept.
 */
function mergeUpdate(existing: TaskFields, incoming: TaskFields): TaskFields {
  return {
    type: existing.type,
    title: existing.title,
    dueAt: incoming.dueAt ?? existing.dueAt,
    // Start and end belong together: a new end without a start makes it a plain deadline.
    startAt: incoming.dueAt ? incoming.startAt : existing.startAt,
    location: incoming.location ?? existing.location,
    requirements: incoming.requirements ?? existing.requirements,
    // Only a notice that says when to notify changes it.
    alertMinutes: incoming.alertMinutes !== undefined ? incoming.alertMinutes : existing.alertMinutes,
  };
}

function isUniqueViolation(err: unknown, constraint: string): boolean {
  let e: unknown = err;
  for (let i = 0; i < 3 && e && typeof e === 'object'; i++) {
    const pgErr = e as { code?: string; constraint?: string; cause?: unknown };
    if (pgErr.code === '23505' && pgErr.constraint === constraint) return true;
    e = pgErr.cause;
  }
  return false;
}

/** Goal tasks dedup within their goal, so two goals may share a habit on the same day. */
export function goalTaskKey(goalId: string, fields: Pick<TaskFields, 'type' | 'title' | 'dueAt'>): string {
  return `goal:${goalId}|${dedupeKey(fields)}`;
}

export class Abort extends Error {
  constructor(readonly code: TaskErrorCode) {
    super(code);
  }
}

export function createTasks(opts: {
  appDb: AppDb;
  now?: () => Date;
  /**
   * The student's default alert for new items (ADR 0035 round 2), read in the same transaction.
   * Absent (tests, notifications off) = DEFAULT_ALERT_MINUTES.
   */
  defaultAlert?: (scope: UserScope, tx: Tx) => Promise<number | null>;
}): Tasks {
  const db = opts.appDb;
  const now = opts.now ?? (() => new Date());
  const defaultAlert = opts.defaultAlert ?? (async () => DEFAULT_ALERT_MINUTES);

  /** Fields with the alert filled in: what the input said, else the student's default. */
  async function withAlert(
    scope: UserScope,
    tx: Tx,
    fields: TaskFields,
  ): Promise<TaskFields & { alertMinutes: number | null }> {
    return {
      ...fields,
      alertMinutes: fields.alertMinutes !== undefined ? fields.alertMinutes : await defaultAlert(scope, tx),
    };
  }

  /** Runs fn; Abort becomes a result, a dedup race becomes duplicate_task. */
  async function run<T>(scope: UserScope, fn: (tx: Tx) => Promise<T>): Promise<TaskResult<T>> {
    try {
      return { ok: true, value: await withUserScope(db, scope, fn) };
    } catch (err) {
      if (err instanceof Abort) return fail(err.code);
      if (isUniqueViolation(err, 'tasks_user_open_dedupe_idx')) return fail('duplicate_task');
      throw err;
    }
  }

  async function applyTransition(
    scope: UserScope,
    tx: Tx,
    task: repo.TaskRow,
    event: TaskEvent,
    set: Partial<Parameters<typeof repo.updateTask>[3]> = {},
  ): Promise<repo.TaskRow> {
    const t = transition(task.state, event, 'user');
    if (!t.ok) throw new Abort('invalid_transition');
    const at = now();
    const updated = await repo.updateTask(scope, tx, task.id, {
      ...set,
      state: t.to,
      ...(t.evidence ? { evidenceLevel: t.evidence } : {}),
      updatedAt: at,
    });
    await repo.insertTaskEvent(scope, tx, {
      taskId: task.id,
      actor: 'user',
      event,
      from: task.state,
      to: t.to,
      at,
    });
    return updated;
  }

  async function createTask(scope: UserScope, tx: Tx, fields: TaskFields, sourceMessageId: string | null) {
    const initial = initialStateOnConfirm('user');
    if (!initial.ok) throw new Abort('invalid_transition');
    const at = now();
    const task = await repo.insertTask(scope, tx, {
      fields: await withAlert(scope, tx, fields),
      state: initial.to,
      dedupeKey: dedupeKey(fields),
      sourceMessageId,
      now: at,
    });
    await repo.insertTaskEvent(scope, tx, {
      taskId: task.id,
      actor: 'user',
      event: 'confirm',
      from: null,
      to: initial.to,
      at,
    });
    return task;
  }

  return {
    async createProposal(scope, p) {
      return withUserScope(db, scope, async (tx) => {
        const seq = p.seq ?? 0;
        const existing = await repo.getProposalByMessage(scope, tx, p.messageId, seq);
        if (existing) return proposalView(existing);
        const target = await repo.findOpenTaskByKey(scope, tx, dedupeKey(p.draft.fields));
        let fields: TaskFields = p.draft.fields;
        let status: repo.ProposalRow['status'] = 'pending';
        if (target) {
          const current = repo.fieldsOf(target);
          fields = mergeUpdate(current, fields);
          if (sameTaskFields(fields, current) && fields.alertMinutes === current.alertMinutes) {
            status = 'duplicate';
          }
        } else {
          // A new item shows on its card when it will notify (the student's default if not said).
          fields = await withAlert(scope, tx, fields);
        }
        if (p.supersedes) {
          const old = await repo.getProposal(scope, tx, p.supersedes, true);
          if (old?.status === 'pending') {
            await repo.setProposalStatus(scope, tx, old.id, { status: 'superseded', decidedAt: now() });
          }
        }
        const row = await repo.insertProposal(scope, tx, {
          messageId: p.messageId,
          seq,
          extracted: fields,
          fieldConfidence: p.draft.confidence,
          needsInfo: p.draft.needsInfo ? 'yes' : 'no',
          question: p.draft.question,
          status,
          targetTaskId: target?.id ?? null,
          taskId: status === 'duplicate' ? (target?.id ?? null) : null,
          createdAt: now(),
        });
        return proposalView(row);
      });
    },

    async confirm(scope, proposalId, edited) {
      return run(scope, async (tx) => {
        const p = await repo.getProposal(scope, tx, proposalId, true);
        if (!p) throw new Abort('not_found');
        if (p.status !== 'pending') throw new Abort('already_decided');
        const fields = edited ?? withStart(p.extracted as TaskFields);
        const at = now();
        // The target may have closed since the proposal was made; then a new task is created.
        let target = p.targetTaskId ? await repo.getTask(scope, tx, p.targetTaskId, true) : null;
        if (target && target.open === null) target = null;
        // Dedup again at confirm time (F06): an edit can make it match another open task.
        const sameKey = await repo.findOpenTaskByKey(scope, tx, dedupeKey(fields));
        if (!target && sameKey) target = sameKey;
        const task = target
          ? await applyTransition(scope, tx, target, 'edit', {
              ...repo.fieldColumns(fields),
              dedupeKey: dedupeKey(fields),
            })
          : await createTask(scope, tx, fields, p.messageId);
        await repo.setProposalStatus(scope, tx, p.id, {
          status: edited ? 'edited' : 'accepted',
          decidedAt: at,
          taskId: task.id,
        });
        return taskView(task);
      });
    },

    async reject(scope, proposalId) {
      return run(scope, async (tx) => {
        const p = await repo.getProposal(scope, tx, proposalId, true);
        if (!p) throw new Abort('not_found');
        if (p.status !== 'pending') throw new Abort('already_decided');
        await repo.setProposalStatus(scope, tx, p.id, { status: 'rejected', decidedAt: now() });
        return null;
      });
    },

    async proposalViews(scope, ids) {
      const rows = await withUserScope(db, scope, (tx) => repo.getProposals(scope, tx, ids));
      return new Map(rows.map((r) => [r.id, proposalView(r)]));
    },

    async openCards(scope, since, limit) {
      const rows = await withUserScope(db, scope, (tx) => repo.openCards(scope, tx, since, limit));
      return rows.map((r) => ({ proposal: proposalView(r), createdAt: r.createdAt }));
    },

    async editProposal(scope, proposalId, fields) {
      return run(scope, async (tx) => {
        const p = await repo.getProposal(scope, tx, proposalId, true);
        if (!p) throw new Abort('not_found');
        if (p.status !== 'pending') throw new Abort('already_decided');
        // What the student said is known: the card's fields count as sure, and a card with a
        // title and a time no longer waits on a question.
        const sure = (v: unknown) => (v ? 0.9 : 0);
        const complete = !!fields.title && fields.title !== '待补充' && !!fields.dueAt;
        // Stored like a new card: times as UTC ISO strings.
        const iso = (v: string | null | undefined) => (v ? new Date(v).toISOString() : null);
        const row = await repo.updateProposalFields(scope, tx, p.id, {
          extracted: { ...fields, dueAt: iso(fields.dueAt), startAt: iso(fields.startAt) },
          fieldConfidence: {
            type: 0.9,
            title: sure(fields.title),
            due_at: sure(fields.dueAt),
            location: sure(fields.location),
          },
          needsInfo: complete ? 'no' : 'yes',
          question: complete ? null : p.question,
        });
        return proposalView(row);
      });
    },

    async openQuestion(scope, since) {
      const p = await withUserScope(db, scope, (tx) => repo.latestOpenQuestion(scope, tx, since));
      return p ? { proposalId: p.id, messageId: p.messageId } : null;
    },

    async list(scope, openOnly) {
      const rows = await withUserScope(db, scope, (tx) => repo.listTasks(scope, tx, openOnly));
      return rows.map(taskView);
    },

    async createManual(scope, fields) {
      return run(scope, async (tx) => {
        if (await repo.findOpenTaskByKey(scope, tx, dedupeKey(fields))) throw new Abort('duplicate_task');
        return taskView(await createTask(scope, tx, fields, null));
      });
    },

    async edit(scope, taskId, fields) {
      return run(scope, async (tx) => {
        const task = await repo.getTask(scope, tx, taskId, true);
        if (!task) throw new Abort('not_found');
        const key = task.goalId ? goalTaskKey(task.goalId, fields) : dedupeKey(fields);
        const other = await repo.findOpenTaskByKey(scope, tx, key);
        if (other && other.id !== task.id) throw new Abort('duplicate_task');
        const updated = await applyTransition(scope, tx, task, 'edit', {
          ...repo.fieldColumns(fields),
          dedupeKey: key,
        });
        return taskView(updated);
      });
    },

    async setAlert(scope, taskId, alertMinutes) {
      return run(scope, async (tx) => {
        const task = await repo.getTask(scope, tx, taskId, true);
        if (!task) throw new Abort('not_found');
        if (task.open === null) throw new Abort('invalid_transition');
        return taskView(await repo.setTaskAlert(scope, tx, task.id, { alertMinutes, updatedAt: now() }));
      });
    },

    async apply(scope, taskId, event) {
      return run(scope, async (tx) => {
        const task = await repo.getTask(scope, tx, taskId, true);
        if (!task) throw new Abort('not_found');
        return taskView(await applyTransition(scope, tx, task, event));
      });
    },

    async createGoalProposal(scope, p) {
      return withUserScope(db, scope, async (tx) => {
        const existing = await goalsRepo.getGoalByMessage(scope, tx, p.messageId);
        if (existing) return goalView(existing, [], now());
        // A new plan replaces any plan still waiting (the student asked for changes in chat).
        for (const g of await goalsRepo.listGoals(scope, tx)) {
          if (g.status === 'proposed') {
            await goalsRepo.updateGoal(scope, tx, g.id, { status: 'rejected', updatedAt: now() });
          }
        }
        const row = await goalsRepo.insertGoal(scope, tx, {
          messageId: p.messageId,
          plan: p.plan,
          status: 'proposed',
          now: now(),
        });
        return goalView(row, [], now());
      });
    },

    async listGoals(scope) {
      return withUserScope(db, scope, async (tx) => {
        const rows = await goalsRepo.listGoals(scope, tx);
        const tasks = (
          await repo.tasksOfGoals(
            scope,
            tx,
            rows.map((g) => g.id),
          )
        ).map(taskView);
        const at = now();
        return rows.map((g) =>
          goalView(
            g,
            tasks.filter((t) => t.goalId === g.id),
            at,
          ),
        );
      });
    },

    async goalTasks(scope, goalId) {
      return run(scope, async (tx) => {
        if (!(await goalsRepo.getGoal(scope, tx, goalId))) throw new Abort('not_found');
        return (await repo.tasksOfGoals(scope, tx, [goalId])).map(taskView);
      });
    },

    async confirmGoal(scope, goalId, edited) {
      return run(scope, async (tx) => {
        const g = await goalsRepo.getGoal(scope, tx, goalId, true);
        if (!g) throw new Abort('not_found');
        if (g.status !== 'proposed') throw new Abort('already_decided');
        const plan = edited ?? goalPlanSchema.parse(g.plan);
        const at = now();
        const instances = expandGoalPlan(plan, at);
        if (instances.length === 0) throw new Abort('invalid_request');
        const initial = initialStateOnConfirm('user');
        if (!initial.ok) throw new Abort('invalid_transition');
        const created: TaskView[] = [];
        const alert = await defaultAlert(scope, tx);
        for (const i of instances) {
          const fields = {
            type: 'other' as const,
            title: i.title,
            dueAt: i.dueAt,
            startAt: i.startAt,
            location: null,
            requirements: null,
            alertMinutes: alert,
          };
          const task = await repo.insertTask(scope, tx, {
            fields,
            state: initial.to,
            dedupeKey: goalTaskKey(g.id, fields),
            sourceMessageId: g.messageId,
            goalId: g.id,
            repeatLabel: i.repeat,
            now: at,
          });
          await repo.insertTaskEvent(scope, tx, {
            taskId: task.id,
            actor: 'user',
            event: 'confirm',
            from: null,
            to: initial.to,
            at,
          });
          created.push(taskView(task));
        }
        const updated = await goalsRepo.updateGoal(scope, tx, g.id, {
          status: 'active',
          plan,
          updatedAt: at,
        });
        return goalView(updated, created, at);
      });
    },

    async rejectGoal(scope, goalId) {
      return run(scope, async (tx) => {
        const g = await goalsRepo.getGoal(scope, tx, goalId, true);
        if (!g) throw new Abort('not_found');
        if (g.status !== 'proposed') throw new Abort('already_decided');
        await goalsRepo.updateGoal(scope, tx, g.id, { status: 'rejected', updatedAt: now() });
        return null;
      });
    },

    async closeGoal(scope, goalId, status) {
      return run(scope, async (tx) => {
        const g = await goalsRepo.getGoal(scope, tx, goalId, true);
        if (!g) throw new Abort('not_found');
        if (g.status !== 'active') throw new Abort('invalid_transition');
        const at = now();
        const tasks: TaskView[] = [];
        for (const t of await repo.tasksOfGoals(scope, tx, [g.id])) {
          const ahead = t.open !== null && t.state !== 'follow_up' && (!t.dueAt || t.dueAt >= at);
          tasks.push(taskView(ahead ? await applyTransition(scope, tx, t, 'cancel') : t));
        }
        const updated = await goalsRepo.updateGoal(scope, tx, g.id, { status, updatedAt: at });
        return goalView(updated, tasks, at);
      });
    },
  };
}
