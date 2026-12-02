import { z } from 'zod';
import { artifactSummarySchema } from '../artifacts.ts';
import { attachmentViewSchema } from '../attachments.ts';
import { EVIDENCE_LEVELS, TASK_STATES } from '../task-state.ts';
import { TASK_TYPES, taskFieldsSchema } from '../understanding.ts';
import { repeatRuleSchema } from '../write-items.ts';

/** HTTP shapes for S2: messages, proposals, tasks, usage (F02, F04–F06, F13). */

export const MESSAGE_MAX_CHARS = 4000;

export const sendMessageRequestSchema = z.object({
  text: z.string().trim().min(1).max(MESSAGE_MAX_CHARS),
});
export type SendMessageRequest = z.infer<typeof sendMessageRequestSchema>;

export const MESSAGE_STATUSES = ['received', 'processing', 'processed', 'limited', 'failed'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

export const PROPOSAL_STATUSES = [
  'pending', // waiting for the student
  'accepted', // confirmed as proposed
  'edited', // confirmed with edits
  'rejected',
  'duplicate', // same as an open task; nothing to confirm
  'superseded', // replaced by a later proposal (answer to a question)
] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

const fieldConfidenceSchema = z.object({
  type: z.number(),
  title: z.number(),
  due_at: z.number(),
  location: z.number(),
});

export const proposalViewSchema = z.object({
  id: z.uuid(),
  status: z.enum(PROPOSAL_STATUSES),
  fields: taskFieldsSchema,
  confidence: fieldConfidenceSchema,
  needsInfo: z.boolean(),
  question: z.string().nullable(),
  /** Set when the proposal updates an existing open task instead of creating one. */
  targetTaskId: z.uuid().nullable(),
  taskId: z.uuid().nullable(),
});
export type ProposalView = z.infer<typeof proposalViewSchema>;

export const messageViewSchema = z.object({
  id: z.uuid(),
  direction: z.enum(['in', 'out']),
  text: z.string(),
  status: z.enum(MESSAGE_STATUSES).nullable(),
  createdAt: z.iso.datetime(),
  attachments: z.array(attachmentViewSchema),
  proposal: proposalViewSchema.nullable(),
  /** Outbound only: the document this reply presents (Libraries). */
  artifact: artifactSummarySchema.nullable(),
  /** Outbound only: the items this reply wrote or changed (N17), read back from the saved rows. */
  items: z.lazy(() => itemsReplyViewSchema).nullable(),
  /** Outbound only: set when the student did not ask for this message (proactive loop, ADR 0041). */
  proactiveRunId: z.uuid().nullable(),
});
export type MessageView = z.infer<typeof messageViewSchema>;

export const conversationResponseSchema = z.object({ messages: z.array(messageViewSchema) });
export type ConversationResponse = z.infer<typeof conversationResponseSchema>;

export const sendMessageResponseSchema = z.object({
  message: messageViewSchema,
  /** True when the same text was already received; no new message and no model call. */
  duplicate: z.boolean(),
});
export type SendMessageResponse = z.infer<typeof sendMessageResponseSchema>;

export const confirmProposalRequestSchema = z.object({
  /** Present when the student edited the proposal before confirming. */
  fields: taskFieldsSchema.optional(),
});
export type ConfirmProposalRequest = z.infer<typeof confirmProposalRequestSchema>;

export const taskViewSchema = z.object({
  id: z.uuid(),
  type: z.enum(TASK_TYPES),
  title: z.string(),
  dueAt: z.iso.datetime().nullable(),
  /** Appointment start; the block runs from startAt to dueAt. */
  startAt: z.iso.datetime().nullable(),
  location: z.string().nullable(),
  requirements: z.string().nullable(),
  /** The goal this task belongs to, if any. */
  goalId: z.uuid().nullable(),
  /** Display label of the goal plan item's repeat rule, e.g. "每天". */
  repeat: z.string().nullable(),
  /** When to notify, minutes before the start or deadline (ADR 0035 round 2); null = off. */
  alertMinutes: z.number().int().nullable(),
  /** A second alert (N17); null = none. */
  alertMinutes2: z.number().int().nullable(),
  /** Event: all day. Task: date only, due 23:59. */
  allDay: z.boolean(),
  /** The repeat rule this item was made from (N17); each occurrence is its own item. */
  repeatRule: repeatRuleSchema.nullable(),
  /** The chat message that added it; null = added by hand or from a goal. */
  sourceMessageId: z.uuid().nullable(),
  state: z.enum(TASK_STATES),
  evidenceLevel: z.enum(EVIDENCE_LEVELS).nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type TaskView = z.infer<typeof taskViewSchema>;

export const taskListResponseSchema = z.object({ tasks: z.array(taskViewSchema) });
export type TaskListResponse = z.infer<typeof taskListResponseSchema>;

/** The form (N17): the same fields as the chat tool; a repeat makes one item per occurrence. */
export const createTaskRequestSchema = z.object({
  fields: taskFieldsSchema,
  repeat: repeatRuleSchema.nullish(),
});
export const editTaskRequestSchema = z.object({ fields: taskFieldsSchema });

/** An item as it was when a reply showed it (N17): kept so a later change can be struck through. */
export const itemSnapSchema = z.object({
  title: z.string(),
  startAt: z.iso.datetime().nullable(),
  dueAt: z.iso.datetime().nullable(),
  allDay: z.boolean(),
});
export type ItemSnap = z.infer<typeof itemSnapSchema>;

/**
 * What one chat message wrote (N17), stored on the reply. The day views are drawn from the saved
 * rows; the snapshots only say where an item was when the reply was written.
 */
export const itemReportSchema = z.object({
  /** The student's message the items came from (撤销 removes what it added). */
  messageId: z.uuid(),
  added: z.array(z.object({ id: z.uuid(), snap: itemSnapSchema, overlaps: z.array(z.string()) })),
  changed: z.array(
    z.object({ id: z.uuid(), before: itemSnapSchema, after: itemSnapSchema, changes: z.array(z.string()) }),
  ),
  /** Other lines of the reply shown under the days: questions asked, notes. */
  notes: z.array(z.string()).default([]),
});
export type ItemReport = z.infer<typeof itemReportSchema>;

export const itemsReplyViewSchema = itemReportSchema.extend({
  /** Live rows: the items above and the other items on the days they touch. */
  tasks: z.array(taskViewSchema),
  /** Items of this reply changed since by a later chat message: struck through, 「已改 ↓」. */
  changedLater: z.array(z.uuid()),
  /** Added items 「撤销」 still removes: open, not edited or ticked since. */
  undoable: z.array(z.uuid()),
});
export type ItemsReplyView = z.infer<typeof itemsReplyViewSchema>;

export const undoResponseSchema = z.object({ removed: z.number().int() });
export type UndoResponse = z.infer<typeof undoResponseSchema>;

export const usageResponseSchema = z.object({
  day: z.object({ used: z.number().int(), limit: z.number().int(), resetsAt: z.iso.datetime() }),
  week: z.object({ used: z.number().int(), limit: z.number().int(), resetsAt: z.iso.datetime() }),
});
export type UsageResponse = z.infer<typeof usageResponseSchema>;

export const taskErrorCodes = [
  'invalid_request',
  'not_found',
  'invalid_transition',
  'already_decided',
  'duplicate_task',
  'not_reprocessable',
  'unauthenticated',
] as const;
export type TaskErrorCode = (typeof taskErrorCodes)[number];
