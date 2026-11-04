import { parseArgs } from 'node:util';
import { createIdentitySystemRepo, createInviteCodes, createResetToken } from '../modules/identity/index.ts';
import { loadConfig } from '../platform/config.ts';
import { createSystemDatabase } from '../platform/db-system.ts';
import { monthlySpendFen, monthlyUsageReport } from '../platform/llm-budget.ts';

/**
 * Admin CLI (ADR 0013 §4, ADR 0015 allowlist). Prints invite codes and reset links to this
 * terminal only; hand them to the student yourself. Nothing is logged or sent.
 *
 *   pnpm admin invite [--count 1] [--days 14] [--by <label>]
 *   pnpm admin reset <phone-or-email> [--minutes 60]
 *   pnpm admin usage              (this month's model usage per student, ADR 0014)
 */
const USAGE =
  'usage: pnpm admin invite [--count N] [--days N] [--by LABEL] | pnpm admin reset <login> [--minutes N]';

function positiveInt(value: string | undefined, fallback: number, max: number): number {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > max) throw new Error(`expected an integer between 1 and ${max}`);
  return n;
}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    count: { type: 'string' },
    days: { type: 'string' },
    by: { type: 'string' },
    minutes: { type: 'string' },
  },
});

const config = loadConfig();
const database = createSystemDatabase(config.SYSTEM_DATABASE_URL, { max: 1 });
const repo = createIdentitySystemRepo(database.db);
try {
  const [command, arg] = positionals;
  if (command === 'invite') {
    const count = positiveInt(values.count, 1, 100);
    const days = positiveInt(values.days, 14, 90);
    const expiresAt = new Date(Date.now() + days * 86_400_000);
    const codes = await createInviteCodes(repo, count, values.by ?? 'admin-cli', expiresAt);
    console.log(`${codes.length} invite code(s), single use, expire ${expiresAt.toISOString()}:`);
    for (const code of codes) console.log(code);
  } else if (command === 'reset' && arg) {
    const minutes = positiveInt(values.minutes, 60, 24 * 60);
    const expiresAt = new Date(Date.now() + minutes * 60_000);
    const token = await createResetToken(repo, arg, expiresAt);
    if (!token) {
      console.error('no active user with that login name');
      process.exitCode = 1;
    } else {
      // Fragment, not query: the token is not sent to the server in Referer or access logs.
      console.log(`single-use reset link, expires ${expiresAt.toISOString()}:`);
      console.log(`${config.PUBLIC_BASE_URL.replace(/\/$/, '')}/#reset=${token}`);
    }
  } else if (command === 'usage') {
    const now = new Date();
    const spent = await monthlySpendFen(database.db, now);
    const yuan = (fen: number) => `¥${(fen / 100).toFixed(2)}`;
    console.log(`this month: ${yuan(spent)} of ${yuan(config.LLM_MONTHLY_BUDGET_FEN)} budget`);
    console.log('login\tmessages\tcalls\tinput_tokens\toutput_tokens\tcost');
    for (const r of await monthlyUsageReport(database.db, now)) {
      console.log(
        [r.loginIdentifier, r.messages, r.calls, r.inputTokens, r.outputTokens, yuan(r.costFen)].join('\t'),
      );
    }
  } else {
    console.error(USAGE);
    process.exitCode = 2;
  }
} finally {
  await database.close();
}
