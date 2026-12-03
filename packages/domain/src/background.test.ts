import { describe, expect, it } from 'vitest';
import type { TaskView } from './api/tasks.ts';
import { itemBriefLine } from './background.ts';

const item = (over: Partial<TaskView>) =>
  ({
    title: '三星堆一日游',
    startAt: null,
    dueAt: '2026-12-06T15:59:00.000Z',
    allDay: false,
    location: null,
    requirements: null,
    ...over,
  }) as TaskView;

describe('itemBriefLine', () => {
  const now = new Date('2026-12-03T12:00:00Z');
  it('a task with a time shows its deadline time', () => {
    expect(itemBriefLine(item({}), now)).toBe('待办 | 三星堆一日游 | 截止 12月6日 周日 23:59');
  });
  it('a date-only task shows only its day', () => {
    expect(itemBriefLine(item({ allDay: true }), now)).toBe('待办 | 三星堆一日游 | 截止 12月6日 周日');
  });
});
