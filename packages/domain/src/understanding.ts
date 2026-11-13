import { z } from 'zod';
import { alertMinutesSchema } from './reminders.ts';
import { shanghaiDate } from './time.ts';

/**
 * Notice understanding (PRD F04, architecture §7). The model returns `Extraction`; everything
 * it says is data, validated here, and it can never create or change a task by itself.
 */
/** Types the model may extract from a notice. */
export const NOTICE_TASK_TYPES = ['submit', 'attend', 'collect'] as const;
/** All task types; `other` is used for goal tasks (habits such as "早起称体重"). */
export const TASK_TYPES = [...NOTICE_TASK_TYPES, 'other'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

/**
 * A missing or null score counts as 0 (unsure), so the field is shown for checking. Models often
 * leave out the score of a field they set to null (e.g. no location); rejecting the whole reply
 * for that made a correct task fail (2026-11-11 phone test).
 */
const confidence = z
  .number()
  .min(0)
  .max(1)
  .nullish()
  .transform((v) => v ?? 0);
const optionalText = (max: number) =>
  z
    .string()
    .nullish()
    .transform((s) => {
      const t = s?.trim() ?? '';
      return t ? t.slice(0, max) : null;
    });

/** Exactly what the model must return (JSON). Extra keys are ignored. */
export const extractionSchema = z.object({
  is_task: z.boolean(),
  /** True when this message answers the open question about the earlier notice in the prompt. */
  answers_previous: z.boolean().optional().default(false),
  type: z
    .enum(NOTICE_TASK_TYPES)
    .nullish()
    .transform((v) => v ?? null),
  title: optionalText(80),
  /** ISO 8601 with an explicit offset, or null when the notice gives no deadline. */
  due_at: z
    .string()
    .nullish()
    .transform((s) => s ?? null),
  /**
   * Start of an appointment that has both a start and an end ("2 点到 2 点半"); due_at is then
   * the end. Null for plain deadlines.
   */
  start_at: z
    .string()
    .nullish()
    .transform((s) => s ?? null),
  location: optionalText(120),
  requirements: optionalText(500),
  confidence: z
    .object({
      type: confidence,
      title: confidence,
      due_at: confidence,
      location: confidence,
    })
    .nullish()
    .transform((c) => c ?? { type: 0, title: 0, due_at: 0, location: 0 }),
  /** One short question to the student when something important is missing or unclear. */
  question: optionalText(200),
});
export type Extraction = z.infer<typeof extractionSchema>;

/** Fields a student confirms; the same shape is used for edits and manual tasks. */
export const taskFieldsSchema = z
  .object({
    type: z.enum(TASK_TYPES),
    title: z.string().trim().min(1).max(80),
    /** The deadline; for an appointment (startAt set) the end time. */
    dueAt: z.iso.datetime({ offset: true }).nullable(),
    /** Appointment start. When set, the task is a time block from startAt to dueAt. */
    startAt: z.iso.datetime({ offset: true }).nullable().default(null),
    location: z.string().trim().max(120).nullable(),
    requirements: z.string().trim().max(500).nullable(),
    /**
     * When to notify, minutes before the start or deadline; null = off (round 2, ADR 0035). An
     * ordinary field like the title. Absent = not said: a new item gets the student's default,
     * an edit keeps the current value.
     */
    alertMinutes: alertMinutesSchema.nullable().optional(),
  })
  .refine((f) => validTimeRange(f.startAt, f.dueAt), {
    message: 'startAt needs an end (dueAt) after it',
    path: ['startAt'],
  });
export type TaskFields = z.infer<typeof taskFieldsSchema>;

/** A start time is valid only with an end after it. */
export function validTimeRange(startAt: string | null | undefined, dueAt: string | null): boolean {
  if (!startAt) return true;
  if (!dueAt) return false;
  return new Date(startAt).getTime() < new Date(dueAt).getTime();
}

/** Older stored proposals have no startAt. */
export function withStart(f: Omit<TaskFields, 'startAt'> & { startAt?: string | null }): TaskFields {
  return { ...f, startAt: f.startAt ?? null };
}

export type FieldConfidence = Extraction['confidence'];

/** Below this, a key field counts as unknown and the student is asked (F04). */
export const CONFIDENCE_THRESHOLD = 0.6;

export type ProposalDraft =
  | { readonly kind: 'not_task' }
  | {
      readonly kind: 'proposal';
      /** Missing type defaults to `submit` only for display; needsInfo is then true. */
      readonly fields: TaskFields;
      readonly confidence: FieldConfidence;
      readonly needsInfo: boolean;
      readonly question: string | null;
    };

const ISO_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** Deadlines more than this far before the message are treated as wrong (a past year, say). */
const MAX_PAST_MS = 2 * 86_400_000;

/**
 * Turns a validated extraction into a proposal draft. Rules (F04): missing fields stay empty,
 * never invented; a malformed or implausible deadline is dropped; low confidence on type,
 * title or deadline means "ask", with a default question if the model gave none.
 */
export function buildProposalDraft(x: Extraction, receivedAt: Date): ProposalDraft {
  if (!x.is_task) return { kind: 'not_task' };
  const conf = { ...x.confidence };

  const plausible = (v: string | null): string | null => {
    if (!v || !ISO_WITH_OFFSET.test(v)) return null;
    const t = new Date(v);
    if (Number.isNaN(t.getTime()) || t.getTime() < receivedAt.getTime() - MAX_PAST_MS) return null;
    return t.toISOString();
  };
  const dueAt = plausible(x.due_at);
  let startAt = plausible(x.start_at);
  if (!validTimeRange(startAt, dueAt)) startAt = null;
  if (!dueAt) conf.due_at = 0;
  if (!x.type) conf.type = 0;
  if (!x.title) conf.title = 0;
  if (!x.location) conf.location = 0;

  const unsure = {
    type: conf.type < CONFIDENCE_THRESHOLD,
    title: conf.title < CONFIDENCE_THRESHOLD,
    dueAt: conf.due_at < CONFIDENCE_THRESHOLD,
  };
  const needsInfo = unsure.type || unsure.title || unsure.dueAt;
  let question = needsInfo ? x.question : null;
  if (needsInfo && !question) {
    question = unsure.dueAt
      ? '截止时间是什么时候？'
      : unsure.title
        ? '这件事具体是什么？'
        : '这是要提交、参加还是领取？';
  }
  return {
    kind: 'proposal',
    fields: {
      type: x.type ?? 'submit',
      title: x.title ?? '待补充',
      dueAt,
      startAt,
      location: x.location,
      requirements: x.requirements,
    },
    confidence: conf,
    needsInfo,
    question,
  };
}

/** Task-level dedup key (F06): type + normalized title + deadline date in Asia/Shanghai. */
export function dedupeKey(fields: Pick<TaskFields, 'type' | 'title' | 'dueAt'>): string {
  const title = fields.title
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\s\p{P}\p{S}]/gu, '');
  const date = fields.dueAt ? shanghaiDate(new Date(fields.dueAt)) : 'none';
  return `${fields.type}|${title}|${date}`;
}

/**
 * Message-level dedup form (F06), used only for the content hash; the stored text is unchanged.
 * Chinese has no spaces between words, so all whitespace is dropped, not collapsed.
 */
export function normalizeMessageText(text: string): string {
  return text.normalize('NFKC').replace(/\s+/g, '');
}

/** True when an update proposal would change nothing on the task. */
export function sameTaskFields(a: TaskFields, b: TaskFields): boolean {
  return (
    a.type === b.type &&
    a.title === b.title &&
    (a.dueAt ? new Date(a.dueAt).getTime() : null) === (b.dueAt ? new Date(b.dueAt).getTime() : null) &&
    (a.startAt ? new Date(a.startAt).getTime() : null) ===
      (b.startAt ? new Date(b.startAt).getTime() : null) &&
    (a.location ?? null) === (b.location ?? null) &&
    (a.requirements ?? null) === (b.requirements ?? null)
  );
}
