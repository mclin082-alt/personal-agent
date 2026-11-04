import {
  conversationResponseSchema,
  type MessageView,
  sendMessageResponseSchema,
  type TaskErrorCode,
  type TaskFields,
  type TaskView,
  taskListResponseSchema,
  taskViewSchema,
  type UsageResponse,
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

export const reprocessMessage = (id: string) => call('POST', `/api/messages/${id}/reprocess`);
export const confirmProposal = (id: string, fields?: TaskFields) =>
  call('POST', `/api/proposals/${id}/confirm`, fields ? { fields } : {});
export const rejectProposal = (id: string) => call('POST', `/api/proposals/${id}/reject`);

export async function fetchTasks(): Promise<TaskView[]> {
  return taskListResponseSchema.parse(await call('GET', '/api/tasks')).tasks;
}
export async function createTask(fields: TaskFields): Promise<TaskView> {
  return taskViewSchema.parse(await call('POST', '/api/tasks', { fields }));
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
  duplicate_task: '已经有一个相同的任务了。',
  not_reprocessable: '这条消息现在不能重新识别。',
  unauthenticated: '登录已过期，请重新登录。',
  network: '无法连接服务器，请稍后再试。',
};

export function taskErrorText(err: unknown): string {
  return err instanceof TaskApiError ? TASK_ERROR_TEXT[err.code] : TASK_ERROR_TEXT.network;
}
