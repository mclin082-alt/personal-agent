import { describe, expect, it } from 'vitest';
import {
  initialStateOnConfirm,
  isTerminal,
  shouldRemind,
  TASK_EVENTS,
  TASK_STATES,
  type TaskEvent,
  type TaskState,
  transition,
} from './task-state.ts';

// One-to-one with the table in Stage 1 architecture §4.
const LEGAL: ReadonlyArray<[TaskState, TaskEvent, 'user' | 'system', TaskState, string?]> = [
  ['planned', 'edit', 'user', 'planned'],
  ['planned', 'start', 'user', 'in_progress'],
  ['planned', 'deadline_reached', 'system', 'follow_up'],
  ['in_progress', 'deadline_reached', 'system', 'follow_up'],
  ['planned', 'mark_done', 'user', 'completed', 'user_confirmed'],
  ['in_progress', 'mark_done', 'user', 'completed', 'user_confirmed'],
  ['follow_up', 'mark_done', 'user', 'completed', 'user_confirmed'],
  ['follow_up', 'mark_failed', 'user', 'failed'],
  ['follow_up', 'follow_up_expired', 'system', 'archived', 'unverified'],
  ['planned', 'cancel', 'user', 'cancelled'],
  ['in_progress', 'cancel', 'user', 'cancelled'],
  ['follow_up', 'cancel', 'user', 'cancelled'],
];

describe('task state machine', () => {
  it.each(LEGAL)('%s --%s(%s)--> %s', (from, event, actor, to, evidence) => {
    const result = transition(from, event, actor);
    expect(result).toEqual(evidence ? { ok: true, to, evidence } : { ok: true, to });
  });

  it('rejects every transition not in the table', () => {
    const legal = new Set(LEGAL.map(([f, e, a]) => `${f}|${e}|${a}`));
    for (const from of TASK_STATES) {
      for (const event of TASK_EVENTS) {
        for (const actor of ['user', 'system'] as const) {
          if (legal.has(`${from}|${event}|${actor}`)) continue;
          expect(transition(from, event, actor), `${from}|${event}|${actor}`).toEqual({
            ok: false,
            reason: 'invalid_transition',
          });
        }
      }
    }
  });

  it('never accepts the model (or any unknown actor) as an actor', () => {
    for (const from of TASK_STATES) {
      for (const event of TASK_EVENTS) {
        for (const actor of ['model', 'assistant', '', undefined, null]) {
          expect(transition(from, event, actor)).toEqual({ ok: false, reason: 'invalid_actor' });
        }
      }
    }
    expect(initialStateOnConfirm('model')).toEqual({ ok: false, reason: 'invalid_actor' });
    expect(initialStateOnConfirm('system')).toEqual({ ok: false, reason: 'invalid_actor' });
  });

  it('only a user confirmation creates a task, in planned', () => {
    expect(initialStateOnConfirm('user')).toEqual({ ok: true, to: 'planned' });
  });

  it('rejects unknown events', () => {
    expect(transition('planned', 'complete_by_reminder', 'system')).toEqual({
      ok: false,
      reason: 'invalid_event',
    });
  });

  it('a sent reminder or a passed deadline never completes a task', () => {
    const r = transition('planned', 'deadline_reached', 'system');
    expect(r.ok && r.to).toBe('follow_up');
    expect(transition('planned', 'mark_done', 'system')).toEqual({ ok: false, reason: 'invalid_transition' });
  });

  it('terminal states have no exits and no reminders', () => {
    for (const state of TASK_STATES) {
      expect(shouldRemind(state)).toBe(!isTerminal(state));
      if (!isTerminal(state)) continue;
      for (const event of TASK_EVENTS) {
        for (const actor of ['user', 'system'] as const) {
          expect(transition(state, event, actor).ok).toBe(false);
        }
      }
    }
  });
});
