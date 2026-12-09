import { createHash, randomBytes } from 'node:crypto';
import { DATA_NOTICE_VERSION, shanghaiIso, shanghaiWindows } from '@pa/domain';
import { eq } from 'drizzle-orm';
import {
  memoryClaims,
  memoryEntries,
  memoryLog,
  memoryPages,
  memoryRuns,
  messages,
  users,
} from '../db/schema.ts';
import {
  createIdentitySystemRepo,
  DEMO_LOGIN_IDENTIFIER,
  hashPassword,
  scopeForTrustedJob,
} from '../modules/identity/index.ts';
import { createMemory } from '../modules/memory/index.ts';
import { createTasks } from '../modules/tasks/index.ts';
import { loadConfig } from '../platform/config.ts';
import { createAppDatabase, withUserScope } from '../platform/db.ts';
import { createSystemDatabase } from '../platform/db-system.ts';

/**
 * Demo seed (ADR 0042). Creates the shared demo account if this host does not have it,
 * then resets it to the seeded state: the conversation is cleared, every open item is
 * cancelled, the memory document is rewritten, and the Sanxingdui plan item is back.
 * Run it before a demo (and nightly while the demo link is out):
 *
 *   pnpm seed:demo
 *
 * The last line prints the account's user id: it must be in PROACTIVE_USER_IDS (deploy/.env)
 * or the read path stays off for the demo and the starter questions answer from nothing.
 * The account's password is random and never printed; the only way in is POST /auth/demo.
 */

/** Generic, not named for one company (ADR 0042): the same link goes to every application. */
const DEMO_DISPLAY_NAME = '演示账号';

/**
 * The memory document (ADR 0043, ADR 0049), as the model would have written it from earlier
 * chats: one line per topic, under 事实 and 偏好.
 */
function seedDocument(now: Date): string {
  const day = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: 'long',
    day: 'numeric',
  }).format(now);
  const d = (line: string) => `- ${line}（${day}）`;
  return [
    '## 事实',
    d('三星堆一日游：计划这周末去，攻略做到一半；高铁票和博物馆门票都还没订，出发时间和那天的午饭也还没定'),
    '',
    '## 偏好',
    d('出行：高铁要靠窗；别太早出发，起不来；一天来回，别太晚回'),
  ].join('\n');
}

/**
 * An item needs a start or a deadline (tasks service, checkFields). The plan item gets this
 * Sunday 23:59 (Asia/Shanghai) as its deadline: the "this weekend" anchor, not a departure
 * time, so "出发时间还没定" stays true. Computed at each run, so a re-seed keeps it current.
 */
function thisSundayEnd(now: Date): string {
  return shanghaiIso(new Date(shanghaiWindows(now).nextWeek.getTime() - 60_000));
}

const PLAN_ITEM = {
  type: 'attend',
  title: '三星堆一日游（规划中）',
  dueAt: thisSundayEnd(new Date()),
  startAt: null,
  // Date only: "by this weekend", without a 23:59 the model would read as a real deadline.
  allDay: true,
  location: '三星堆博物馆',
  requirements:
    '想看的展厅：陈列馆一层世纪逐梦、巍然王都，二层天地人神，还有修复馆。' +
    '高铁候选：成都东到三星堆站，早上九点左右有一班，约 18 分钟；从家到成都东站约 40 分钟。' +
    '博物馆 08:30 开馆，18:00 闭馆。高铁票和博物馆票都还没订，出发时间也没定。',
} as const;

const config = loadConfig();
const system = createSystemDatabase(config.SYSTEM_DATABASE_URL, { max: 1 });
const app = createAppDatabase(config.APP_DATABASE_URL, { max: 1 });
try {
  const repo = createIdentitySystemRepo(system.db);
  let user = await repo.findLoginUser(DEMO_LOGIN_IDENTIFIER);
  if (!user) {
    // A real account with a random password (ADR 0042): not a guest, so the guest purge and
    // the all-time guest message counter never apply to it.
    const created = await repo.register(
      {
        loginIdentifier: DEMO_LOGIN_IDENTIFIER,
        identifierKind: 'email',
        passwordHash: await hashPassword(randomBytes(32).toString('base64url')),
        displayName: DEMO_DISPLAY_NAME,
        dataNoticeVersion: DATA_NOTICE_VERSION,
      },
      null,
      {
        idHash: createHash('sha256').update(randomBytes(32)).digest('hex'),
        expiresAt: new Date(Date.now() + 3_600_000),
      },
      new Date(),
      { upgradeUserId: null, accountCap: null },
    );
    if (created.kind !== 'ok') throw new Error(`demo account was not created: ${created.kind}`);
    user = await repo.findLoginUser(DEMO_LOGIN_IDENTIFIER);
    if (!user) throw new Error('demo account missing right after creation');
    console.log(`created the demo account (${DEMO_LOGIN_IDENTIFIER})`);
  }
  // Accounts seeded before the demo went generic were named 「Today 演示」: renamed at every reset.
  await system.db.update(users).set({ displayName: DEMO_DISPLAY_NAME }).where(eq(users.id, user.id));
  const scope = scopeForTrustedJob(user.id);

  // 1. The conversation goes, so the next visitor starts from the empty chat (attachments and
  // proposals follow their message by cascade; uploaded files stay on disk, unreachable).
  await withUserScope(app.db, scope, async (tx) => {
    await tx.delete(messages).where(eq(messages.userId, user.id));
  });

  // 2. Items a visitor made are cancelled; the seeded plan item is written again.
  const tasks = createTasks({ appDb: app.db });
  for (const t of await tasks.list(scope, true)) {
    await tasks.apply(scope, t.id, 'cancel');
  }
  const plan = await tasks.saveNew(scope, {
    fields: { ...PLAN_ITEM },
    source: { kind: 'form' },
    onDuplicate: 'refuse',
  });
  if (!plan.ok) throw new Error(`the plan item was not saved: ${plan.error}`);

  // 3. The memory document, rewritten whole; any other memory file goes. The other layers (ADR
  // 0048) go too: people pages, nights and the synthesis, and every claim, which quotes what an
  // earlier visitor typed and which search_memory reads, removed ones included.
  await withUserScope(app.db, scope, async (tx) => {
    await tx.delete(memoryClaims).where(eq(memoryClaims.userId, user.id));
    await tx.delete(memoryRuns).where(eq(memoryRuns.userId, user.id));
    await tx.delete(memoryPages).where(eq(memoryPages.userId, user.id));
    // ADR 0051: the index goes with the files; saveDocument below rebuilds MEMORY.md's.
    await tx.delete(memoryEntries).where(eq(memoryEntries.userId, user.id));
  });
  const memory = createMemory({ appDb: app.db });
  for (const f of await memory.list(scope)) await memory.remove(scope, f.name);
  const saved = await memory.saveDocument(scope, 'memory', seedDocument(new Date()), null);
  if (!saved.ok) throw new Error('the memory document was not saved');
  // The trail (ADR 0046) quotes what earlier visitors typed: it goes too, the seed's own save included.
  await withUserScope(app.db, scope, async (tx) => {
    await tx.delete(memoryLog).where(eq(memoryLog.userId, user.id));
  });

  console.log(
    'demo account reset: conversation, memory trail, pages and claims cleared, items cancelled, memory and the plan item restored',
  );
  console.log(`user id: ${user.id}`);
  console.log('next: put this id in PROACTIVE_USER_IDS in deploy/.env, then update or restart the host');
} finally {
  await system.close();
  await app.close();
}
