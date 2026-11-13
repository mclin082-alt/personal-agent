import {
  dueReminder,
  MAX_ALERT_MINUTES,
  type PlannedReminder,
  type PushSubscriptionInput,
  planSetReminder,
  type ReminderSettings,
  type RemindersState,
  reminderRuleText,
  reminderText,
  type SetReminderArgs,
} from '@pa/domain';
import type { Logger } from 'pino';
import { type AppDb, withUserScope } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';
import { scopeForTrustedJob } from '../identity/index.ts';
import { isGoneStatus, isPushEndpoint, type Push, type PushPayload } from '../push/index.ts';
import type { Tasks } from '../tasks/index.ts';
import * as repo from './repo.ts';
import type { RemindersSystemRepo } from './system-repo.ts';

/**
 * Reminders (ADR 0035, docs/design/notifications.md). The worker calls `tick` once a minute: it finds
 * open tasks whose start or deadline is near, asks the domain rules which reminder is due, claims
 * it (one row per task, slot and time, so never twice) and sends it by Web Push to the student's
 * devices. No model is called anywhere here (RR-12).
 */
export interface Reminders {
  readonly publicKey: string | null;
  state(scope: UserScope): Promise<RemindersState>;
  subscribe(
    scope: UserScope,
    sub: PushSubscriptionInput,
    label: string,
  ): Promise<'ok' | 'off' | 'bad_endpoint'>;
  /** This device stops receiving reminders (the switch, or logout: RR-16). */
  unsubscribe(scope: UserScope, endpoint: string): Promise<void>;
  removeDevice(scope: UserScope, id: string): Promise<boolean>;
  setSettings(scope: UserScope, s: ReminderSettings): Promise<RemindersState>;
  /** One test notification now, to every device of the student. */
  test(scope: UserScope): Promise<'off' | 'no_device' | { sent: number; failed: number }>;
  opened(scope: UserScope, reminderId: string): Promise<void>;
  tick(): Promise<{ sent: number; failed: number; noDevice: number }>;
  /**
   * The student asked in chat to change when they are reminded (tool `set_reminder`). Changes
   * only reminder timing, never a task's state; returns the reply (product text).
   */
  applyChatRequest(scope: UserScope, args: SetReminderArgs): Promise<string>;
}

export const NO_DEVICE_NOTE = '\n这台设备还没开启提醒：在 设置 → 提醒 里打开。';
export const UNDO_NOTE = '\n想改回来，说一声或在 设置 → 提醒 里改。';

export const TEST_NOTIFICATION = {
  title: '提醒测试',
  body: '看到这条，说明这台设备能收到任务提醒。',
  url: '/?open=reminders',
};

export function createReminders(o: {
  readonly appDb: AppDb;
  readonly systemRepo: RemindersSystemRepo;
  readonly push: Push;
  readonly tasks: Pick<Tasks, 'list' | 'setAlert'>;
  readonly log: Pick<Logger, 'info' | 'warn'>;
  readonly now?: () => Date;
}): Reminders {
  const db = o.appDb;
  const now = o.now ?? (() => new Date());

  async function stateOf(scope: UserScope): Promise<RemindersState> {
    return withUserScope(db, scope, async (tx) => {
      const settings = await repo.getSettings(scope, tx);
      const devices = await repo.activeSubscriptions(scope, tx);
      return {
        publicKey: o.push.publicKey,
        settings,
        rule: reminderRuleText(settings),
        devices: devices.map((d) => ({
          id: d.id,
          label: d.label,
          createdAt: d.createdAt.toISOString(),
          lastSentAt: d.lastSentAt ? d.lastSentAt.toISOString() : null,
        })),
      };
    });
  }

  /** Sends one payload to the given devices; disables the ones that are gone. */
  async function deliver(
    scope: UserScope,
    devices: readonly repo.SubscriptionRow[],
    payload: PushPayload,
    ttlSeconds: number,
  ): Promise<{ ok: number; failed: number; best: number | null }> {
    const send = o.push.send;
    let ok = 0;
    let failed = 0;
    let best: number | null = null;
    for (const d of devices) {
      let status: number | null = null;
      try {
        status = send
          ? (
              await send(
                { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
                JSON.stringify(payload),
                {
                  ttlSeconds,
                },
              )
            ).statusCode
          : null;
      } catch (e) {
        status = (e as { statusCode?: number }).statusCode ?? null;
      }
      const accepted = status !== null && status >= 200 && status < 300;
      if (accepted) ok++;
      else failed++;
      if (best === null || (accepted && !(best >= 200 && best < 300))) best = status;
      await withUserScope(db, scope, (tx) =>
        repo.markSubscription(
          scope,
          tx,
          d.id,
          accepted ? { lastSentAt: now() } : isGoneStatus(status) ? { disabledAt: now() } : {},
        ),
      );
      if (!accepted) {
        const host = new URL(d.endpoint).hostname;
        o.log.warn({ userId: scope.userId, service: host, status }, 'reminder push refused');
      }
    }
    return { ok, failed, best };
  }

  /** One student's due reminders: claimed in one transaction, sent after it commits. */
  async function tickFor(userId: string, taskIds: readonly string[], at: Date) {
    const scope = scopeForTrustedJob(userId);
    const claimed = await withUserScope(db, scope, async (tx) => {
      const settings = await repo.getSettings(scope, tx);
      const rows = await repo.tasksByIds(scope, tx, taskIds);
      const sent = await repo.sentKeys(scope, tx, taskIds);
      const out: { task: repo.ReminderTaskRow; plan: PlannedReminder; row: repo.ReminderRow }[] = [];
      for (const t of rows) {
        if (t.state !== 'planned' && t.state !== 'in_progress') continue;
        const plan = dueReminder(t, settings, at, sent.get(t.id) ?? new Set());
        if (!plan) continue;
        const row = await repo.claimReminder(scope, tx, {
          taskId: t.id,
          slot: plan.slot,
          anchorAt: plan.anchor,
          sendAt: plan.at,
          at,
        });
        if (row) out.push({ task: t, plan, row });
      }
      return { out, devices: out.length ? await repo.activeSubscriptions(scope, tx) : [] };
    });
    const counts = { sent: 0, failed: 0, noDevice: 0 };
    for (const c of claimed.out) {
      if (claimed.devices.length === 0) {
        counts.noDevice++;
        await withUserScope(db, scope, (tx) =>
          repo.finishReminder(scope, tx, c.row.id, { state: 'no_device', sentAt: null, pushStatus: null }),
        );
        continue;
      }
      const text = reminderText(c.task, c.plan, now());
      const r = await deliver(
        scope,
        claimed.devices,
        { ...text, url: `/?task=${c.task.id}&r=${c.row.id}`, tag: `task-${c.task.id}` },
        (c.plan.anchor.getTime() - now().getTime()) / 1000,
      );
      if (r.ok > 0) counts.sent++;
      else counts.failed++;
      await withUserScope(db, scope, (tx) =>
        repo.finishReminder(scope, tx, c.row.id, {
          state: r.ok > 0 ? 'sent' : 'failed',
          sentAt: now(),
          pushStatus: r.best,
        }),
      );
    }
    return counts;
  }

  return {
    publicKey: o.push.publicKey,
    state: stateOf,

    async subscribe(scope, sub, label) {
      if (!o.push.publicKey) return 'off';
      if (!isPushEndpoint(sub.endpoint)) return 'bad_endpoint';
      await withUserScope(db, scope, (tx) =>
        repo.upsertSubscription(scope, tx, {
          endpoint: sub.endpoint,
          p256dh: sub.keys.p256dh,
          auth: sub.keys.auth,
          label: label.trim().slice(0, 60) || '这台设备',
          at: now(),
        }),
      );
      return 'ok';
    },

    async unsubscribe(scope, endpoint) {
      await withUserScope(db, scope, (tx) => repo.deleteSubscription(scope, tx, { endpoint }));
    },

    async removeDevice(scope, id) {
      return (await withUserScope(db, scope, (tx) => repo.deleteSubscription(scope, tx, { id }))) > 0;
    },

    async setSettings(scope, s) {
      await withUserScope(db, scope, (tx) => repo.putSettings(scope, tx, s, now()));
      return stateOf(scope);
    },

    async test(scope) {
      if (!o.push.send) return 'off';
      const devices = await withUserScope(db, scope, (tx) => repo.activeSubscriptions(scope, tx));
      if (devices.length === 0) return 'no_device';
      const r = await deliver(scope, devices, { ...TEST_NOTIFICATION, tag: 'test' }, 600);
      return { sent: r.ok, failed: r.failed };
    },

    async opened(scope, reminderId) {
      await withUserScope(db, scope, (tx) => repo.markOpened(scope, tx, reminderId, now()));
    },

    async applyChatRequest(scope, args) {
      const { settings, devices } = await withUserScope(db, scope, async (tx) => ({
        settings: await repo.getSettings(scope, tx),
        devices: await repo.activeSubscriptions(scope, tx),
      }));
      // Only tasks still ahead can be reminded; follow-ups are past their time.
      const tasks = (await o.tasks.list(scope, true)).filter((t) => t.state !== 'follow_up');
      const plan = planSetReminder(
        args,
        settings,
        tasks.map((t) => ({ id: t.id, title: t.title, startAt: t.startAt })),
      );
      if (plan.kind === 'ask') return plan.reply;
      if (plan.kind === 'settings') {
        await withUserScope(db, scope, (tx) => repo.putSettings(scope, tx, plan.settings, now()));
      } else {
        const r = await o.tasks.setAlert(scope, plan.taskId, plan.alert);
        if (!r.ok) return '没能改这一项的提醒，请在任务里手动改。';
      }
      const note = devices.length === 0 && o.push.publicKey ? NO_DEVICE_NOTE : '';
      return plan.reply + UNDO_NOTE + note;
    },

    async tick() {
      const total = { sent: 0, failed: 0, noDevice: 0 };
      if (!o.push.send) return total;
      const at = now();
      // A reminder is at most MAX_ALERT_MINUTES ahead of its anchor; one more day covers the
      // evening-before slot.
      const until = new Date(at.getTime() + (MAX_ALERT_MINUTES + 24 * 60) * 60_000);
      const byUser = new Map<string, string[]>();
      for (const c of await o.systemRepo.candidates(at, until)) {
        byUser.set(c.userId, [...(byUser.get(c.userId) ?? []), c.taskId]);
      }
      for (const [userId, ids] of byUser) {
        try {
          const c = await tickFor(userId, ids, at);
          total.sent += c.sent;
          total.failed += c.failed;
          total.noDevice += c.noDevice;
        } catch (err) {
          // One student's failure must not stop the others' reminders.
          o.log.warn(
            { userId, err: { message: (err as Error).message } },
            'reminder tick failed for a student',
          );
        }
      }
      if (total.sent + total.failed + total.noDevice > 0) o.log.info(total, 'reminders sent');
      return total;
    },
  };
}
