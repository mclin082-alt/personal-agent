import {
  type GoalPlan,
  type GoalView,
  goalListResponseSchema,
  goalTasksResponseSchema,
  goalViewSchema,
  type TaskErrorCode,
  type TaskView,
} from '@pa/domain';
import { TaskApiError } from './tasks.ts';

/** Goals (ADR 0024). Errors use the task error codes and texts. */
async function call(method: 'GET' | 'POST', url: string, body?: object): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      ...(method === 'POST'
        ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }
        : {}),
    });
  } catch {
    throw new TaskApiError('network');
  }
  if (res.status === 204) return null;
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new TaskApiError((json as { error?: TaskErrorCode } | null)?.error ?? 'network');
  return json;
}

export async function fetchGoals(): Promise<GoalView[]> {
  return goalListResponseSchema.parse(await call('GET', '/api/goals')).goals;
}
export async function fetchGoalTasks(id: string): Promise<TaskView[]> {
  return goalTasksResponseSchema.parse(await call('GET', `/api/goals/${id}/tasks`)).tasks;
}
export async function confirmGoal(id: string, plan?: GoalPlan): Promise<GoalView> {
  return goalViewSchema.parse(await call('POST', `/api/goals/${id}/confirm`, plan ? { plan } : {}));
}
export const rejectGoal = (id: string) => call('POST', `/api/goals/${id}/reject`);
export const finishGoal = (id: string) => call('POST', `/api/goals/${id}/done`);
export const dropGoal = (id: string) => call('POST', `/api/goals/${id}/drop`);
