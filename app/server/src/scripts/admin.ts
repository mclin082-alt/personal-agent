import { parseArgs } from 'node:util';
import { normalizeLoginIdentifier } from '@pa/domain';
import {
  createIdentitySystemRepo,
  createInviteCodes,
  createResetToken,
  createSignupCode,
  deleteAccount,
  disableAllSignupCodes,
  disableSignupCode,
  listSignupCodes,
} from '../modules/identity/index.ts';
import { loadConfig } from '../platform/config.ts';
import { createSystemDatabase } from '../platform/db-system.ts';
import { grantResetCard, monthlySpendFen, monthlyUsageReport } from '../platform/llm-budget.ts';
import { formatOwnerStats, ownerStats } from '../platform/owner-stats.ts';
import { createLocalStorage } from '../platform/storage.ts';

/**
 * Admin CLI (ADR 0013 §4, ADR 0015 allowlist). Prints invite codes and reset links to this
 * terminal only; hand them to the student yourself. Nothing is logged or sent.
 *
 *   pnpm admin invite [--count 1] [--days 14] [--by <label>]
 *   pnpm admin reset <phone-or-email> [--minutes 60]
 *   pnpm admin usage              (this month's model usage per student, ADR 0014)
 *   pnpm admin stats              (owner's daily look: health, sign-ups, activity, failures, cost; counts only, ADR 0033)
 *   pnpm admin reset-card <phone-or-email>   (counters start again from now, ADR 0030)
 *   pnpm admin delete-user <phone-or-email> --yes   (the account and all its data, ADR 0032)
 *
 * Shared sign-up code with a cap (ADR 0029), e.g. for a 小红书 post:
 *   pnpm admin signup-code create <CODE> [--cap 100] [--days 30] [--by <label>]
 *   pnpm admin signup-code list   (label, uses / cap, state; the codes themselves are not stored)
 *   pnpm admin signup-code off <CODE>
 *   pnpm admin signup-code off --all
 */
const USAGE = [
  'usage: pnpm admin invite [--count N] [--days N] [--by LABEL]',
  '       pnpm admin reset <login> [--minutes N]',
  '       pnpm admin usage',
  '       pnpm admin stats',
  '       pnpm admin reset-card <login>',
  '       pnpm admin delete-user <login> --yes',
  '       pnpm admin signup-code create <CODE> [--cap N] [--days N] [--by LABEL]',
  '       pnpm admin signup-code list',
  '       pnpm admin signup-code off <CODE> | --all',
].join('\n');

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
    cap: { type: 'string' },
    all: { type: 'boolean' },
    yes: { type: 'boolean' },
  },
});

const config = loadConfig();
const database = createSystemDatabase(config.SYSTEM_DATABASE_URL, { max: 1 });
const repo = createIdentitySystemRepo(database.db);
try {
  const [command, arg, arg2] = positionals;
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
  } else if (command === 'signup-code' && arg === 'create' && arg2) {
    const cap = positiveInt(values.cap, 100, 10_000);
    const days = positiveInt(values.days, 30, 365);
    const expiresAt = new Date(Date.now() + days * 86_400_000);
    const result = await createSignupCode(repo, arg2, values.by ?? 'signup-code', cap, expiresAt);
    if (!result.ok) {
      console.error(
        result.error === 'format'
          ? 'the code must be 4 to 20 letters or digits'
          : 'that code already exists; choose another',
      );
      process.exitCode = 1;
    } else {
      console.log(
        `sign-up code ${result.normalized}: up to ${cap} accounts, expires ${expiresAt.toISOString()}`,
      );
      console.log('students type it on the sign-up form (case, dashes and spaces do not matter)');
      console.log(`turn it off any time: pnpm admin signup-code off ${result.normalized}`);
    }
  } else if (command === 'signup-code' && arg === 'list') {
    const rows = await listSignupCodes(repo);
    if (rows.length === 0) console.log('no shared sign-up codes');
    else console.log('label\tused\tcap\tstate\texpires');
    const now = new Date();
    for (const r of rows) {
      const state = r.disabledAt
        ? 'off'
        : r.expiresAt <= now
          ? 'expired'
          : r.useCount >= r.maxUses
            ? 'full'
            : 'on';
      console.log([r.label, r.useCount, r.maxUses, state, r.expiresAt.toISOString()].join('\t'));
    }
  } else if (command === 'signup-code' && arg === 'off' && (arg2 || values.all)) {
    if (values.all) {
      const n = await disableAllSignupCodes(repo);
      console.log(`${n} shared sign-up code(s) turned off`);
    } else if (await disableSignupCode(repo, arg2 as string)) {
      console.log('turned off; new sign-ups with this code are refused');
    } else {
      console.error('no such code, or it is already off');
      process.exitCode = 1;
    }
  } else if (command === 'reset-card' && arg) {
    const identifier = normalizeLoginIdentifier(arg);
    const granted = identifier ? await grantResetCard(database.db, identifier.value, new Date()) : null;
    if (granted === null) {
      console.error('no active user with that login name');
      process.exitCode = 1;
    } else {
      console.log(
        `reset card given: today's and this week's usage start again from now (card no. ${granted})`,
      );
    }
  } else if (command === 'delete-user' && arg) {
    if (!values.yes) {
      console.error(`this permanently deletes ${arg} and all their data; run again with --yes to confirm`);
      process.exitCode = 1;
    } else {
      const result = await deleteAccount(repo, createLocalStorage(config.STORAGE_DIR), arg);
      if (!result) {
        console.error('no user with that login name');
        process.exitCode = 1;
      } else {
        console.log(
          `deleted: the account, its messages, tasks, documents, memories and WeChat connection; ${result.files} uploaded file(s)`,
        );
        if (result.fileErrors > 0) {
          console.error(`${result.fileErrors} file(s) could not be removed from ${config.STORAGE_DIR}`);
          process.exitCode = 1;
        }
        console.log('backups still hold a copy until they expire (about a week)');
      }
    }
  } else if (command === 'stats') {
    const now = new Date();
    const stats = await ownerStats(database.db, now, 50, config.GUEST_MESSAGE_LIMIT);
    console.log(
      formatOwnerStats(stats, {
        now,
        budgetFen: config.LLM_MONTHLY_BUDGET_FEN,
        staleAfterSeconds: config.WORKER_STALE_AFTER_SECONDS,
      }),
    );
    const codes = await listSignupCodes(repo);
    if (codes.length > 0) {
      console.log('\n== 注册码 ==');
      for (const c of codes) {
        const state = c.disabledAt
          ? '关'
          : c.expiresAt <= now
            ? '过期'
            : c.useCount >= c.maxUses
              ? '满'
              : '开';
        console.log(`${c.label}\t已用 ${c.useCount} / ${c.maxUses}\t${state}`);
      }
    }
  } else if (command === 'usage') {
    const now = new Date();
    const spent = await monthlySpendFen(database.db, now);
    const yuan = (fen: number) => `¥${(fen / 100).toFixed(2)}`;
    console.log(`this month: ${yuan(spent)} of ${yuan(config.LLM_MONTHLY_BUDGET_FEN)} budget`);
    console.log('login\tmessages\tcalls\tinput_tokens\toutput_tokens\tcost\treset_cards');
    for (const r of await monthlyUsageReport(database.db, now)) {
      console.log(
        [
          r.loginIdentifier,
          r.messages,
          r.calls,
          r.inputTokens,
          r.outputTokens,
          yuan(r.costFen),
          r.resets,
        ].join('\t'),
      );
    }
  } else {
    console.error(USAGE);
    process.exitCode = 2;
  }
} finally {
  await database.close();
}
