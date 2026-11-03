/**
 * 任务状态机（Stage 1 架构 §4）。
 *
 * 状态只能按 TRANSITIONS 变化；每次变化必须有合法执行者。
 * 模型不是合法执行者：模型只产出 proposal，由学生确认后才创建任务。
 */

export const TASK_STATES = [
  'planned',
  'in_progress',
  'follow_up',
  'completed',
  'failed',
  'archived',
  'cancelled',
] as const;
export type TaskState = (typeof TASK_STATES)[number];

export const TERMINAL_STATES: readonly TaskState[] = ['completed', 'failed', 'archived', 'cancelled'];

/** 合法执行者。注意：没有 'model'。 */
export const ACTORS = ['user', 'system'] as const;
export type Actor = (typeof ACTORS)[number];

export const EVIDENCE_LEVELS = ['verified', 'user_confirmed', 'unverified'] as const;
export type EvidenceLevel = (typeof EVIDENCE_LEVELS)[number];

export const TASK_EVENTS = [
  'edit', // 修改 / 延期
  'start', // 学生说开始了（可选）
  'deadline_reached', // 到截止时间
  'mark_done', // 学生说做完了
  'mark_failed', // 学生说没做成
  'follow_up_expired', // 询问后 N 天无回应
  'cancel', // 学生取消
] as const;
export type TaskEvent = (typeof TASK_EVENTS)[number];

interface TransitionRule {
  readonly from: readonly TaskState[];
  readonly to: TaskState | 'same';
  readonly actors: readonly Actor[];
  readonly evidence?: EvidenceLevel;
}

const NON_TERMINAL: readonly TaskState[] = ['planned', 'in_progress', 'follow_up'];

export const TRANSITIONS: Readonly<Record<TaskEvent, TransitionRule>> = {
  edit: { from: ['planned'], to: 'same', actors: ['user'] },
  start: { from: ['planned'], to: 'in_progress', actors: ['user'] },
  deadline_reached: { from: ['planned', 'in_progress'], to: 'follow_up', actors: ['system'] },
  mark_done: { from: NON_TERMINAL, to: 'completed', actors: ['user'], evidence: 'user_confirmed' },
  mark_failed: { from: ['follow_up'], to: 'failed', actors: ['user'] },
  follow_up_expired: { from: ['follow_up'], to: 'archived', actors: ['system'], evidence: 'unverified' },
  cancel: { from: NON_TERMINAL, to: 'cancelled', actors: ['user'] },
};

/** 默认：询问后 3 天无回应自动归档（PRD F09）。 */
export const DEFAULT_FOLLOW_UP_EXPIRY_DAYS = 3;

export type TransitionResult =
  | { readonly ok: true; readonly to: TaskState; readonly evidence?: EvidenceLevel }
  | { readonly ok: false; readonly reason: 'invalid_actor' | 'invalid_event' | 'invalid_transition' };

export function isActor(value: unknown): value is Actor {
  return typeof value === 'string' && (ACTORS as readonly string[]).includes(value);
}

export function isTerminal(state: TaskState): boolean {
  return TERMINAL_STATES.includes(state);
}

/** 终止状态不再产生提醒。 */
export function shouldRemind(state: TaskState): boolean {
  return !isTerminal(state);
}

/**
 * 计算状态转移。参数类型宽松（unknown），因为调用方可能传入来自外部的数据；
 * 运行时仍逐项校验，不依赖编译期类型。
 */
export function transition(state: TaskState, event: unknown, actor: unknown): TransitionResult {
  if (!isActor(actor)) return { ok: false, reason: 'invalid_actor' };
  if (typeof event !== 'string' || !(TASK_EVENTS as readonly string[]).includes(event)) {
    return { ok: false, reason: 'invalid_event' };
  }
  const rule = TRANSITIONS[event as TaskEvent];
  if (!rule.from.includes(state) || !rule.actors.includes(actor)) {
    return { ok: false, reason: 'invalid_transition' };
  }
  const to = rule.to === 'same' ? state : rule.to;
  return rule.evidence ? { ok: true, to, evidence: rule.evidence } : { ok: true, to };
}

/** 学生确认 proposal 后创建任务的初始状态。只有 user 可以创建。 */
export function initialStateOnConfirm(actor: unknown): TransitionResult {
  if (actor !== 'user') return { ok: false, reason: 'invalid_actor' };
  return { ok: true, to: 'planned' };
}
