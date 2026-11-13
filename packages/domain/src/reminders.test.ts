import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REMINDER_SETTINGS as D,
  dueReminder,
  planSetReminder,
  type ReminderTask,
  reminderKey,
  reminderRuleText,
  reminderSlots,
  reminderText,
  setReminderArgsSchema,
  spokenTime,
  timeLeft,
} from './reminders.ts';

const t = (iso: string) => new Date(`${iso}+08:00`);

function task(p: Partial<ReminderTask>): ReminderTask {
  return {
    title: '小组会议',
    startAt: null,
    dueAt: null,
    location: null,
    alertMinutes: null,
    alertOff: false,
    updatedAt: t('2026-11-11T10:00:00'),
    ...p,
  };
}

const iso = (d: Date) => d.toISOString();
/** Fails the test instead of a non-null assertion. */
function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error('expected a value');
  return v;
}

describe('reminderSlots', () => {
  it('RR-01 event: one reminder 10 min before the start', () => {
    const s = reminderSlots(task({ startAt: t('2026-11-13T16:00:00'), dueAt: t('2026-11-13T17:00:00') }), D);
    expect(s.map((r) => [r.slot, iso(r.at)])).toEqual([['event_before', iso(t('2026-11-13T15:50:00'))]]);
  });

  it('RR-02 deadline: 21:00 the evening before and 2 h before', () => {
    const s = reminderSlots(task({ dueAt: t('2026-11-13T23:59:00') }), D);
    expect(s.map((r) => [r.slot, iso(r.at)])).toEqual([
      ['deadline_eve', iso(t('2026-11-12T21:00:00'))],
      ['deadline_soon', iso(t('2026-11-13T21:59:00'))],
    ]);
  });

  it('RR-04 no time, or alert off: nothing', () => {
    expect(reminderSlots(task({}), D)).toEqual([]);
    expect(reminderSlots(task({ dueAt: t('2026-11-13T23:59:00'), alertOff: true }), D)).toEqual([]);
  });

  it("an item's own alert replaces the defaults", () => {
    const s = reminderSlots(task({ dueAt: t('2026-11-20T09:00:00'), alertMinutes: 1440 }), D);
    expect(s.map((r) => [r.slot, iso(r.at)])).toEqual([['custom', iso(t('2026-11-19T09:00:00'))]]);
  });

  it('defaults switched off give nothing', () => {
    const off = { eventMinutes: null, deadlineMinutes: null, deadlineEve: false };
    expect(reminderSlots(task({ startAt: t('2026-11-13T16:00:00') }), off)).toEqual([]);
    expect(reminderSlots(task({ dueAt: t('2026-11-13T16:00:00') }), off)).toEqual([]);
  });

  it('two deadline reminders under an hour apart: only the later one', () => {
    // Due 00:30: evening 21:00, and 3 h before = 21:30.
    const s = reminderSlots(task({ dueAt: t('2026-11-14T00:30:00') }), { ...D, deadlineMinutes: 180 });
    expect(s.map((r) => r.slot)).toEqual(['deadline_soon']);
  });
});

describe('dueReminder', () => {
  const event = task({ startAt: t('2026-11-13T16:00:00') });
  const none = new Set<string>();

  it('nothing before its time, the reminder at its time', () => {
    expect(dueReminder(event, D, t('2026-11-13T15:49:00'), none)).toBeNull();
    expect(dueReminder(event, D, t('2026-11-13T15:50:00'), none)?.slot).toBe('event_before');
  });

  it('RR-07 never twice', () => {
    const r = dueReminder(event, D, t('2026-11-13T15:50:00'), none);
    expect(r).not.toBeNull();
    expect(dueReminder(event, D, t('2026-11-13T15:51:00'), new Set([reminderKey(must(r))]))).toBeNull();
  });

  it('RR-08 late but before the start: still sent; after the start: never', () => {
    expect(dueReminder(event, D, t('2026-11-13T15:58:00'), none)?.slot).toBe('event_before');
    expect(dueReminder(event, D, t('2026-11-13T16:00:00'), none)).toBeNull();
  });

  it('RR-03 a slot already past when the task was confirmed is skipped', () => {
    const late = task({ startAt: t('2026-11-13T16:00:00'), updatedAt: t('2026-11-13T15:52:00') });
    expect(dueReminder(late, D, t('2026-11-13T15:53:00'), none)).toBeNull();
  });

  it('RR-03 a slot after the confirm is sent, however soon (owner report 2026-11-13)', () => {
    // Confirmed 3 min before the slot: the old 5-minute rule dropped this one.
    const soon = task({ startAt: t('2026-11-13T16:00:00'), updatedAt: t('2026-11-13T15:47:00') });
    expect(dueReminder(soon, D, t('2026-11-13T15:50:00'), none)?.slot).toBe('event_before');
  });

  it('RR-03 a task due in 30 min, confirmed now, gets nothing', () => {
    const now = t('2026-11-13T23:29:00');
    const d = task({ dueAt: t('2026-11-13T23:59:00'), updatedAt: now });
    for (let m = 0; m < 30; m++) {
      expect(dueReminder(d, D, new Date(now.getTime() + m * 60_000), none)).toBeNull();
    }
  });

  it('RR-05 a new time gives a new key, so an edited task is reminded again', () => {
    const a = must(dueReminder(event, D, t('2026-11-13T15:50:00'), none));
    const moved = task({ startAt: t('2026-11-13T18:00:00') });
    const b = dueReminder(moved, D, t('2026-11-13T17:50:00'), new Set([reminderKey(a)]));
    expect(b?.slot).toBe('event_before');
  });

  it('after downtime only the latest slot is sent', () => {
    const d = task({ dueAt: t('2026-11-13T23:59:00') });
    const r = dueReminder(d, D, t('2026-11-13T22:30:00'), none);
    expect(r?.slot).toBe('deadline_soon');
    // The evening one is not sent afterwards either.
    expect(dueReminder(d, D, t('2026-11-13T22:31:00'), new Set([reminderKey(must(r))]))).toBeNull();
  });
});

describe('text', () => {
  it('RR-09 event: task and time', () => {
    const e = task({ startAt: t('2026-11-13T15:00:00'), location: '图书馆 A302' });
    const r = must(reminderSlots(e, D)[0]);
    expect(reminderText(e, r, t('2026-11-13T14:50:00'))).toEqual({
      title: '小组会议',
      body: '今天 下午 3:00 开始 · 还有 10 分钟 · 图书馆 A302',
    });
  });

  it('RR-09 deadline: the evening before and 2 h before', () => {
    const d = task({ title: '高数作业', dueAt: t('2026-11-14T23:59:00') });
    const [eve, soon] = reminderSlots(d, D);
    expect(reminderText(d, must(eve), t('2026-11-13T21:00:00')).body).toBe(
      '明天 晚上 11:59 截止 · 还有 27 小时',
    );
    expect(reminderText(d, must(soon), t('2026-11-14T21:59:00')).body).toBe(
      '今天 晚上 11:59 截止 · 还有 2 小时',
    );
  });

  it('spoken time and time left', () => {
    expect(spokenTime(t('2026-11-13T00:30:00'))).toBe('凌晨 0:30');
    expect(spokenTime(t('2026-11-13T09:05:00'))).toBe('上午 9:05');
    expect(spokenTime(t('2026-11-13T12:00:00'))).toBe('中午 12:00');
    expect(spokenTime(t('2026-11-13T15:00:00'))).toBe('下午 3:00');
    expect(timeLeft(90 * 60_000)).toBe('1 小时 30 分钟');
    expect(timeLeft(3 * 86_400_000)).toBe('3 天');
  });

  it('rule line', () => {
    expect(reminderRuleText(D)).toBe('活动开始前 10 分钟；待办前一晚 21:00、截止前 2 小时');
    expect(reminderRuleText({ eventMinutes: null, deadlineMinutes: null, deadlineEve: false })).toBe(
      '活动不提醒；待办不提醒',
    );
  });
});

describe('planSetReminder (the agent changes timing, RR-24 to RR-26)', () => {
  const tasks = [
    { id: 't1', title: '高数考试', startAt: '2026-11-20T01:00:00.000Z' },
    { id: 't2', title: '高数作业', startAt: null },
    { id: 't3', title: '英语作业', startAt: null },
  ];

  it('RR-24 「以后提前 20 分钟提醒我」 changes the event default', () => {
    const p = planSetReminder({ target: 'default', kind: 'event', minutes: 20 }, D, tasks);
    expect(p).toEqual({
      kind: 'settings',
      settings: { ...D, eventMinutes: 20 },
      reply: '好，提醒改为：活动开始前 20 分钟；待办前一晚 21:00、截止前 2 小时。',
    });
  });

  it('「别提醒我了」 with no kind turns both off; no minutes resets to the default', () => {
    const off = planSetReminder({ target: 'default', off: true }, D, tasks);
    expect(off.kind === 'settings' && off.settings).toEqual({
      eventMinutes: null,
      deadlineMinutes: null,
      deadlineEve: false,
    });
    const back = planSetReminder(
      { target: 'default', kind: 'deadline' },
      { ...D, deadlineMinutes: null, deadlineEve: false },
      tasks,
    );
    expect(back.kind === 'settings' && back.settings).toEqual(D);
  });

  it('RR-25 「这个考试提前一天提醒我」 changes one item', () => {
    expect(planSetReminder({ target: 'item', keyword: '高数考试', minutes: 1440 }, D, tasks)).toEqual({
      kind: 'item',
      taskId: 't1',
      alert: { alertMinutes: 1440, alertOff: false },
      reply: '好，「高数考试」会在开始前 1 天提醒你。',
    });
    expect(planSetReminder({ target: 'item', keyword: '英语', off: true }, D, tasks)).toMatchObject({
      taskId: 't3',
      alert: { alertMinutes: null, alertOff: true },
    });
  });

  it("asks when the item is unclear or not found (only the student's own open tasks are searched)", () => {
    expect(planSetReminder({ target: 'item', keyword: '高数', minutes: 30 }, D, tasks)).toEqual({
      kind: 'ask',
      reply: '有几项都和「高数」有关：「高数考试」、「高数作业」。是哪一项？',
    });
    expect(planSetReminder({ target: 'item', keyword: '物理', minutes: 30 }, D, tasks).kind).toBe('ask');
    expect(planSetReminder({ target: 'item', minutes: 30 }, D, tasks).kind).toBe('ask');
  });

  it('RR-26 the range is checked by the schema', () => {
    expect(setReminderArgsSchema.safeParse({ target: 'default', kind: 'event', minutes: -5 }).success).toBe(
      false,
    );
    expect(
      setReminderArgsSchema.safeParse({ target: 'default', kind: 'event', minutes: 20_000 }).success,
    ).toBe(false);
  });
});
