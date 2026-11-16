import { describe, expect, it } from 'vitest';
import {
  matchItem,
  normalizeTimes,
  overlapLine,
  overlapping,
  planEdit,
  repeatDates,
  repeatWord,
  stated,
  statedDefault,
  statedRepeat,
  writeItemsArgsSchema,
} from './write-items.ts';

const current = {
  type: 'attend' as const,
  title: '高数考试',
  startAt: '2026-11-20T01:00:00.000Z',
  dueAt: '2026-11-20T03:00:00.000Z',
  location: null,
  requirements: null,
  alertMinutes: 10,
};

describe('write_items', () => {
  it('RR-30 「这个考试提前一天提醒我」 changes only the alert, shown old → new', () => {
    const p = planEdit(current, { match: '考试', alert_minutes: 1440 });
    expect(p).toEqual({
      kind: 'edit',
      fields: { ...current, alertMinutes: 1440, alertMinutes2: null, allDay: false },
      changes: ['提醒：提前 10 分钟 → 提前 1 天'],
    });
  });

  it('a new start keeps the length of the block; off is null', () => {
    const p = planEdit(current, { match: '考试', start_at: '2026-11-20T10:00:00+08:00', alert_off: true });
    expect(p.kind === 'edit' && p.fields).toMatchObject({
      startAt: '2026-11-20T10:00:00+08:00',
      dueAt: '2026-11-20T04:00:00.000Z',
      alertMinutes: null,
    });
    expect(p.kind === 'edit' && p.changes).toEqual([
      '开始：11月20日 09:00 → 11月20日 10:00',
      '结束：11月20日 11:00 → 11月20日 12:00',
      '提醒：提前 10 分钟 → 不提醒',
    ]);
  });

  it('nothing to change; an impossible time is refused', () => {
    expect(planEdit(current, { match: '考试', alert_minutes: 10 }).kind).toBe('unchanged');
    expect(planEdit(current, { match: '考试', due_at: '2026-11-19T00:00:00+08:00' }).kind).toBe('invalid');
  });

  it('match: exact title first, else the one containing the keyword; else none or many', () => {
    const open = [
      { id: 'a', title: '高数考试' },
      { id: 'b', title: '高数作业' },
      { id: 'c', title: '高数' },
    ];
    expect(matchItem('高数', open)).toEqual({ kind: 'one', item: open[2] });
    expect(matchItem('作业', open)).toEqual({ kind: 'one', item: open[1] });
    expect(matchItem('物理', open).kind).toBe('none');
    expect(matchItem('高数', open.slice(0, 2)).kind).toBe('many');
  });

  it('RR-32 the range is checked; stated values', () => {
    expect(writeItemsArgsSchema.safeParse({ items: [{ alert_minutes: -5 }] }).success).toBe(false);
    expect(writeItemsArgsSchema.safeParse({ items: [{ alert_minutes: 20_000 }] }).success).toBe(false);
    expect(writeItemsArgsSchema.safeParse({ items: [] }).success).toBe(false);
    expect(stated({ alert_minutes: 30 })).toBe(30);
    expect(stated({ alert_minutes: 30, alert_off: true })).toBeNull();
    expect(stated({})).toBeUndefined();
    const a = writeItemsArgsSchema.parse({ default_alert_minutes: 20 });
    expect(statedDefault(a)).toBe(20);
  });
});

describe('N17: all-day, repeat, overlap, second alert', () => {
  it('an all-day event runs 00:00 to 23:59; a date-only task is due 23:59', () => {
    expect(
      normalizeTimes({
        startAt: '2026-11-18T06:30:00.000Z',
        dueAt: '2026-11-19T02:00:00.000Z',
        allDay: true,
      }),
    ).toEqual({ startAt: '2026-11-17T16:00:00.000Z', dueAt: '2026-11-19T15:59:00.000Z', allDay: true });
    expect(normalizeTimes({ startAt: null, dueAt: '2026-11-20T06:00:00.000Z', allDay: true })).toEqual({
      startAt: null,
      dueAt: '2026-11-20T15:59:00.000Z',
      allDay: true,
    });
    const timed = { startAt: null, dueAt: '2026-11-20T06:00:00.000Z', allDay: false };
    expect(normalizeTimes(timed)).toBe(timed);
  });

  it('repeat: weekly on given weekdays up to the end date; too many is refused; the end is required', () => {
    // 2026-11-16 is a Monday.
    expect(repeatDates('2026-11-16', { freq: 'weekly', weekdays: [1, 3], until: '2026-11-25' })).toEqual({
      ok: true,
      dates: ['2026-11-16', '2026-11-18', '2026-11-23', '2026-11-25'],
    });
    expect(repeatDates('2026-11-16', { freq: 'daily', weekdays: [], until: '2026-11-18' })).toEqual({
      ok: true,
      dates: ['2026-11-16', '2026-11-17', '2026-11-18'],
    });
    expect(repeatDates('2026-01-31', { freq: 'monthly', weekdays: [], until: '2026-04-30' })).toEqual({
      ok: true,
      dates: ['2026-01-31', '2026-03-31'],
    });
    expect(repeatDates('2026-11-16', { freq: 'daily', weekdays: [], until: '2027-11-16' })).toEqual({
      ok: false,
      reason: 'too_many',
    });
    expect(repeatDates('2026-11-16', { freq: 'daily', weekdays: [], until: '2026-11-01' }).ok).toBe(false);
    expect(statedRepeat({ repeat: { freq: 'weekly', weekdays: [2] } })).toBe('needs_until');
    expect(repeatWord({ freq: 'weekly', weekdays: [3, 1], until: '2026-12-20' })).toBe(
      '每周一、三 · 到 12月20日',
    );
  });

  it('overlap: events whose blocks intersect are named; tasks and all-day items never overlap', () => {
    const meeting = {
      id: 'a',
      title: '开组会',
      startAt: '2026-11-18T06:00:00Z',
      dueAt: '2026-11-18T06:00:00Z',
    };
    const english = {
      id: 'b',
      title: '大学英语',
      startAt: '2026-11-18T06:00:00Z',
      dueAt: '2026-11-18T07:40:00Z',
    };
    const task = { id: 'c', title: '交报告', startAt: null, dueAt: '2026-11-18T06:10:00Z' };
    const allDay = { ...english, id: 'd', title: '四级报名', allDay: true };
    expect(overlapping(meeting, [english, task, allDay]).map((t) => t.title)).toEqual(['大学英语']);
    expect(overlapLine(['大学英语'])).toBe('与「大学英语」时间重叠');
  });

  it('an edit can set a second alert and turn all-day on, listed old → new', () => {
    const p = planEdit(current, { match: '考试', alert_minutes_2: 1440, all_day: true });
    expect(p.kind === 'edit' && p.fields).toMatchObject({
      allDay: true,
      alertMinutes2: 1440,
      startAt: '2026-11-19T16:00:00.000Z',
      dueAt: '2026-11-20T15:59:00.000Z',
    });
    expect(p.kind === 'edit' && p.changes).toContain('第二次提醒：无 → 提前 1 天');
    expect(p.kind === 'edit' && p.changes[0]).toBe('改为全天');
  });
});
