import { describe, expect, it } from 'vitest';
import type { TaskView } from './api/tasks.ts';
import { groupTasks } from './dashboard.ts';
import {
  expandGoalPlan,
  type GoalPlan,
  goalProgress,
  goalProposalReply,
  isoWeekday,
  nextGoalTask,
  normalizeGoalPlan,
  proposeGoalArgsSchema,
  repeatLabel,
} from './goals.ts';

// Mon 2026-11-09 19:00 Shanghai
const NOW = new Date('2026-11-09T11:00:00Z');

const args = (over: object = {}) =>
  proposeGoalArgsSchema.parse({
    title: '这个月增重 500–1000 克',
    category: 'health',
    end_date: '2026-11-30',
    items: [
      { title: '早起称体重', repeat: 'daily', start_time: '07:30' },
      { title: '健身打卡', repeat: 'weekly', weekdays: [5, 1, 3], start_time: '10:00', end_time: '12:00' },
      { title: '这周体重算平均值', repeat: 'weekly', weekdays: [7], start_time: '20:00' },
    ],
    ...over,
  });

describe('normalizeGoalPlan', () => {
  it('keeps valid items and sorts weekdays', () => {
    const plan = normalizeGoalPlan(args(), NOW);
    expect(plan?.endDate).toBe('2026-11-30');
    expect(plan?.items.map((i) => i.title)).toEqual(['早起称体重', '健身打卡', '这周体重算平均值']);
    expect(plan?.items[1]?.weekdays).toEqual([1, 3, 5]);
  });

  it('defaults and clamps the end date', () => {
    expect(normalizeGoalPlan(args({ end_date: null }), NOW)?.endDate).toBe('2026-12-06');
    expect(normalizeGoalPlan(args({ end_date: '2026-11-01' }), NOW)?.endDate).toBe('2026-12-06');
    expect(normalizeGoalPlan(args({ end_date: '2027-12-31' }), NOW)?.endDate).toBe('2027-02-06');
  });

  it('drops invalid items and an unknown category; null when nothing is left', () => {
    const plan = normalizeGoalPlan(
      args({
        category: 'spiritual',
        items: [
          { title: '每周跑步', repeat: 'weekly', weekdays: [], start_time: '07:00' },
          { title: '坏时间', repeat: 'daily', start_time: '25:00' },
          { title: '背单词', repeat: 'daily', start_time: '21:00', end_time: '20:00' },
        ],
      }),
      NOW,
    );
    expect(plan?.category).toBe('other');
    expect(plan?.items).toEqual([
      { title: '背单词', repeat: 'daily', weekdays: [], date: null, start: '21:00', end: null },
    ]);
    expect(
      normalizeGoalPlan(args({ items: [{ title: 'x', repeat: 'hourly', start_time: '07:00' }] }), NOW),
    ).toBeNull();
  });
});

describe('expandGoalPlan', () => {
  const plan = normalizeGoalPlan(args(), NOW) as GoalPlan;
  const tasks = expandGoalPlan(plan, NOW);

  it('creates tasks from now to the end date, skipping times already passed', () => {
    // Today 19:00: 07:30 and 10:00 have passed. Days 11-10 .. 11-30 = 21 weigh-ins.
    expect(tasks.filter((t) => t.title === '早起称体重')).toHaveLength(21);
    expect(tasks[0]).toEqual({
      title: '早起称体重',
      startAt: null,
      dueAt: '2026-11-09T23:30:00.000Z',
      repeat: '每天',
    });
    // Mon/Wed/Fri from 11-11 to 11-30: 11,13,16,18,20,23,25,27,30 = 9
    const gym = tasks.filter((t) => t.title === '健身打卡');
    expect(gym).toHaveLength(9);
    expect(gym[0]).toMatchObject({ startAt: '2026-11-11T02:00:00.000Z', dueAt: '2026-11-11T04:00:00.000Z' });
    // Sundays 15, 22, 29
    expect(tasks.filter((t) => t.title === '这周体重算平均值')).toHaveLength(3);
    expect(tasks.map((t) => t.dueAt)).toEqual([...tasks.map((t) => t.dueAt)].sort());
  });

  it('labels repeats', () => {
    expect(repeatLabel({ repeat: 'weekly', weekdays: [1, 3, 5] })).toBe('每周一、三、五');
    expect(repeatLabel({ repeat: 'once', weekdays: [] })).toBeNull();
    expect(isoWeekday('2026-11-09')).toBe(1);
    expect(isoWeekday('2026-11-15')).toBe(7);
  });

  it('writes the proposal text from the plan', () => {
    expect(goalProposalReply(plan)).toContain('· 健身打卡（每周一、三、五 10:00–12:00）');
    expect(goalProposalReply(plan)).toContain('到 11月30日 为止');
  });
});

let n = 0;
const task = (over: Partial<TaskView>): TaskView => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  type: 'other',
  title: `t${n}`,
  dueAt: null,
  startAt: null,
  location: null,
  requirements: null,
  goalId: '00000000-0000-4000-8000-0000000000aa',
  repeat: '每天',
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
});

describe('goal progress and lists', () => {
  // Wed 2026-11-11 12:00 Shanghai
  const now = new Date('2026-11-11T04:00:00Z');
  const lastWeek = task({ dueAt: '2026-11-08T23:30:00.000Z', state: 'completed' }); // Mon 11-09 07:30 — this week
  const prevWeek = task({ dueAt: '2026-11-07T23:30:00.000Z' }); // Sun 11-08: previous week, missed
  const missedToday = task({ dueAt: '2026-11-10T23:30:00.000Z' }); // today 07:30, open
  const tomorrow = task({ dueAt: '2026-11-11T23:30:00.000Z' });
  const cancelled = task({ dueAt: '2026-11-12T23:30:00.000Z', state: 'cancelled' });
  const all = [lastWeek, prevWeek, missedToday, tomorrow, cancelled];

  it('counts this week and overall, without cancelled tasks', () => {
    expect(goalProgress(all, now)).toEqual({ weekDone: 1, weekTotal: 3, done: 1, total: 4 });
    expect(nextGoalTask(all, now)?.id).toBe(tomorrow.id);
  });

  it('shows goal tasks on the dashboard only on their own day', () => {
    const g = groupTasks(all, now);
    expect(g.overdue.map((t) => t.id)).toEqual([missedToday.id]);
    expect(g.upcoming).toEqual([]);
    expect(g.today).toEqual([]);
  });
});
