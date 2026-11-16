import { shanghaiWindows } from '@pa/domain';
import { sql } from 'drizzle-orm';
import type { SystemDb } from './db-system.ts';

/**
 * Owner stats for `pnpm admin stats` (backlog B14, ADR 0033). Counts across students, so it uses
 * pa_system; the grants in migration 0013 cover ids, status and time columns only, never text.
 * Windows are Asia/Shanghai calendar days: "today" and "7 days" (today and the 6 days before).
 */
export interface OwnerStats {
  readonly workerLastBeatAt: Date | null;
  readonly accounts: {
    readonly total: number;
    readonly newToday: number;
    readonly new7d: number;
    /** Sign-ups per day for the last 7 days, oldest first, days with none included. */
    readonly byDay: readonly { readonly date: string; readonly n: number }[];
  };
  /**
   * Guest trial (ADR 0038), last 7 days: guests started, guests who used every trial message,
   * and guests who then signed up.
   */
  readonly guests7d: { readonly started: number; readonly usedAll: number; readonly signedUp: number };
  /** Accounts that sent at least one message. */
  readonly active: { readonly today: number; readonly d7: number };
  /** The path from a message to a finished task, last 7 days. */
  readonly funnel7d: {
    readonly messagesIn: number;
    readonly proposals: number;
    readonly confirmed: number;
    readonly rejected: number;
    readonly pending: number;
    readonly tasksCreated: number;
    readonly tasksCompleted: number;
  };
  readonly failures7d: {
    readonly messagesFailed: number;
    readonly messagesLimited: number;
    readonly modelErrors: number;
    readonly agentRunsFailed: number;
  };
  /** Reminders (ADR 0035): devices now, and the last 7 days. */
  readonly reminders: {
    readonly studentsWithDevice: number;
    readonly devices: number;
    readonly sent7d: number;
    readonly failed7d: number;
    readonly noDevice7d: number;
    readonly opened7d: number;
    /** Tasks completed whose reminder was sent in the last 7 days. */
    readonly completedAfter7d: number;
  };
  readonly cost: {
    readonly todayFen: number;
    readonly monthFen: number;
    readonly todayInputTokens: number;
    readonly todayOutputTokens: number;
  };
  /** One row per account, most recently active first (at most `accountLimit`). */
  readonly perAccount: readonly AccountActivity[];
}

export interface AccountActivity {
  readonly loginIdentifier: string;
  readonly joinedAt: Date;
  readonly lastMessageAt: Date | null;
  readonly messages7d: number;
  readonly openTasks: number;
  readonly completedTasks: number;
}

const DAY_MS = 86_400_000;

/** YYYY-MM-DD in Asia/Shanghai. */
function shanghaiDay(at: Date): string {
  return new Date(at.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
}

const int = (v: unknown): number => Number(v ?? 0);

export async function ownerStats(
  db: SystemDb,
  now: Date,
  accountLimit = 50,
  guestMessageLimit = 3,
): Promise<OwnerStats> {
  const { dayStart, monthStart } = shanghaiWindows(now);
  const d7Start = new Date(dayStart.getTime() - 6 * DAY_MS);

  const beat = await db.execute<{ beat_at: Date | string }>(
    sql`select beat_at from system_heartbeats where name = 'worker'`,
  );

  // Accounts only: a guest (no login name, ADR 0038) is counted under guests7d.
  const acc = await db.execute<{ total: number; today: number; d7: number }>(sql`
    select count(*)::int as total,
      count(*) filter (where created_at >= ${dayStart})::int as today,
      count(*) filter (where created_at >= ${d7Start})::int as d7
    from users where deleted_at is null and login_identifier is not null`);
  const days = await db.execute<{ day: string; n: number }>(sql`
    select to_char(created_at at time zone 'Asia/Shanghai', 'YYYY-MM-DD') as day, count(*)::int as n
    from users where deleted_at is null and login_identifier is not null and created_at >= ${d7Start}
    group by 1`);
  const guests = await db.execute<{ started: number; used_all: number; signed_up: number }>(sql`
    select count(*)::int as started,
      count(*) filter (where (select count(*) from messages m
        where m.user_id = u.id and m.direction = 'in') >= ${guestMessageLimit})::int as used_all,
      count(*) filter (where u.login_identifier is not null)::int as signed_up
    from users u where u.deleted_at is null and u.guest_since >= ${d7Start}`);
  const perDay = new Map(days.rows.map((r) => [r.day, r.n]));
  const byDay = Array.from({ length: 7 }, (_, i) => {
    const date = shanghaiDay(new Date(d7Start.getTime() + i * DAY_MS));
    return { date, n: perDay.get(date) ?? 0 };
  });

  const msg = await db.execute<{
    active_today: number;
    active_7d: number;
    in_7d: number;
    failed_7d: number;
    limited_7d: number;
  }>(sql`
    select count(distinct user_id) filter (where created_at >= ${dayStart})::int as active_today,
      count(distinct user_id)::int as active_7d,
      count(*)::int as in_7d,
      count(*) filter (where status = 'failed')::int as failed_7d,
      count(*) filter (where status = 'limited')::int as limited_7d
    from messages where direction = 'in' and created_at >= ${d7Start}`);

  const prop = await db.execute<{ total: number; confirmed: number; rejected: number; pending: number }>(sql`
    select count(*)::int as total,
      count(*) filter (where status in ('accepted', 'edited'))::int as confirmed,
      count(*) filter (where status = 'rejected')::int as rejected,
      count(*) filter (where status = 'pending')::int as pending
    from task_proposals where created_at >= ${d7Start}`);

  const task = await db.execute<{ created: number; completed: number }>(sql`
    select count(*) filter (where created_at >= ${d7Start})::int as created,
      count(*) filter (where state = 'completed' and updated_at >= ${d7Start})::int as completed
    from tasks`);

  const runs = await db.execute<{ failed: number }>(sql`
    select count(*)::int as failed from agent_runs where status = 'failed' and created_at >= ${d7Start}`);

  const usage = await db.execute<{
    errors_7d: number;
    today_fen: string;
    month_fen: string;
    today_in: number;
    today_out: number;
  }>(sql`
    select count(*) filter (where status = 'error' and at >= ${d7Start})::int as errors_7d,
      coalesce(sum(estimated_cost_fen) filter (where at >= ${dayStart}), 0)::text as today_fen,
      coalesce(sum(estimated_cost_fen) filter (where at >= ${monthStart}), 0)::text as month_fen,
      coalesce(sum(input_tokens) filter (where at >= ${dayStart}), 0)::int as today_in,
      coalesce(sum(output_tokens) filter (where at >= ${dayStart}), 0)::int as today_out
    from llm_usage where at >= least(${d7Start}::timestamptz, ${monthStart}::timestamptz)`);

  const dev = await db.execute<{ students: number; devices: number }>(sql`
    select count(distinct user_id)::int as students, count(*)::int as devices
    from push_subscriptions where disabled_at is null`);
  const rem = await db.execute<{
    sent: number;
    failed: number;
    no_device: number;
    opened: number;
    completed_after: number;
  }>(sql`
    select count(*) filter (where r.state = 'sent')::int as sent,
      count(*) filter (where r.state = 'failed')::int as failed,
      count(*) filter (where r.state = 'no_device')::int as no_device,
      count(*) filter (where r.opened_at is not null)::int as opened,
      count(distinct r.task_id) filter (
        where r.state = 'sent' and exists (select 1 from tasks t where t.id = r.task_id and t.state = 'completed')
      )::int as completed_after
    from reminders r where r.created_at >= ${d7Start}`);

  const people = await db.execute<{
    login_identifier: string;
    created_at: Date | string;
    last_message_at: Date | string | null;
    messages_7d: number;
    open_tasks: number;
    completed_tasks: number;
  }>(sql`
    select u.login_identifier, u.created_at,
      (select max(m.created_at) from messages m where m.user_id = u.id and m.direction = 'in') as last_message_at,
      (select count(*) from messages m
        where m.user_id = u.id and m.direction = 'in' and m.created_at >= ${d7Start})::int as messages_7d,
      (select count(*) from tasks t
        where t.user_id = u.id and t.state in ('planned', 'in_progress', 'follow_up'))::int as open_tasks,
      (select count(*) from tasks t where t.user_id = u.id and t.state = 'completed')::int as completed_tasks
    from users u where u.deleted_at is null and u.login_identifier is not null
    order by last_message_at desc nulls last, u.created_at desc
    limit ${accountLimit}`);

  const a = acc.rows[0];
  const m = msg.rows[0];
  const p = prop.rows[0];
  const t = task.rows[0];
  const u = usage.rows[0];
  const beatAt = beat.rows[0]?.beat_at;
  return {
    workerLastBeatAt: beatAt ? new Date(beatAt) : null,
    accounts: { total: int(a?.total), newToday: int(a?.today), new7d: int(a?.d7), byDay },
    guests7d: {
      started: int(guests.rows[0]?.started),
      usedAll: int(guests.rows[0]?.used_all),
      signedUp: int(guests.rows[0]?.signed_up),
    },
    active: { today: int(m?.active_today), d7: int(m?.active_7d) },
    funnel7d: {
      messagesIn: int(m?.in_7d),
      proposals: int(p?.total),
      confirmed: int(p?.confirmed),
      rejected: int(p?.rejected),
      pending: int(p?.pending),
      tasksCreated: int(t?.created),
      tasksCompleted: int(t?.completed),
    },
    failures7d: {
      messagesFailed: int(m?.failed_7d),
      messagesLimited: int(m?.limited_7d),
      modelErrors: int(u?.errors_7d),
      agentRunsFailed: int(runs.rows[0]?.failed),
    },
    reminders: {
      studentsWithDevice: int(dev.rows[0]?.students),
      devices: int(dev.rows[0]?.devices),
      sent7d: int(rem.rows[0]?.sent),
      failed7d: int(rem.rows[0]?.failed),
      noDevice7d: int(rem.rows[0]?.no_device),
      opened7d: int(rem.rows[0]?.opened),
      completedAfter7d: int(rem.rows[0]?.completed_after),
    },
    cost: {
      todayFen: Number(u?.today_fen ?? 0),
      monthFen: Number(u?.month_fen ?? 0),
      todayInputTokens: int(u?.today_in),
      todayOutputTokens: int(u?.today_out),
    },
    perAccount: people.rows.map((r) => ({
      loginIdentifier: r.login_identifier,
      joinedAt: new Date(r.created_at),
      lastMessageAt: r.last_message_at ? new Date(r.last_message_at) : null,
      messages7d: r.messages_7d,
      openTasks: r.open_tasks,
      completedTasks: r.completed_tasks,
    })),
  };
}

/** Plain-text report for the terminal. Chinese labels: the owner reads it on the phone over SSH. */
export function formatOwnerStats(
  s: OwnerStats,
  opts: { now: Date; budgetFen: number; staleAfterSeconds: number },
): string {
  const yuan = (fen: number) => `¥${(fen / 100).toFixed(2)}`;
  const when = (d: Date | null) =>
    d ? new Date(d.getTime() + 8 * 3_600_000).toISOString().slice(5, 16).replace('T', ' ') : '-';
  const beatAge = s.workerLastBeatAt ? (opts.now.getTime() - s.workerLastBeatAt.getTime()) / 1000 : null;
  const worker =
    beatAge === null
      ? '!! 后台 worker 从未报到'
      : beatAge > opts.staleAfterSeconds
        ? `!! 后台 worker ${Math.round(beatAge / 60)} 分钟没报到（消息不会被处理）`
        : 'OK 后台 worker 正常';
  const f = s.funnel7d;
  const x = s.failures7d;
  const share = Math.round((s.cost.monthFen / Math.max(opts.budgetFen, 1)) * 100);
  const lines = [
    `== 系统 ==`,
    worker,
    share >= 80
      ? `!! 本月模型花费 ${yuan(s.cost.monthFen)}，已到预算 ${yuan(opts.budgetFen)} 的 ${share}%`
      : `OK 本月模型花费 ${yuan(s.cost.monthFen)} / 预算 ${yuan(opts.budgetFen)}（${share}%）`,
    `   今天 ${yuan(s.cost.todayFen)}，tokens 输入 ${s.cost.todayInputTokens} / 输出 ${s.cost.todayOutputTokens}`,
    x.messagesFailed + x.modelErrors + x.agentRunsFailed > 0
      ? `!! 近 7 天失败：消息 ${x.messagesFailed}，模型调用 ${x.modelErrors}，agent run ${x.agentRunsFailed}（看 worker 日志）`
      : 'OK 近 7 天没有失败',
    `   近 7 天被额度挡住的消息：${x.messagesLimited}`,
    ``,
    `== 注册 ==`,
    `总账号 ${s.accounts.total}，今天新增 ${s.accounts.newToday}，近 7 天新增 ${s.accounts.new7d}`,
    `   每天：${s.accounts.byDay.map((d) => `${d.date.slice(5)} ${d.n}`).join(' | ')}`,
    `试用（不注册先试，近 7 天）：开始 ${s.guests7d.started} → 用完试用 ${s.guests7d.usedAll} → 注册 ${s.guests7d.signedUp}`,
    ``,
    `== 使用（发过消息的账号）==`,
    `今天 ${s.active.today} 人，近 7 天 ${s.active.d7} 人`,
    // N17 (ADR 0039): items are written at once; cards remain only from before.
    `近 7 天：消息 ${f.messagesIn} → 新事项 ${f.tasksCreated}，标记完成 ${f.tasksCompleted}`,
    ...(f.proposals > 0
      ? [`   旧任务卡 ${f.proposals} → 确认 ${f.confirmed}（拒绝 ${f.rejected}，未处理 ${f.pending}）`]
      : []),
    ``,
    `== 提醒 ==`,
    `开了提醒的账号 ${s.reminders.studentsWithDevice}（设备 ${s.reminders.devices}）`,
    `近 7 天：发出 ${s.reminders.sent7d}，被点开 ${s.reminders.opened7d}，提醒后完成的任务 ${s.reminders.completedAfter7d}`,
    s.reminders.failed7d > 0
      ? `!! 近 7 天发送失败 ${s.reminders.failed7d}（看 worker 日志）`
      : 'OK 近 7 天没有发送失败',
    ``,
    `== 每个账号（最近活跃在前；只有数字，没有内容）==`,
    ['账号', '注册', '最后发消息', '7天消息', '进行中任务', '已完成'].join('\t'),
    ...s.perAccount.map((r) =>
      [
        r.loginIdentifier,
        when(r.joinedAt),
        when(r.lastMessageAt),
        r.messages7d,
        r.openTasks,
        r.completedTasks,
      ].join('\t'),
    ),
  ];
  return lines.join('\n');
}
