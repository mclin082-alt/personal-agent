# Today demo (/today): build record (2026-12-03)

> Language: English.

中文摘要：演示入口做完了：访客限额默认值放宽（20 条 / 同 IP 每天 50 个 / 访客保留 21 天）；新增共享演示账号和 `POST /api/auth/demo`；网页打开 /today 自动以演示账号进入，聊天页有横幅和三个示例问题；种子脚本 `pnpm seed:demo` 建号、重置并打印 user id。代码已在 main，73f1a53 已上服务器；种子脚本的计划事项缺截止时间的 bug 已修（截止 = 本周日 23:59，只是「本周末」锚点）。云端带数据库跑通了 `pnpm check`（顺带修了隔离测试漏列 demo 公开路由），并用真实模型在本地完整彩排：三个示例问题、6 个无背景问题全部补对、无反问。服务器上的种子、`PROACTIVE_USER_IDS`、kk 本人验收还没做。

Design: [ADR 0042](../decisions/0042-today-demo-account.md)

## State

| State | Done? |
| --- | --- |
| ADR | Yes (0042) |
| Code on origin/main | Yes (73f1a53, plus the seed fix of the evening) |
| `pnpm check` | Yes, with a database (cloud session, 2026-12-03 evening): 145 domain tests, 263 server tests, update.sh 30 checks |
| On the host | Partly: 73f1a53 is deployed; the seed fix, the seed run and `PROACTIVE_USER_IDS` are not yet (see "Turn it on") |
| Local rehearsal with the real model | Yes, below |
| Owner acceptance on the host | No: the checklist at the bottom |

## What changed

- **Guest defaults (the door):** `GUEST_MESSAGE_LIMIT` 3→20, `GUEST_PER_IP_DAILY` 5→50, `GUEST_TTL_DAYS` 7→21 — in `app/server/src/platform/config.ts` (schema defaults), `deploy/compose.yaml` (`:-` defaults, what a fresh host gets), the fallbacks in `app/server/src/services.ts`, and the commented example in `.env.example`. A host whose `deploy/.env` sets these variables keeps its own values; check there before assuming the new defaults apply.
- **Demo account (the room):** `POST /api/auth/demo` and `Identity.startDemo` in the identity module; the marker is the reserved login name `today-demo@demo.invalid` (`DEMO_LOGIN_IDENTIFIER`); `/api/me` gains `demo`; new auth error `demo_off`. Two tests in `identity.test.ts` (off before seeding; in as demo after; other accounts not demo), and the guest defaults asserted in `config.test.ts`.
- **Seed script:** `app/server/src/scripts/seed-demo.ts` (`pnpm seed:demo`, also at the repo root). Creates the account through the identity system repo with a random password, then resets it through the app services: conversation deleted, open items cancelled, the three judgment files rewritten （近况： 正在计划这周末去三星堆玩一天，攻略做到一半；没办完的事： 高铁票、博物馆票、出发时间、午饭四件；偏好： 高铁靠窗、别太早、一天来回别太晚回）, and the plan item 三星堆一日游（规划中） written with the halls, the candidate train and the museum hours in its requirements. Every item needs a start or a deadline (tasks service, `checkFields`), so the plan item's deadline is this Sunday 23:59 (Asia/Shanghai), computed at each run: an anchor for "this weekend", not a departure time. Added to the system-db allowlist in `scripts/boundaries.ts` with its reason, like the admin CLI.
- **Web:** `App.tsx` calls `startDemo` on `/today` before loading `/me`; a banner （这是给 Today 团队的 demo（演示数据）) over the tabs; `ChatPage` shows the three starter questions in the empty chat for the demo account only （我去三星堆的事怎么样了 / 还差什么没弄 / 我那天几点出门）, one tap sends; `SettingsPage` hides the WeChat, proactive and reminder cards for the demo account; `api/auth.ts` gains `startDemo` and the `demo_off` text; small CSS next to the guest-bar rules. `deploy/.env.example` gains the `PROACTIVE_USER_IDS` line this feature depends on.

## Turn it on

1. Merge the branch, run `update.sh` on the host as usual.
2. On the host: `pnpm seed:demo`. It prints the demo account's user id.
3. Put that id in `PROACTIVE_USER_IDS` in `deploy/.env` and update/restart once more. Without this step the demo signs in but the read path is off and the starter questions answer from nothing.
4. Open `/today` and run the checklist below. Re-run `pnpm seed:demo` before each demo day (and nightly while the link is out): it is the reset.

## Limits

- One shared account: concurrent visitors share one conversation and one set of items until the next seed run. Fine for one hiring team; not a public demo wall.
- The account counts against the per-user model limits (ADR 0014) like any student: a heavy demo day can hit the daily limit. `pnpm admin reset-card today-demo@demo.invalid` starts its counters again.
- The demo account's sessions are ordinary 30-day sessions; a reset does not sign earlier visitors out.
- Deleting the conversation leaves uploaded files on disk (rows cascade, files do not), the same trade the guest purge already makes the other way; a demo visitor has no reason to upload.

## Changes after the host run (2026-12-03, late)

- On the host: the seed ran, `PROACTIVE_USER_IDS` set, the owner opened `/today`: the first starter answered with the seeded background. The owner found it rough and too close to "remember and recall".
- Memory is now one document ([ADR 0043](../decisions/0043-memory-one-document.md)); the seed writes it and Settings shows it.
- The host's proactive looks write into the demo chat (the account is on the list). The starters now stay under such a message until the visitor asks something: the assistant speaking first is part of the demo.
- The plan item is date-only, so its background line reads 「截止 12月6日 周日」 without 23:59.

## Local rehearsal (2026-12-03 evening, before the host run)

Cloud session, local PostgreSQL, API + worker + web dev server, `PROACTIVE_USER_IDS` set to the seeded id, real model (deepseek-v4.1-flash-1017). Not the host, and not a real visitor.

- `pnpm check` with the database: found and fixed one failure, the isolation test's public-route list lacked `POST /api/auth/demo` (public by design; every other route still answers 401).
- `pnpm seed:demo` twice: account created, then reset; one planned item (the earlier one cancelled), the three files as written.
- `pnpm -F @pa/server replay:chat`: 9 / 9.
- `/today`: straight into the chat, banner, the three starter chips. Settings: the three files, no WeChat / proactive / reminder cards.
- The three starters, tapped in order: all three filled in the seed (still planning, both tickets not booked, departure not set, lunch open, the 09:00 train, 40 minutes to 成都东), none asked back. 「我那天几点出门」 answered 「大概 8 点前出门比较稳」.
- Six context-free questions, each after a fresh seed (empty recent conversation): 票订了吗, 那天带啥, 来得及吗, 中午吃啥, 几点能回来 all filled in from the seed; 你好 dragged nothing in. Six of six, none asked back. Run once each.
- Side effect of the deadline anchor: three answers took the Sunday anchor as the trip day （「这周末（12月6日）」「截止 12月6日 周日 23:59，还有三天」「定成周日（12 月 6 日）的日程」）. Not wrong against the seed, which says only "this weekend", but the 23:59 deadline shows through. Owner to decide whether to keep it.

## Owner acceptance checklist

- [x] `pnpm check` passes (lint, types, boundaries, docs, tests). Done in the cloud session with a database.
- [ ] After the turn-on steps: `/today` opens straight into the chat, banner on top, no sign-up wall.
- [ ] The three starter questions, tapped in order, answer with the seeded background filled in （还在规划、两张票没订、出发时间没定 / 四样没着落 / 按候选车次算出出门时间）, and no question is asked back.
- [ ] A context-free question of your own is answered from the seed too.
- [ ] Settings shows the seeded memory files and none of the WeChat / proactive / reminder cards.
- [ ] Re-running `pnpm seed:demo` and reopening `/today` shows the clean seeded state again.
- [ ] Read-path acceptance re-run for this seed: the six context-free questions against the travel seed, all filled in (the earlier 6/6 was the campus seed).
