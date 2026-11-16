import { describe, expect, it } from 'vitest';
import {
  alertWord,
  DEFAULT_REMINDER_SETTINGS as D,
  dueReminder,
  type ReminderTask,
  reminderKey,
  reminderRuleText,
  reminderSlot,
  reminderText,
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
    alertMinutes: 10,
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

describe('reminderSlot (round 2: the alert is a field of the item)', () => {
  it('RR-01 event: anchor − alert', () => {
    const r = reminderSlot(task({ startAt: t('2026-11-13T16:00:00'), dueAt: t('2026-11-13T17:00:00') }));
    expect(iso(must(r).at)).toBe(iso(t('2026-11-13T15:50:00')));
  });

  it('RR-02 deadline: the same rule, before the deadline', () => {
    const r = reminderSlot(task({ dueAt: t('2026-11-13T23:59:00'), alertMinutes: 120 }));
    expect(iso(must(r).at)).toBe(iso(t('2026-11-13T21:59:00')));
  });

  it('RR-29 「提前一天」 is just a value', () => {
    const r = reminderSlot(task({ dueAt: t('2026-11-20T09:00:00'), alertMinutes: 1440 }));
    expect(iso(must(r).at)).toBe(iso(t('2026-11-19T09:00:00')));
  });

  it('RR-04 no time, or alert off (null): nothing', () => {
    expect(reminderSlot(task({}))).toBeNull();
    expect(reminderSlot(task({ dueAt: t('2026-11-13T23:59:00'), alertMinutes: null }))).toBeNull();
  });
});

describe('dueReminder', () => {
  const event = task({ startAt: t('2026-11-13T16:00:00') });
  const none = new Set<string>();

  it('nothing before its time, the notification at its time', () => {
    expect(dueReminder(event, t('2026-11-13T15:49:00'), none)).toBeNull();
    expect(dueReminder(event, t('2026-11-13T15:50:00'), none)?.slot).toBe('alert');
  });

  it('RR-07 never twice', () => {
    const r = dueReminder(event, t('2026-11-13T15:50:00'), none);
    expect(dueReminder(event, t('2026-11-13T15:51:00'), new Set([reminderKey(must(r))]))).toBeNull();
  });

  it('RR-08 late but before the start: still sent; after the start: never', () => {
    expect(dueReminder(event, t('2026-11-13T15:58:00'), none)?.slot).toBe('alert');
    expect(dueReminder(event, t('2026-11-13T16:00:00'), none)).toBeNull();
  });

  it('RR-03 a notification already past when the task was confirmed is skipped', () => {
    const late = task({ startAt: t('2026-11-13T16:00:00'), updatedAt: t('2026-11-13T15:52:00') });
    expect(dueReminder(late, t('2026-11-13T15:53:00'), none)).toBeNull();
  });

  it('RR-03 one after the confirm is sent, however soon (owner report 2026-11-13)', () => {
    const soon = task({ startAt: t('2026-11-13T16:00:00'), updatedAt: t('2026-11-13T15:47:00') });
    expect(dueReminder(soon, t('2026-11-13T15:50:00'), none)?.slot).toBe('alert');
  });

  it('RR-05 / RR-33 a new time or a new alert gives a new key, so it is sent again', () => {
    const a = must(dueReminder(event, t('2026-11-13T15:50:00'), none));
    const moved = task({ startAt: t('2026-11-13T18:00:00') });
    expect(dueReminder(moved, t('2026-11-13T17:50:00'), new Set([reminderKey(a)]))?.slot).toBe('alert');
    const nearer = task({ startAt: t('2026-11-13T16:00:00'), alertMinutes: 5 });
    expect(dueReminder(nearer, t('2026-11-13T15:55:00'), new Set([reminderKey(a)]))?.slot).toBe('alert');
  });
});

describe('text', () => {
  it('RR-09 event: task and time', () => {
    const e = task({ startAt: t('2026-11-13T15:00:00'), location: '图书馆 A302' });
    expect(reminderText(e, must(reminderSlot(e)), t('2026-11-13T14:50:00'))).toEqual({
      title: '小组会议',
      body: '今天 下午 3:00 开始 · 还有 10 分钟 · 图书馆 A302',
    });
  });

  it('RR-09 deadline', () => {
    const d = task({ title: '高数作业', dueAt: t('2026-11-14T23:59:00'), alertMinutes: 120 });
    expect(reminderText(d, must(reminderSlot(d)), t('2026-11-14T21:59:00')).body).toBe(
      '今天 晚上 11:59 截止 · 还有 2 小时',
    );
  });

  it('spoken time, time left, alert words, rule line', () => {
    expect(spokenTime(t('2026-11-13T00:30:00'))).toBe('凌晨 0:30');
    expect(spokenTime(t('2026-11-13T15:00:00'))).toBe('下午 3:00');
    expect(timeLeft(90 * 60_000)).toBe('1 小时 30 分钟');
    expect(timeLeft(3 * 86_400_000)).toBe('3 天');
    expect(alertWord(0)).toBe('准点');
    expect(alertWord(10)).toBe('提前 10 分钟');
    expect(alertWord(1440)).toBe('提前 1 天');
    expect(alertWord(null)).toBe('不提醒');
    expect(reminderRuleText(D)).toBe('新事项默认提前 10 分钟提醒');
    expect(reminderRuleText({ defaultAlertMinutes: null })).toBe('新事项默认不提醒');
  });
});

describe('N17: second alert and all-day', () => {
  it('two alerts are sent in time order, each once', () => {
    const t2 = task({ dueAt: t('2026-11-20T18:00:00'), alertMinutes: 10, alertMinutes2: 1440 });
    const first = dueReminder(t2, t('2026-11-19T18:05:00'), new Set());
    expect(first?.slot).toBe('alert2');
    const sent = new Set([reminderKey(must(first))]);
    expect(dueReminder(t2, t('2026-11-19T18:06:00'), sent)).toBeNull();
    expect(dueReminder(t2, t('2026-11-20T17:51:00'), sent)?.slot).toBe('alert');
  });

  it('an all-day event counts its alert back from 09:00 of its day (owner, 2026-11-16)', () => {
    const e = task({
      startAt: t('2026-11-20T00:00:00'),
      dueAt: t('2026-11-20T23:59:00'),
      allDay: true,
      alertMinutes: 0,
    });
    expect(reminderSlot(e)?.at).toEqual(t('2026-11-20T09:00:00'));
    expect(reminderText(e, must(reminderSlot(e)), t('2026-11-20T09:00:00')).body).toBe('今天 全天');
  });
});

describe('「准点」 (0 minutes; owner decision 2026-11-16: it never sent before)', () => {
  const onTime = task({ startAt: t('2026-11-13T16:00:00'), alertMinutes: 0 });
  const none = new Set<string>();

  it('is due at the time and for 10 minutes after, then no more', () => {
    expect(dueReminder(onTime, t('2026-11-13T15:59:00'), none)).toBeNull();
    expect(dueReminder(onTime, t('2026-11-13T16:00:00'), none)?.slot).toBe('alert');
    expect(dueReminder(onTime, t('2026-11-13T16:05:00'), none)?.slot).toBe('alert');
    expect(dueReminder(onTime, t('2026-11-13T16:11:00'), none)).toBeNull();
  });

  it('is sent once', () => {
    const r = must(dueReminder(onTime, t('2026-11-13T16:00:00'), none));
    expect(dueReminder(onTime, t('2026-11-13T16:01:00'), new Set([reminderKey(r)]))).toBeNull();
  });

  it('says 「现在」, not 「还有 1 分钟」', () => {
    const r = must(dueReminder(onTime, t('2026-11-13T16:00:00'), none));
    expect(reminderText(onTime, r, t('2026-11-13T16:00:20')).body).toBe('今天 下午 4:00 开始 · 现在');
  });

  it('a second alert of 0 minutes works the same', () => {
    const two = task({ startAt: t('2026-11-13T16:00:00'), alertMinutes: 10, alertMinutes2: 0 });
    const first = must(dueReminder(two, t('2026-11-13T15:50:00'), none));
    expect(dueReminder(two, t('2026-11-13T16:02:00'), new Set([reminderKey(first)]))?.slot).toBe('alert2');
  });

  it('other alerts still stop at the time', () => {
    const ten = task({ startAt: t('2026-11-13T16:00:00'), alertMinutes: 10 });
    expect(dueReminder(ten, t('2026-11-13T16:01:00'), none)).toBeNull();
  });
});
