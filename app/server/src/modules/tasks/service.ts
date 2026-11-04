import {
  dedupeKey,
  type FieldConfidence,
  initialStateOnConfirm,
  type ProposalDraft,
  type ProposalView,
  sameTaskFields,
  type TaskErrorCode,
  type TaskEvent,
  type TaskFields,
  type TaskView,
  transition,
} from '@pa/domain';
import { type AppDb, type Tx, withUserScope } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';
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
}

export interface Tasks {
  /** Idempotent per message. Applies task-level dedup: an open task with the same key becomes the target. */
  createProposal(scope: UserScope, p: NewProposal): Promise<ProposalView>;
  confirm(scope: UserScope, proposalId: string, edited?: TaskFields): Promise<TaskResult<TaskView>>;
  reject(scope: UserScope, proposalId: string): Promise<TaskResult<null>>;
  proposalViews(scope: UserScope, ids: readonly string[]): Promise<Map<string, ProposalView>>;
  /** For answers to a question: the proposal (and its message) still waiting on one. */
  openQuestion(scope: UserScope, since: Date): Promise<{ proposalId: string; messageId: string } | null>;
  list(scope: UserScope, openOnly: boolean): Promise<TaskView[]>;
  createManual(scope: UserScope, fields: TaskFields): Promise<TaskResult<TaskView>>;
  edit(scope: UserScope, taskId: string, fields: TaskFields): Promise<TaskResult<TaskView>>;
  apply(
    scope: UserScope,
    taskId: string,
    event: Extract<TaskEvent, 'cancel' | 'mark_done'>,
  ): Promise<TaskResult<TaskView>>;
}

export function taskView(t: repo.TaskRow): TaskView {
  return {
    id: t.id,
    type: t.type,
    title: t.title,
    dueAt: t.dueAt ? t.dueAt.toISOString() : null,
    location: t.location,
    requirements: t.requirements,
    state: t.state,
    evidenceLevel: t.evidenceLevel,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

export function proposalView(p: repo.ProposalRow): ProposalView {
  return {
    id: p.id,
    status: p.status,
    fields: p.extracted as TaskFields,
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
    location: incoming.location ?? existing.location,
    requirements: incoming.requirements ?? existing.requirements,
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

class Abort extends Error {
  constructor(readonly code: TaskErrorCode) {
    super(code);
  }
}

export function createTasks(opts: { appDb: AppDb; now?: () => Date }): Tasks {
  const db = opts.appDb;
  const now = opts.now ?? (() => new Date());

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
      fields,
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
        const existing = await repo.getProposalByMessage(scope, tx, p.messageId);
        if (existing) return proposalView(existing);
        const target = await repo.findOpenTaskByKey(scope, tx, dedupeKey(p.draft.fields));
        let fields = p.draft.fields;
        let status: repo.ProposalRow['status'] = 'pending';
        if (target) {
          const current = repo.fieldsOf(target);
          fields = mergeUpdate(current, fields);
          if (sameTaskFields(fields, current)) status = 'duplicate';
        }
        if (p.supersedes) {
          const old = await repo.getProposal(scope, tx, p.supersedes, true);
          if (old?.status === 'pending') {
            await repo.setProposalStatus(scope, tx, old.id, { status: 'superseded', decidedAt: now() });
          }
        }
        const row = await repo.insertProposal(scope, tx, {
          messageId: p.messageId,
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
        const fields = edited ?? (p.extracted as TaskFields);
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
        const other = await repo.findOpenTaskByKey(scope, tx, dedupeKey(fields));
        if (other && other.id !== task.id) throw new Abort('duplicate_task');
        const updated = await applyTransition(scope, tx, task, 'edit', {
          ...repo.fieldColumns(fields),
          dedupeKey: dedupeKey(fields),
        });
        return taskView(updated);
      });
    },

    async apply(scope, taskId, event) {
      return run(scope, async (tx) => {
        const task = await repo.getTask(scope, tx, taskId, true);
        if (!task) throw new Abort('not_found');
        return taskView(await applyTransition(scope, tx, task, event));
      });
    },
  };
}
