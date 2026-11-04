import { shanghaiWindows } from '@pa/domain';
import { gte, sql, sum } from 'drizzle-orm';
import type { Logger } from 'pino';
import { llmUsage } from '../db/schema.ts';
import type { SystemDb } from './db-system.ts';

/**
 * Global monthly budget breaker (ADR 0014 §3). Sums estimated cost across all students,
 * so it uses pa_system (allowlisted). At the budget every new model call stops; the owner
 * is alerted through an error-level log line once per month.
 */
export interface BudgetGuard {
  isExhausted(now: Date): Promise<boolean>;
}

export async function monthlySpendFen(db: SystemDb, now: Date): Promise<number> {
  const { monthStart } = shanghaiWindows(now);
  const rows = await db
    .select({ total: sum(llmUsage.estimatedCostFen) })
    .from(llmUsage)
    .where(gte(llmUsage.at, monthStart));
  return Number(rows[0]?.total ?? 0);
}

export function createBudgetGuard(db: SystemDb, budgetFen: number, log?: Pick<Logger, 'error'>): BudgetGuard {
  let alertedMonth: number | null = null;
  return {
    async isExhausted(now) {
      const spent = await monthlySpendFen(db, now);
      if (spent < budgetFen) return false;
      const month = shanghaiWindows(now).monthStart.getTime();
      if (alertedMonth !== month) {
        alertedMonth = month;
        log?.error(
          { spentFen: Math.round(spent), budgetFen },
          'monthly model budget reached; model calls stopped',
        );
      }
      return true;
    },
  };
}

export interface UsageReportRow {
  readonly userId: string;
  readonly loginIdentifier: string;
  readonly messages: number;
  readonly calls: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costFen: number;
}

/** This month's usage per student, for the admin CLI (no message text). */
export async function monthlyUsageReport(db: SystemDb, now: Date): Promise<UsageReportRow[]> {
  const { monthStart } = shanghaiWindows(now);
  const rows = await db.execute<{
    user_id: string;
    login_identifier: string;
    messages: number;
    calls: number;
    input_tokens: number;
    output_tokens: number;
    cost_fen: string;
  }>(sql`
    select u.id as user_id, u.login_identifier,
      count(distinct l.message_id)::int as messages, count(*)::int as calls,
      coalesce(sum(l.input_tokens), 0)::int as input_tokens,
      coalesce(sum(l.output_tokens), 0)::int as output_tokens,
      coalesce(sum(l.estimated_cost_fen), 0)::text as cost_fen
    from llm_usage l join users u on u.id = l.user_id
    where l.at >= ${monthStart}
    group by u.id, u.login_identifier
    order by sum(l.estimated_cost_fen) desc`);
  return rows.rows.map((r) => ({
    userId: r.user_id,
    loginIdentifier: r.login_identifier,
    messages: r.messages,
    calls: r.calls,
    inputTokens: r.input_tokens,
    outputTokens: r.output_tokens,
    costFen: Number(r.cost_fen),
  }));
}
