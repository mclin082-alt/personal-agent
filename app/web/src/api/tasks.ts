import {
  type CalendarResponse,
  calendarResponseSchema,
  conversationResponseSchema,
  type DashboardResponse,
  dashboardResponseSchema,
  type MessageView,
  type RepeatRule,
  sendMessageResponseSchema,
  type TaskErrorCode,
  type TaskFields,
  type TaskView,
  taskListResponseSchema,
  taskViewSchema,
  UPLOAD_ERROR_TEXT,
  type UploadErrorCode,
  type UsageResponse,
  undoResponseSchema,
  usageResponseSchema,
} from '@pa/domain';

export class TaskApiError extends Error {
  constructor(readonly code: TaskErrorCode | 'network') {
    super(code);
  }
}

async function call(method: string, url: string, body?: object): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new TaskApiError('network');
  }
  if (res.status === 204) return null;
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new TaskApiError((json as { error?: TaskErrorCode } | null)?.error ?? 'network');
  return json;
}

export async function fetchConversation(): Promise<MessageView[]> {
  return conversationResponseSchema.parse(await call('GET', '/api/conversation')).messages;
}

export async function sendMessage(text: string) {
  return sendMessageResponseSchema.parse(await call('POST', '/api/messages', { text }));
}

/** Text and/or files (ADR 0017). Upload errors come back with their own codes. */
export async function uploadMessage(text: string, files: readonly File[]) {
  const form = new FormData();
  if (text) form.append('text', text);
  for (const f of files) form.append('files', f, f.name);
  let res: Response;
  try {
    res = await fetch('/api/messages/upload', { method: 'POST', body: form, credentials: 'same-origin' });
  } catch {
    throw new TaskApiError('network');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const code = (json as { error?: string } | null)?.error;
    if (code && code in UPLOAD_ERROR_TEXT) throw new UploadError(code as UploadErrorCode);
    throw new TaskApiError((code as TaskErrorCode | undefined) ?? 'network');
  }
  return sendMessageResponseSchema.parse(json);
}

export class UploadError extends Error {
  constructor(readonly code: UploadErrorCode) {
    super(code);
  }
}

export const reprocessMessage = (id: string) => call('POST', `/api/messages/${id}/reprocess`);
export const confirmProposal = (id: string, fields?: TaskFields) =>
  call('POST', `/api/proposals/${id}/confirm`, fields ? { fields } : {});
export const rejectProposal = (id: string) => call('POST', `/api/proposals/${id}/reject`);

export async function fetchTasks(): Promise<TaskView[]> {
  return taskListResponseSchema.parse(await call('GET', '/api/tasks')).tasks;
}
/** The form (N17): the same door as the chat tool; a repeat makes one item per occurrence. */
export async function createTask(fields: TaskFields, repeat?: RepeatRule | null): Promise<TaskView> {
  return taskViewSchema.parse(await call('POST', '/api/tasks', { fields, ...(repeat ? { repeat } : {}) }));
}
/** 「撤销」 under a reply: removes what the student's message added (N17). */
export async function undoMessage(messageId: string): Promise<number> {
  return undoResponseSchema.parse(await call('POST', `/api/messages/${messageId}/undo`)).removed;
}
export async function editTask(id: string, fields: TaskFields): Promise<TaskView> {
  return taskViewSchema.parse(await call('PATCH', `/api/tasks/${id}`, { fields }));
}
export const cancelTask = (id: string) => call('POST', `/api/tasks/${id}/cancel`);
export const completeTask = (id: string) => call('POST', `/api/tasks/${id}/done`);

export async function fetchUsage(): Promise<UsageResponse> {
  return usageResponseSchema.parse(await call('GET', '/api/usage'));
}

/** UI strings (product text, Chinese). */
export const TASK_ERROR_TEXT: Record<TaskErrorCode | 'network', string> = {
  invalid_request: '请检查填写内容。',
  not_found: '找不到这一项，可能已被删除。',
  invalid_transition: '这个任务当前状态下不能这样操作。',
  already_decided: '这条已经处理过了。',
  duplicate_task: '同一天已经有一个同名的事项了。',
  not_reprocessable: '这条消息现在不能重新识别。',
  unauthenticated: '登录已过期，请重新登录。',
  network: '无法连接服务器，请稍后再试。',
};

export function taskErrorText(err: unknown): string {
  if (err instanceof UploadError) return UPLOAD_ERROR_TEXT[err.code];
  return err instanceof TaskApiError ? TASK_ERROR_TEXT[err.code] : TASK_ERROR_TEXT.network;
}

export async function fetchDashboard(): Promise<DashboardResponse> {
  return dashboardResponseSchema.parse(await call('GET', '/api/dashboard'));
}

export async function fetchCalendar(month: string): Promise<CalendarResponse> {
  return calendarResponseSchema.parse(await call('GET', `/api/calendar?month=${month}`));
}
