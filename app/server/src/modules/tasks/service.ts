import { randomUUID } from 'node:crypto';
import {
  changeLines,
  DEFAULT_ALERT_MINUTES,
  dedupeKey,
  expandGoalPlan,
  type FieldConfidence,
  type GoalPlan,
  type GoalView,
  goalPlanSchema,
  goalProgress,
  type ItemReport,
  type ItemSnap,
  type ItemsReplyView,
  initialStateOnConfirm,
  nextGoalTask,
  normalizeTimes,
  onDate,
  overlapping,
  type ProposalView,
  type RepeatRule,
  repeatDates,
  repeatRuleSchema,
  shanghaiDate,
  type TaskErrorCode,
  type TaskEvent,
  type TaskFields,
  type TaskView,
  taskFieldsSchema,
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

/** Which hand wrote (ADR 0039): the form, or the chat message the change came from. */
export type ItemSource = { readonly kind: 'form' } | { readonly kind: 'chat'; readonly messageId: string };

export interface NewItem {
  readonly fields: TaskFields;
  /** Each occurrence becomes its own item (N17). */
  readonly repeat?: RepeatRule | null;
  readonly source: ItemSource;
  /**
   * A new item with the key (type + title + date) of an open one: the chat updates that item
   * (rule kept from F06); the form refuses, so a tap never overwrites another item.
   */
  readonly onDuplicate: 'update' | 'refuse';
}

export type SaveNewResult =
  | {
      readonly kind: 'added';
      readonly tasks: readonly TaskView[];
      /** Per added item, the titles of the events its time overlaps (never blocks, N17). */
      readonly overlaps: readonly (readonly string[])[];
    }
  | {
      readonly kind: 'updated';
      readonly task: TaskView;
      readonly before: TaskView;
      readonly changes: string[];
    }
  | { readonly kind: 'unchanged'; readonly task: TaskView };

export interface SaveEditResult {
  readonly task: TaskView;
  readonly before: TaskView;
  readonly changes: readonly string[];
}

export interface Tasks {
  /**
   * The one door for a new item (ADR 0039): the form and the chat tool both call it, with the same
   * field rules. Each new row gets a history row saying which hand wrote it.
   */
  saveNew(scope: UserScope, item: NewItem): Promise<TaskResult<SaveNewResult>>;
  /** The one door for an edit; `fields` absent keys keep their value. Lists the changes, old → new. */
  saveEdit(
    scope: UserScope,
    taskId: string,
    fields: TaskFields,
    source: ItemSource,
  ): Promise<TaskResult<SaveEditResult>>;
  /** 「撤销」: cancels what the message added, except items edited, ticked or cancelled since. */
  undoMessage(scope: UserScope, messageId: string): Promise<TaskResult<{ removed: number }>>;
  /** The day views of replies, read back from the saved rows (N17). Keyed by reply id. */
  replyItems(
    scope: UserScope,
    replies: readonly { id: string; report: ItemReport }[],
  ): Promise<Map<string, ItemsReplyView>>;
  /** Items still open, by id (numbered for the model in a conversation, N17). */
  byIds(scope: UserScope, ids: readonly string[]): Promise<TaskView[]>;
  /** Cards made before N17 still work: confirm and reject. No new card is made for an item. */
  confirm(scope: UserScope, proposalId: string, edited?: TaskFields): Promise<TaskResult<TaskView>>;
  reject(scope: UserScope, proposalId: string): Promise<TaskResult<null>>;
  proposalViews(scope: UserScope, ids: readonly string[]): Promise<Map<string, ProposalView>>;
  /** For answers to a question on a card made before N17. */
  openQuestion(scope: UserScope, since: Date): Promise<{ proposalId: string; messageId: string } | null>;
  list(scope: UserScope, openOnly: boolean): Promise<TaskView[]>;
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
    alertMinutes2: t.alertMinutes2,
    allDay: t.allDay,
    repeatRule: t.repeatRule ? (repeatRuleSchema.safeParse(t.repeatRule).data ?? null) : null,
    sourceMessageId: t.sourceMessageId,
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
    alertMinutes2: incoming.alertMinutes2 != null ? incoming.alertMinutes2 : (existing.alertMinutes2 ?? null),
    allDay: incoming.dueAt ? (incoming.allDay ?? false) : (existing.allDay ?? false),
  };
}

/** Where an item was when a reply showed it (N17). */
export function snapOf(t: Pick<TaskView, 'title' | 'startAt' | 'dueAt' | 'allDay'>): ItemSnap {
  return { title: t.title, startAt: t.startAt, dueAt: t.dueAt, allDay: t.allDay };
}

/** The Shanghai days an item is drawn on: an event's start day, a task's deadline day. */
export function daysOf(t: { startAt: string | null; dueAt: string | null }): string[] {
  const at = t.startAt ?? t.dueAt;
  return at ? [shanghaiDate(new Date(at))] : [];
}

/** Fields as the form and the tool both give them: times shaped, required time present (N17). */
function checkFields(fields: TaskFields): TaskFields {
  const f = normalizeTimes(fields);
  const parsed = taskFieldsSchema.safeParse(f);
  if (!parsed.success || (!f.dueAt && !f.startAt)) throw new Abort('invalid_request');
  return parsed.data;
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

  async function createTask(
    scope: UserScope,
    tx: Tx,
    fields: TaskFields,
    source: ItemSource,
    extra: { repeatRule?: RepeatRule | null; seriesId?: string | null } = {},
  ) {
    const initial = initialStateOnConfirm('user');
    if (!initial.ok) throw new Abort('invalid_transition');
    const at = now();
    const messageId = source.kind === 'chat' ? source.messageId : null;
    const task = await repo.insertTask(scope, tx, {
      fields: { ...(await withAlert(scope, tx, fields)), alertMinutes2: fields.alertMinutes2 ?? null },
      state: initial.to,
      dedupeKey: dedupeKey(fields),
      sourceMessageId: messageId,
      repeatRule: extra.repeatRule ?? null,
      seriesId: extra.seriesId ?? null,
      now: at,
    });
    await repo.insertTaskEvent(scope, tx, {
      taskId: task.id,
      actor: 'user',
      event: 'create',
      from: null,
      to: initial.to,
      sourceMessageId: messageId,
      at,
    });
    return task;
  }

  /** An edit through the state machine, with which hand and what changed in the history row. */
  async function editTask(
    scope: UserScope,
    tx: Tx,
    task: repo.TaskRow,
    incoming: TaskFields,
    source: ItemSource,
  ): Promise<SaveEditResult> {
    const before = taskView(task);
    const current = repo.fieldsOf(task);
    const merged = checkFields({
      ...incoming,
      alertMinutes: incoming.alertMinutes !== undefined ? incoming.alertMinutes : current.alertMinutes,
      alertMinutes2: incoming.alertMinutes2 !== undefined ? incoming.alertMinutes2 : current.alertMinutes2,
      allDay: incoming.allDay !== undefined ? incoming.allDay : current.allDay,
    });
    const changes = changeLines(
      { ...current, alertMinutes: current.alertMinutes ?? null },
      { ...merged, alertMinutes: merged.alertMinutes ?? null },
    );
    if (changes.length === 0) return { task: before, before, changes };
    const key = task.goalId ? goalTaskKey(task.goalId, merged) : dedupeKey(merged);
    const other = await repo.findOpenTaskByKey(scope, tx, key);
    if (other && other.id !== task.id) throw new Abort('duplicate_task');
    const t = transition(task.state, 'edit', 'user');
    if (!t.ok) throw new Abort('invalid_transition');
    const at = now();
    const updated = await repo.updateTask(scope, tx, task.id, {
      ...repo.fieldColumns(merged),
      dedupeKey: key,
      state: t.to,
      updatedAt: at,
    });
    await repo.insertTaskEvent(scope, tx, {
      taskId: task.id,
      actor: 'user',
      event: 'edit',
      from: task.state,
      to: t.to,
      sourceMessageId: source.kind === 'chat' ? source.messageId : null,
      changes,
      at,
    });
    return { task: taskView(updated), before, changes };
  }

  /** Events of the same day this item's time overlaps (open ones only). */
  async function overlapsOf(scope: UserScope, tx: Tx, task: repo.TaskRow): Promise<string[]> {
    const v = taskView(task);
    const day = daysOf(v)[0];
    if (!v.startAt || v.allDay || !day) return [];
    const start = new Date(`${day}T00:00:00+08:00`);
    const end = new Date(start.getTime() + 86_400_000);
    const others = (await repo.touching(scope, tx, start, end)).filter((r) => r.open !== null).map(taskView);
    return overlapping(v, others).map((o) => o.title);
  }

  return {
    async saveNew(scope, item) {
      return run(scope, async (tx) => {
        const fields = checkFields(item.fields);
        const source = item.source;
        if (!item.repeat) {
          const same = await repo.findOpenTaskByKey(scope, tx, dedupeKey(fields));
          if (same) {
            if (item.onDuplicate === 'refuse') throw new Abort('duplicate_task');
            const r = await editTask(scope, tx, same, mergeUpdate(repo.fieldsOf(same), fields), source);
            return r.changes.length === 0
              ? ({ kind: 'unchanged', task: r.task } as const)
              : ({ kind: 'updated', task: r.task, before: r.before, changes: [...r.changes] } as const);
          }
          const task = await createTask(scope, tx, fields, source);
          return {
            kind: 'added',
            tasks: [taskView(task)],
            overlaps: [await overlapsOf(scope, tx, task)],
          } as const;
        }
        // Repeat (N17): each occurrence is its own item; an occurrence that would duplicate an
        // open item is left out.
        const anchor = fields.startAt ?? fields.dueAt;
        if (!anchor) throw new Abort('invalid_request');
        const first = shanghaiDate(new Date(anchor));
        const dates = repeatDates(first, item.repeat);
        if (!dates.ok) throw new Abort('invalid_request');
        const seriesId = randomUUID();
        const added: TaskView[] = [];
        const overlaps: string[][] = [];
        for (const date of dates.dates) {
          const occ = onDate(fields, first, date);
          if (await repo.findOpenTaskByKey(scope, tx, dedupeKey(occ))) continue;
          const task = await createTask(scope, tx, occ, source, { repeatRule: item.repeat, seriesId });
          added.push(taskView(task));
          overlaps.push(await overlapsOf(scope, tx, task));
        }
        if (added.length === 0) throw new Abort('duplicate_task');
        return { kind: 'added', tasks: added, overlaps } as const;
      });
    },

    async saveEdit(scope, taskId, fields, source) {
      return run(scope, async (tx) => {
        const task = await repo.getTask(scope, tx, taskId, true);
        if (!task) throw new Abort('not_found');
        if (task.open === null) throw new Abort('invalid_transition');
        return editTask(scope, tx, task, fields, source);
      });
    },

    async undoMessage(scope, messageId) {
      return run(scope, async (tx) => {
        const ids = await repo.createdByMessage(scope, tx, messageId);
        const counts = await repo.eventCounts(scope, tx, ids);
        let removed = 0;
        for (const id of ids) {
          // Edited, ticked or cancelled since: the student's later word stands.
          if ((counts.get(id) ?? 0) !== 1) continue;
          const task = await repo.getTask(scope, tx, id, true);
          if (!task || task.open === null) continue;
          await applyTransition(scope, tx, task, 'cancel');
          removed++;
        }
        return { removed };
      });
    },

    async replyItems(scope, replies) {
      if (replies.length === 0) return new Map();
      return withUserScope(db, scope, async (tx) => {
        const ids = [
          ...new Set(replies.flatMap((r) => [...r.report.added, ...r.report.changed].map((x) => x.id))),
        ];
        const days = new Set<string>();
        for (const r of replies) {
          for (const a of r.report.added) for (const d of daysOf(a.snap)) days.add(d);
          for (const c of r.report.changed) for (const d of daysOf(c.after)) days.add(d);
        }
        const sorted = [...days].sort();
        const own = (await repo.getTasks(scope, tx, ids)).map(taskView);
        const around =
          sorted.length > 0
            ? (
                await repo.touching(
                  scope,
                  tx,
                  new Date(`${sorted[0]}T00:00:00+08:00`),
                  new Date(new Date(`${sorted.at(-1)}T00:00:00+08:00`).getTime() + 86_400_000),
                )
              ).map(taskView)
            : [];
        const counts = await repo.eventCounts(
          scope,
          tx,
          replies.flatMap((r) => r.report.added.map((a) => a.id)),
        );
        const byId = new Map([...around, ...own].map((t) => [t.id, t]));
        const out = new Map<string, ItemsReplyView>();
        replies.forEach((r, i) => {
          const mine = new Set([...r.report.added, ...r.report.changed].map((x) => x.id));
          const myDays = new Set<string>([
            ...r.report.added.flatMap((a) => daysOf(a.snap)),
            ...r.report.changed.flatMap((c) => daysOf(c.after)),
          ]);
          const later = new Set(replies.slice(i + 1).flatMap((x) => x.report.changed.map((c) => c.id)));
          const tasks = [...byId.values()].filter(
            (t) => mine.has(t.id) || (t.state !== 'cancelled' && daysOf(t).some((d) => myDays.has(d))),
          );
          out.set(r.id, {
            ...r.report,
            tasks,
            changedLater: [...mine].filter((id) => later.has(id)),
            undoable: r.report.added
              .map((a) => a.id)
              .filter(
                (id) =>
                  counts.get(id) === 1 && ['planned', 'in_progress'].includes(byId.get(id)?.state ?? ''),
              ),
          });
        });
        return out;
      });
    },

    async byIds(scope, ids) {
      const rows = await withUserScope(db, scope, (tx) => repo.getTasks(scope, tx, ids));
      const views = new Map(rows.map((r) => [r.id, taskView(r)]));
      return ids.flatMap((id) => (views.has(id) ? [views.get(id) as TaskView] : []));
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
          : await createTask(scope, tx, fields, { kind: 'chat', messageId: p.messageId });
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
