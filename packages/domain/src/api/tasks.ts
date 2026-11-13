import { z } from 'zod';
import { artifactSummarySchema } from '../artifacts.ts';
import { attachmentViewSchema } from '../attachments.ts';
import { EVIDENCE_LEVELS, TASK_STATES } from '../task-state.ts';
import { TASK_TYPES, taskFieldsSchema } from '../understanding.ts';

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
  /** Own reminder in minutes before (ADR 0035); null = the student's defaults. */
  alertMinutes: z.number().int().nullable(),
  /** No reminders for this item. */
  alertOff: z.boolean(),
  state: z.enum(TASK_STATES),
  evidenceLevel: z.enum(EVIDENCE_LEVELS).nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type TaskView = z.infer<typeof taskViewSchema>;

export const taskListResponseSchema = z.object({ tasks: z.array(taskViewSchema) });
export type TaskListResponse = z.infer<typeof taskListResponseSchema>;

export const createTaskRequestSchema = z.object({ fields: taskFieldsSchema });
export const editTaskRequestSchema = z.object({ fields: taskFieldsSchema });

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
