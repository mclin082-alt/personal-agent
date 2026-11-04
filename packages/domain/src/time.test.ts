import { describe, expect, it } from 'vitest';
import { formatShanghai, shanghaiDate, shanghaiIso, shanghaiWindows } from './time.ts';

describe('shanghaiWindows', () => {
  it('resets at local midnight, Monday 00:00 and the 1st of the month', () => {
    // Wed 2026-11-04 23:30 Shanghai = 15:30Z
    const w = shanghaiWindows(new Date('2026-11-04T15:30:00Z'));
    expect(w.dayStart.toISOString()).toBe('2026-11-03T16:00:00.000Z');
    expect(w.nextDay.toISOString()).toBe('2026-11-04T16:00:00.000Z');
    expect(w.weekStart.toISOString()).toBe('2026-11-01T16:00:00.000Z'); // Mon 11-02 00:00
    expect(w.nextWeek.toISOString()).toBe('2026-11-08T16:00:00.000Z');
    expect(w.monthStart.toISOString()).toBe('2026-10-31T16:00:00.000Z');
    expect(w.nextMonth.toISOString()).toBe('2026-11-30T16:00:00.000Z');
  });

  it('just after local midnight belongs to the new day (UTC is still the previous day)', () => {
    const w = shanghaiWindows(new Date('2026-11-04T16:05:00Z')); // Thu 00:05 local
    expect(w.dayStart.toISOString()).toBe('2026-11-04T16:00:00.000Z');
  });

  it('a Sunday belongs to the week that started the previous Monday; December rolls the year', () => {
    const w = shanghaiWindows(new Date('2026-12-06T10:00:00Z')); // Sun 18:00 local
    expect(w.weekStart.toISOString()).toBe('2026-11-29T16:00:00.000Z');
    expect(w.nextMonth.toISOString()).toBe('2026-12-31T16:00:00.000Z');
  });
});

describe('formatting', () => {
  it('formats in Asia/Shanghai', () => {
    const t = new Date('2026-11-06T15:59:00Z');
    expect(shanghaiDate(t)).toBe('2026-11-06');
    expect(shanghaiIso(t)).toBe('2026-11-06T23:59:00+08:00');
    expect(formatShanghai(t)).toBe('11月6日 周五 23:59');
  });
});
