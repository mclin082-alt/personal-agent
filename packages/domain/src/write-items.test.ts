import { describe, expect, it } from 'vitest';
import { matchItem, planEdit, stated, statedDefault, writeItemsArgsSchema } from './write-items.ts';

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
      fields: { ...current, alertMinutes: 1440 },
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
