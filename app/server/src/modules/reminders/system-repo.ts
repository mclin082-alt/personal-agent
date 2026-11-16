import { ON_TIME_GRACE_MS } from '@pa/domain';
import { and, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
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
  /** Open tasks with an alert whose anchor (start, deadline, or 09:00 of an all-day day) lies in (now, until), of students with a device. */
  candidates(now: Date, until: Date): Promise<ReminderCandidate[]>;
}

export function createRemindersSystemRepo(db: SystemDb): RemindersSystemRepo {
  return {
    async candidates(now, until) {
      // An all-day event's alerts count back from 09:00 of its day (N17, domain reminderAnchor).
      const anchor = sql`case when ${tasks.allDay} and ${tasks.startAt} is not null then ${tasks.startAt} + interval '9 hours' else coalesce(${tasks.startAt}, ${tasks.dueAt}) end`;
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
            or(isNotNull(tasks.alertMinutes), isNotNull(tasks.alertMinutes2)),
            // A 「准点」 alert may still be due a little after its anchor (domain ON_TIME_GRACE_MS).
            sql`${anchor} > ${new Date(now.getTime() - ON_TIME_GRACE_MS).toISOString()}`,
            sql`${anchor} < ${until.toISOString()}`,
            inArray(tasks.userId, withDevice),
          ),
        )
        .limit(2000);
    },
  };
}
