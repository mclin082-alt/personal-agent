import {
  type CalendarResponse,
  type DashboardResponse,
  groupTasks,
  monthRange,
  type TaskFields,
  tasksByDate,
} from '@pa/domain';
import { type AppDb, withUserScope } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';
import * as repo from './repo.ts';
import { taskView } from './service.ts';

/**
 * Read views for the dashboard and calendar (F14, ADR 0016). No new table: a read over tasks
 * and proposals in one scoped transaction, so the view is consistent and reflects every
 * confirmed change at once.
 */
export async function dashboard(scope: UserScope, db: AppDb, now: Date): Promise<DashboardResponse> {
  return withUserScope(db, scope, async (tx) => {
    const open = (await repo.listTasks(scope, tx, true)).map(taskView);
    const pending = await repo.pendingProposals(scope, tx);
    const done = await repo.completedSince(scope, tx, new Date(now.getTime() - 7 * 86_400_000));
    return {
      now: now.toISOString(),
      ...groupTasks(open, now),
      pending: pending.map((p) => {
        const f = p.extracted as TaskFields;
        return {
          messageId: p.messageId,
          proposalId: p.id,
          title: f.title,
          dueAt: f.dueAt,
          needsInfo: p.needsInfo === 'yes',
          question: p.question,
        };
      }),
      recentlyDone: done.map(taskView),
    };
  });
}

export async function calendarMonth(scope: UserScope, db: AppDb, month: string): Promise<CalendarResponse> {
  const { start, end } = monthRange(month);
  const rows = await withUserScope(db, scope, (tx) => repo.dueBetween(scope, tx, start, end));
  return { month, days: tasksByDate(rows.map(taskView)) };
}
