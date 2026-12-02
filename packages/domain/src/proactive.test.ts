import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PROACTIVE_SETTINGS,
  dueLook,
  gateReplySchema,
  handoffExpired,
  hardGate,
  isQuietHours,
  lookTime,
  type ProactiveActivity,
  prepareReplySchema,
} from './proactive.ts';

/** Local Asia/Shanghai time on 2026-12-02 as an instant. */
const local = (hh: number, mm: number, day = 2) => new Date(Date.UTC(2026, 11, day, hh - 8, mm));

const quiet: ProactiveActivity = {
  doneKeys: new Set(),
  afterRunsToday: 0,
  lastInbound: null,
  lastRunAt: null,
};

describe('when a look is due (ADR 0041)', () => {
  it('a daily look is due from its time for 90 minutes, once', () => {
    expect(lookTime('morning', local(12, 0)).toISOString()).toBe(local(7, 40).toISOString());
    expect(dueLook(DEFAULT_PROACTIVE_SETTINGS, quiet, local(7, 39))).toBeNull();
    expect(dueLook(DEFAULT_PROACTIVE_SETTINGS, quiet, local(7, 40))).toEqual({
      trigger: 'morning',
      slotKey: 'morning:2026-12-02',
    });
    expect(dueLook(DEFAULT_PROACTIVE_SETTINGS, quiet, local(9, 10))).toBeNull();
    const done = { ...quiet, doneKeys: new Set(['morning:2026-12-02']) };
    expect(dueLook(DEFAULT_PROACTIVE_SETTINGS, done, local(7, 45))).toBeNull();
  });

  it('only the looks the student keeps on; off means nothing at all', () => {
    expect(dueLook(DEFAULT_PROACTIVE_SETTINGS, quiet, local(12, 45))).toBeNull();
    const noon = { ...DEFAULT_PROACTIVE_SETTINGS, looks: ['afternoon' as const] };
    expect(dueLook(noon, quiet, local(12, 45))?.trigger).toBe('afternoon');
    expect(dueLook({ ...DEFAULT_PROACTIVE_SETTINGS, off: true }, quiet, local(7, 45))).toBeNull();
  });

  it('after a conversation: 20 minutes after the last message, once, not in quiet hours', () => {
    const talked = { ...quiet, lastInbound: { id: 'm1', at: local(15, 0) } };
    expect(dueLook(DEFAULT_PROACTIVE_SETTINGS, talked, local(15, 19))).toBeNull();
    expect(dueLook(DEFAULT_PROACTIVE_SETTINGS, talked, local(15, 20))).toEqual({
      trigger: 'after_conversation',
      slotKey: 'after:m1',
      messageId: 'm1',
    });
    expect(dueLook(DEFAULT_PROACTIVE_SETTINGS, talked, local(18, 1))).toBeNull();
    expect(
      dueLook(DEFAULT_PROACTIVE_SETTINGS, { ...talked, doneKeys: new Set(['after:m1']) }, local(15, 30)),
    ).toBeNull();
    expect(dueLook(DEFAULT_PROACTIVE_SETTINGS, { ...talked, afterRunsToday: 3 }, local(15, 30))).toBeNull();
    // A look that ran after the message already covered it.
    expect(
      dueLook(DEFAULT_PROACTIVE_SETTINGS, { ...talked, lastRunAt: local(15, 5) }, local(15, 30)),
    ).toBeNull();
    const late = { ...quiet, lastInbound: { id: 'm2', at: local(22, 0) } };
    expect(dueLook(DEFAULT_PROACTIVE_SETTINGS, late, local(22, 25))).toBeNull();
    expect(
      dueLook({ ...DEFAULT_PROACTIVE_SETTINGS, afterConversations: false }, talked, local(15, 30)),
    ).toBeNull();
  });

  it('a daily look comes before the look after a conversation in the same tick', () => {
    const talked = { ...quiet, lastInbound: { id: 'm1', at: local(20, 15) } };
    expect(dueLook(DEFAULT_PROACTIVE_SETTINGS, talked, local(20, 40))?.trigger).toBe('evening');
  });
});

describe('hard gates', () => {
  const base = {
    settings: DEFAULT_PROACTIVE_SETTINGS,
    trigger: 'morning' as const,
    now: local(7, 40),
    sentToday: 0,
    budgetExhausted: false,
    hasModel: true,
  };

  it('pause, quiet hours, the daily cap, the budget, no model', () => {
    expect(hardGate(base)).toBeNull();
    const paused = { ...DEFAULT_PROACTIVE_SETTINGS, pausedUntil: local(23, 0).toISOString() };
    expect(hardGate({ ...base, settings: paused })).toBe('paused');
    expect(hardGate({ ...base, now: local(23, 0) })).toBe('quiet_hours');
    expect(hardGate({ ...base, sentToday: 3 })).toBe('daily_cap');
    expect(hardGate({ ...base, budgetExhausted: true })).toBe('budget');
    expect(hardGate({ ...base, hasModel: false })).toBe('no_model');
  });

  it('a manual look skips the pause, quiet hours and cap, never the budget', () => {
    const paused = { ...DEFAULT_PROACTIVE_SETTINGS, pausedUntil: local(23, 0).toISOString() };
    expect(
      hardGate({ ...base, trigger: 'manual', settings: paused, now: local(23, 30), sentToday: 9 }),
    ).toBeNull();
    expect(hardGate({ ...base, trigger: 'manual', budgetExhausted: true })).toBe('budget');
  });

  it('quiet hours run from 22:00 to 07:30', () => {
    expect(isQuietHours(local(21, 59))).toBe(false);
    expect(isQuietHours(local(22, 0))).toBe(true);
    expect(isQuietHours(local(7, 29, 3))).toBe(true);
    expect(isQuietHours(local(7, 30, 3))).toBe(false);
  });
});

describe('model replies', () => {
  it('prepare: nothing, or one handoff cut to size', () => {
    expect(prepareReplySchema.parse({ handoff: null, note: '今天没有新情况' })).toEqual({
      handoff: null,
      note: '今天没有新情况',
    });
    const r = prepareReplySchema.parse({
      handoff: { title: '明天三件事的顺序', body: 'x'.repeat(900), why_now: '今晚准备', expires_at: null },
    });
    expect(r.handoff?.body).toHaveLength(600);
    expect(r.note).toBeNull();
    expect(prepareReplySchema.safeParse({ handoff: { title: '', body: 'x' } }).success).toBe(false);
  });

  it('gate: an unknown reason code becomes other', () => {
    expect(gateReplySchema.parse({ decision: 'skip', reason_code: 'duplicate', reason: '昨天发过' })).toEqual(
      {
        decision: 'skip',
        reasonCode: 'duplicate',
        reason: '昨天发过',
      },
    );
    expect(
      gateReplySchema.parse({ decision: 'send', reason_code: 'duplicate', reason: 'x' }).reasonCode,
    ).toBe('other');
    expect(gateReplySchema.safeParse({ decision: 'maybe' }).success).toBe(false);
  });

  it('a handoff past its own expiry is not sent', () => {
    expect(handoffExpired(null, local(9, 0))).toBe(false);
    expect(handoffExpired('2026-12-02T08:00:00+08:00', local(9, 0))).toBe(true);
    expect(handoffExpired('2026-12-02T18:00:00+08:00', local(9, 0))).toBe(false);
    expect(handoffExpired('不是时间', local(9, 0))).toBe(false);
  });
});
