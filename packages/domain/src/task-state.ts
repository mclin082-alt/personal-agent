/**
 * Task state machine (Stage 1 architecture §4).
 *
 * State changes only as listed in TRANSITIONS; every change needs a valid actor.
 * The model is not a valid actor: it only produces proposals, and a task is created only after the student confirms.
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

/** Valid actors. Note: there is no 'model'. */
export const ACTORS = ['user', 'system'] as const;
export type Actor = (typeof ACTORS)[number];

export const EVIDENCE_LEVELS = ['verified', 'user_confirmed', 'unverified'] as const;
export type EvidenceLevel = (typeof EVIDENCE_LEVELS)[number];

export const TASK_EVENTS = [
  'edit', // edit / postpone
  'start', // student says they started (optional)
  'deadline_reached', // deadline reached
  'mark_done', // student says it is done
  'mark_failed', // student says it did not work out
  'follow_up_expired', // no response N days after asking
  'cancel', // student cancels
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

/** Default: auto-archive after 3 days with no response to the follow-up question (PRD F09). */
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

/** Terminal states produce no more reminders. */
export function shouldRemind(state: TaskState): boolean {
  return !isTerminal(state);
}

/**
 * Computes a state transition. Parameters are typed loosely (unknown) because callers may pass data that came from outside;
 * every input is still validated at runtime and nothing relies on compile-time types.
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

/** Initial state of a task created when the student confirms a proposal. Only the user may create one. */
export function initialStateOnConfirm(actor: unknown): TransitionResult {
  if (actor !== 'user') return { ok: false, reason: 'invalid_actor' };
  return { ok: true, to: 'planned' };
}
