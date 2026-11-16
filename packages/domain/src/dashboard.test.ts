import { describe, expect, it } from 'vitest';
import type { TaskView } from './api/tasks.ts';
import { currentMonth, groupTasks, monthGrid, monthRange, shiftMonth, tasksByDate } from './dashboard.ts';

let n = 0;
const task = (over: Partial<TaskView>): TaskView => {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    type: 'submit',
    title: `t${n}`,
    dueAt: null,
    location: null,
    requirements: null,
    startAt: null,
    goalId: null,
    repeat: null,
    state: 'planned',
    alertMinutes: null,
    alertMinutes2: null,
    allDay: false,
    repeatRule: null,
    sourceMessageId: null,
    evidenceLevel: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...over,
  };
};

// Wed 2026-11-04 10:00 Shanghai
const now = new Date('2026-11-04T02:00:00Z');

describe('groupTasks', () => {
  it('groups by Shanghai day and leaves terminal states out', () => {
    const late = task({ title: 'late', dueAt: '2026-11-04T01:00:00.000Z' }); // today 09:00, passed
    const tonight = task({ title: 'tonight', dueAt: '2026-11-04T15:59:00.000Z' }); // today 23:59
    const tomorrow = task({ title: 'tomorrow', dueAt: '2026-11-04T16:00:00.000Z' }); // tomorrow 00:00
    const none = task({ title: 'none' });
    const asked = task({ title: 'asked', state: 'follow_up', dueAt: '2026-11-03T10:00:00.000Z' });
    const started = task({ title: 'started', state: 'in_progress', dueAt: '2026-11-05T10:00:00.000Z' });
    const done = task({ state: 'completed', dueAt: '2026-11-04T05:00:00.000Z' });
    const cancelled = task({ state: 'cancelled' });
    const archived = task({ state: 'archived' });
    const g = groupTasks([tomorrow, done, none, started, late, tonight, asked, cancelled, archived], now);
    expect(g.overdue.map((t) => t.title)).toEqual(['late']);
    expect(g.today.map((t) => t.title)).toEqual(['tonight']);
    expect(g.upcoming.map((t) => t.title)).toEqual(['tomorrow', 'started']);
    expect(g.noDue.map((t) => t.title)).toEqual(['none']);
    expect(g.followUps.map((t) => t.title)).toEqual(['asked']);
  });
});

describe('months', () => {
  it('current, shift and range in Shanghai time', () => {
    expect(currentMonth(new Date('2026-11-30T16:30:00Z'))).toBe('2026-12'); // Dec 1 00:30 local
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(monthRange('2026-11')).toEqual({
      start: new Date('2026-10-31T16:00:00Z'),
      end: new Date('2026-11-30T16:00:00Z'),
    });
  });

  it('builds a Monday-first grid', () => {
    const g = monthGrid('2026-11'); // Nov 1 2026 is a Sunday
    expect(g[0]).toEqual([null, null, null, null, null, null, '2026-11-01']);
    expect(g.at(-1)?.[0]).toBe('2026-11-30');
    expect(g).toHaveLength(6);
    expect(monthGrid('2027-02')).toHaveLength(4); // Feb 2027 starts on Monday, 28 days
  });

  it('keys tasks by the Shanghai date of their deadline', () => {
    const a = task({ title: 'a', dueAt: '2026-11-30T16:30:00.000Z' }); // Dec 1 00:30 local
    const b = task({ title: 'b', dueAt: '2026-11-30T15:30:00.000Z' }); // Nov 30 23:30 local
    const c = task({ title: 'c' });
    expect(
      Object.fromEntries(Object.entries(tasksByDate([a, b, c])).map(([k, v]) => [k, v.map((t) => t.title)])),
    ).toEqual({
      '2026-12-01': ['a'],
      '2026-11-30': ['b'],
    });
  });
});
