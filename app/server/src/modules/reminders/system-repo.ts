import { and, gt, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { pushSubscriptions, tasks } from '../../db/schema.ts';
import type { SystemDb } from '../../platform/db-system.ts';

/**
 * The one cross-user read of this module (ADR 0015 allowlist): which open tasks of which students
 * may need a reminder soon. Ids, state and times only, never the title (migration 0014 grants
 * only those columns). Everything else is read and sent under the owner's own scope.
 */
export interface ReminderCandidate {
  readonly taskId: string;
  readonly userId: string;
}

export interface RemindersSystemRepo {
  /** Open tasks with an alert whose start or deadline lies in (now, until], of students with a device. */
  candidates(now: Date, until: Date): Promise<ReminderCandidate[]>;
}

export function createRemindersSystemRepo(db: SystemDb): RemindersSystemRepo {
  return {
    async candidates(now, until) {
      const anchor = sql`coalesce(${tasks.startAt}, ${tasks.dueAt})`;
      const withDevice = db
        .selectDistinct({ userId: pushSubscriptions.userId })
        .from(pushSubscriptions)
        .where(isNull(pushSubscriptions.disabledAt));
      return db
        .select({ taskId: tasks.id, userId: tasks.userId })
        .from(tasks)
        .where(
          and(
            inArray(tasks.state, ['planned', 'in_progress']),
            isNotNull(tasks.alertMinutes),
            or(gt(tasks.startAt, now), and(isNull(tasks.startAt), gt(tasks.dueAt, now))),
            sql`${anchor} < ${until.toISOString()}`,
            inArray(tasks.userId, withDevice),
          ),
        )
        .limit(2000);
    },
  };
}
