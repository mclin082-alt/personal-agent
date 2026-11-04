/**
 * Time windows in Asia/Shanghai (UTC+8, no daylight saving). Usage limits reset at local
 * midnight, on Monday 00:00 and on the 1st of the month (ADR 0014).
 */
const OFFSET_MS = 8 * 3_600_000;
const DAY_MS = 86_400_000;

export interface LimitWindows {
  readonly dayStart: Date;
  readonly nextDay: Date;
  readonly weekStart: Date;
  readonly nextWeek: Date;
  readonly monthStart: Date;
  readonly nextMonth: Date;
}

export function shanghaiWindows(now: Date): LimitWindows {
  const local = new Date(now.getTime() + OFFSET_MS); // read with getUTC* as local time
  const localMidnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const dayStart = localMidnight - OFFSET_MS;
  const daysSinceMonday = (local.getUTCDay() + 6) % 7;
  const weekStart = dayStart - daysSinceMonday * DAY_MS;
  const monthStart = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - OFFSET_MS;
  const nextMonth = Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 1) - OFFSET_MS;
  return {
    dayStart: new Date(dayStart),
    nextDay: new Date(dayStart + DAY_MS),
    weekStart: new Date(weekStart),
    nextWeek: new Date(weekStart + 7 * DAY_MS),
    monthStart: new Date(monthStart),
    nextMonth: new Date(nextMonth),
  };
}

/** `YYYY-MM-DD` of the instant in Asia/Shanghai. */
export function shanghaiDate(at: Date): string {
  return new Date(at.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** ISO 8601 with +08:00, for prompts and display. */
export function shanghaiIso(at: Date): string {
  return `${new Date(at.getTime() + OFFSET_MS).toISOString().slice(0, 19)}+08:00`;
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

/** Student-facing short form, e.g. `11月7日 周五 23:59` (product text). */
export function formatShanghai(at: Date): string {
  const l = new Date(at.getTime() + OFFSET_MS);
  const hh = String(l.getUTCHours()).padStart(2, '0');
  const mm = String(l.getUTCMinutes()).padStart(2, '0');
  return `${l.getUTCMonth() + 1}月${l.getUTCDate()}日 周${WEEKDAYS[l.getUTCDay()]} ${hh}:${mm}`;
}
