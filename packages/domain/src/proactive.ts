import { z } from 'zod';
import { shanghaiDate, shanghaiWindows } from './time.ts';

/**
 * The proactive loop (ADR 0041, docs/design/agent/proactive.md): with nobody asking, decide whether
 * one finished thing is worth the student's attention now. These are the rules that need no IO:
 * when a look is due, the hard gates in code, and the shapes of the two model replies.
 */

export const LOOK_SLOTS = ['morning', 'afternoon', 'evening'] as const;
export type LookSlot = (typeof LOOK_SLOTS)[number];

export const PROACTIVE_TRIGGERS = [...LOOK_SLOTS, 'after_conversation', 'manual'] as const;
export type ProactiveTrigger = (typeof PROACTIVE_TRIGGERS)[number];

/** Local time (Asia/Shanghai) of each daily look. */
export const LOOK_TIMES: Readonly<Record<LookSlot, { readonly h: number; readonly m: number }>> = {
  morning: { h: 7, m: 40 },
  afternoon: { h: 12, m: 40 },
  evening: { h: 20, m: 40 },
};

/** A look is due from its time for this long (a worker restart must not lose the morning). */
export const LOOK_WINDOW_MINUTES = 90;
/** The look after a conversation: this long after the student's last message… */
export const QUIET_AFTER_MINUTES = 20;
/** …only while that message is younger than this. */
export const AFTER_CONVERSATION_MAX_AGE_MINUTES = 180;
export const AFTER_CONVERSATION_DAILY = 3;
/** 「现在回看一次」 per day. */
export const MANUAL_DAILY = 5;
/** Breaker, not the mechanism: at most this many unasked messages a day. */
export const DAILY_SEND_CAP = 3;
/** Quiet hours, local minutes of the day: from 22:00 to 07:30 nothing is sent. */
export const QUIET_FROM_MINUTE = 22 * 60;
export const QUIET_TO_MINUTE = 7 * 60 + 30;
export const PROACTIVE_PREFERENCES_MAX_CHARS = 500;

export const LOOK_LABELS: Readonly<Record<ProactiveTrigger, string>> = {
  morning: '早上回看',
  afternoon: '中午回看',
  evening: '晚上回看',
  after_conversation: '聊完回看',
  manual: '手动回看',
};

export const proactiveSettingsSchema = z.object({
  off: z.boolean(),
  /** ISO time until which looks are paused; null = not paused. */
  pausedUntil: z.iso.datetime({ offset: true }).nullable(),
  looks: z.array(z.enum(LOOK_SLOTS)).max(3),
  afterConversations: z.boolean(),
  preferences: z.string().max(PROACTIVE_PREFERENCES_MAX_CHARS),
});
export type ProactiveSettings = z.infer<typeof proactiveSettingsSchema>;

/** Conservative defaults (ADR 0041): morning and evening, and the look after a conversation. */
export const DEFAULT_PROACTIVE_SETTINGS: ProactiveSettings = {
  off: false,
  pausedUntil: null,
  looks: ['morning', 'evening'],
  afterConversations: true,
  preferences: '',
};

const OFFSET_MS = 8 * 3_600_000;

/** Minutes since local midnight (Asia/Shanghai). */
export function localMinute(at: Date): number {
  const l = new Date(at.getTime() + OFFSET_MS);
  return l.getUTCHours() * 60 + l.getUTCMinutes();
}

export function isQuietHours(at: Date): boolean {
  const m = localMinute(at);
  return m >= QUIET_FROM_MINUTE || m < QUIET_TO_MINUTE;
}

/** The instant of a look on the local day of `at`. */
export function lookTime(slot: LookSlot, at: Date): Date {
  const t = LOOK_TIMES[slot];
  return new Date(shanghaiWindows(at).dayStart.getTime() + (t.h * 60 + t.m) * 60_000);
}

export const lookSlotKey = (slot: LookSlot, at: Date) => `${slot}:${shanghaiDate(at)}`;
export const afterSlotKey = (messageId: string) => `after:${messageId}`;

/** What the loop knows about the student's recent activity, read before deciding what is due. */
export interface ProactiveActivity {
  /** Slot keys of runs already claimed (any decision). */
  readonly doneKeys: ReadonlySet<string>;
  /** Looks after a conversation already claimed today. */
  readonly afterRunsToday: number;
  /** The student's last message, if any. */
  readonly lastInbound: { readonly id: string; readonly at: Date } | null;
  /** When the latest look of any kind was claimed. */
  readonly lastRunAt: Date | null;
}

export type DueLook =
  | { readonly trigger: LookSlot; readonly slotKey: string }
  | { readonly trigger: 'after_conversation'; readonly slotKey: string; readonly messageId: string };

/**
 * At most one look per tick: a daily look whose time has come (the latest one, if a worker was
 * down), else the look after a conversation. Off means nothing runs, and nothing is logged.
 */
export function dueLook(settings: ProactiveSettings, activity: ProactiveActivity, now: Date): DueLook | null {
  if (settings.off) return null;
  const looks = [...LOOK_SLOTS].reverse().filter((s) => settings.looks.includes(s));
  for (const slot of looks) {
    const t = lookTime(slot, now).getTime();
    const key = lookSlotKey(slot, now);
    if (
      now.getTime() >= t &&
      now.getTime() < t + LOOK_WINDOW_MINUTES * 60_000 &&
      !activity.doneKeys.has(key)
    ) {
      return { trigger: slot, slotKey: key };
    }
  }
  const last = activity.lastInbound;
  if (!settings.afterConversations || !last || isQuietHours(now)) return null;
  const age = now.getTime() - last.at.getTime();
  if (age < QUIET_AFTER_MINUTES * 60_000 || age > AFTER_CONVERSATION_MAX_AGE_MINUTES * 60_000) return null;
  // A look that ran after the message already saw that conversation.
  if (activity.lastRunAt && activity.lastRunAt.getTime() > last.at.getTime()) return null;
  if (activity.afterRunsToday >= AFTER_CONVERSATION_DAILY) return null;
  const key = afterSlotKey(last.id);
  if (activity.doneKeys.has(key)) return null;
  return { trigger: 'after_conversation', slotKey: key, messageId: last.id };
}

export const BLOCK_REASONS = ['paused', 'quiet_hours', 'daily_cap', 'budget', 'no_model'] as const;
export type BlockReason = (typeof BLOCK_REASONS)[number];

/**
 * Hard gates in code, before any model call. A manual look (the student pressed the button) skips
 * the pause, the quiet hours and the cap; never the budget.
 */
export function hardGate(i: {
  readonly settings: ProactiveSettings;
  readonly trigger: ProactiveTrigger;
  readonly now: Date;
  readonly sentToday: number;
  readonly budgetExhausted: boolean;
  readonly hasModel: boolean;
}): BlockReason | null {
  if (!i.hasModel) return 'no_model';
  if (i.budgetExhausted) return 'budget';
  if (i.trigger === 'manual') return null;
  if (i.settings.pausedUntil && Date.parse(i.settings.pausedUntil) > i.now.getTime()) return 'paused';
  if (isQuietHours(i.now)) return 'quiet_hours';
  if (i.sentToday >= DAILY_SEND_CAP) return 'daily_cap';
  return null;
}

// --- the two model replies --------------------------------------------------------------------

export const HANDOFF_TITLE_MAX = 24;
export const HANDOFF_BODY_MAX = 600;

const shortText = (max: number) =>
  z
    .string()
    .nullish()
    .transform((s) => s?.trim().slice(0, max) || null);

/** Prepare: one finished result, or nothing (`handoff: null`). */
export const prepareReplySchema = z.object({
  handoff: z
    .object({
      title: z
        .string()
        .trim()
        .min(1)
        .transform((s) => s.slice(0, HANDOFF_TITLE_MAX)),
      body: z
        .string()
        .trim()
        .min(1)
        .transform((s) => s.slice(0, HANDOFF_BODY_MAX)),
      why_now: shortText(200),
      expires_at: shortText(40),
    })
    .nullable(),
  note: shortText(200),
});
export type PrepareReply = z.infer<typeof prepareReplySchema>;

export const SEND_REASONS = ['useful_now', 'awaited', 'changed'] as const;
export const SKIP_REASONS = [
  'nothing',
  'nothing_new',
  'duplicate',
  'reason_gone',
  'not_useful_now',
  'info_only',
  'bad_moment',
  'against_preference',
  'expired',
] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];

/** Gate: send or skip, with a reason code and one sentence the student can read. */
export const gateReplySchema = z
  .object({
    decision: z.enum(['send', 'skip']),
    reason_code: z.string().nullish(),
    reason: shortText(200),
  })
  .transform((g) => {
    const known: readonly string[] = g.decision === 'send' ? SEND_REASONS : SKIP_REASONS;
    const code = g.reason_code && known.includes(g.reason_code) ? g.reason_code : 'other';
    return { decision: g.decision, reasonCode: code, reason: g.reason };
  });
export type GateReply = z.infer<typeof gateReplySchema>;

/** A handoff whose own expiry has passed is not sent, whatever the gate says. */
export function handoffExpired(expiresAt: string | null, now: Date): boolean {
  if (!expiresAt) return false;
  const t = Date.parse(expiresAt);
  return Number.isFinite(t) && t <= now.getTime();
}

/** The text of the unasked chat message: the title on its own line, then the result. */
export const handoffMessageText = (h: { title: string; body: string }) => `${h.title}\n${h.body}`;

// --- API --------------------------------------------------------------------------------------

export const PROACTIVE_DECISIONS = ['running', 'send', 'skip', 'blocked', 'failed'] as const;
export type ProactiveDecision = (typeof PROACTIVE_DECISIONS)[number];

export const proactiveRunViewSchema = z.object({
  id: z.uuid(),
  trigger: z.enum(PROACTIVE_TRIGGERS),
  decision: z.enum(PROACTIVE_DECISIONS),
  reasonCode: z.string().nullable(),
  /** One line for the student: the gate's reason, the prepare note, or the gate that blocked. */
  reason: z.string().nullable(),
  /** What was prepared, also when it was held back. */
  title: z.string().nullable(),
  body: z.string().nullable(),
  createdAt: z.iso.datetime(),
  openedAt: z.iso.datetime().nullable(),
  feedback: z.enum(['useful', 'not_useful']).nullable(),
});
export type ProactiveRunView = z.infer<typeof proactiveRunViewSchema>;

export const proactiveStateSchema = z.object({
  /** False for students not on the list: the Settings card is not shown. */
  enabled: z.boolean(),
  settings: proactiveSettingsSchema,
  runs: z.array(proactiveRunViewSchema),
  /** Times of the daily looks, e.g. { morning: "07:40" }. */
  lookTimes: z.record(z.enum(LOOK_SLOTS), z.string()),
});
export type ProactiveState = z.infer<typeof proactiveStateSchema>;

export const proactiveFeedbackInputSchema = z.object({ feedback: z.enum(['useful', 'not_useful']) });

const hhmm = (s: LookSlot) =>
  `${String(LOOK_TIMES[s].h).padStart(2, '0')}:${String(LOOK_TIMES[s].m).padStart(2, '0')}`;
export const LOOK_TIME_TEXT: Readonly<Record<LookSlot, string>> = {
  morning: hhmm('morning'),
  afternoon: hhmm('afternoon'),
  evening: hhmm('evening'),
};

/** The reason a row shows when the gate or the code decided; the model's own line wins if there is one. */
export const BLOCK_REASON_TEXT: Readonly<Record<BlockReason, string>> = {
  paused: '你暂停了主动消息。',
  quiet_hours: '22:00 到 07:30 不打扰。',
  daily_cap: '今天已经发了 3 条，不再发。',
  budget: '本月额度用完了。',
  no_model: '模型没有配置。',
};
