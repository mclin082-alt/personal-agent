# Today demo (/today): build record (2026-12-03)

> Language: English.

中文摘要：演示入口做完了：访客限额默认值放宽（20 条 / 同 IP 每天 50 个 / 访客保留 21 天）；新增共享演示账号和 `POST /api/auth/demo`；网页打开 /today 自动以演示账号进入，聊天页有横幅和三个示例问题；种子脚本 `pnpm seed:demo` 建号、重置并打印 user id。代码在分支上，检查没有在作者这边跑过（没有本地环境），还没上服务器，等 kk 跑 `pnpm check` 并按下面的验收清单人工验收。

Design: [ADR 0042](../decisions/0042-today-demo-account.md)

## State

| State | Done? |
| --- | --- |
| ADR | Yes (0042) |
| Code on branch `muse/today-demo-2026-12-03` | Yes |
| `pnpm check` | **Not run** — written without a local environment; run it before merging |
| On the host | No: needs the steps under "Turn it on" |
| Owner acceptance | No: the checklist at the bottom |

## What changed

- **Guest defaults (the door):** `GUEST_MESSAGE_LIMIT` 3→20, `GUEST_PER_IP_DAILY` 5→50, `GUEST_TTL_DAYS` 7→21 — in `app/server/src/platform/config.ts` (schema defaults), `deploy/compose.yaml` (`:-` defaults, what a fresh host gets), the fallbacks in `app/server/src/services.ts`, and the commented example in `.env.example`. A host whose `deploy/.env` sets these variables keeps its own values; check there before assuming the new defaults apply.
- **Demo account (the room):** `POST /api/auth/demo` and `Identity.startDemo` in the identity module; the marker is the reserved login name `today-demo@demo.invalid` (`DEMO_LOGIN_IDENTIFIER`); `/api/me` gains `demo`; new auth error `demo_off`. Two tests in `identity.test.ts` (off before seeding; in as demo after; other accounts not demo), and the guest defaults asserted in `config.test.ts`.
- **Seed script:** `app/server/src/scripts/seed-demo.ts` (`pnpm seed:demo`, also at the repo root). Creates the account through the identity system repo with a random password, then resets it through the app services: conversation deleted, open items cancelled, the three judgment files rewritten （近况： 正在计划这周末去三星堆玩一天，攻略做到一半；没办完的事： 高铁票、博物馆票、出发时间、午饭四件；偏好： 高铁靠窗、别太早、一天来回别太晚回）, and the plan item 三星堆一日游（规划中） written with the halls, the candidate train and the museum hours in its requirements. Added to the system-db allowlist in `scripts/boundaries.ts` with its reason, like the admin CLI.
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

## Owner acceptance checklist

- [ ] `pnpm check` passes (lint, types, boundaries, docs, tests).
- [ ] After the turn-on steps: `/today` opens straight into the chat, banner on top, no sign-up wall.
- [ ] The three starter questions, tapped in order, answer with the seeded background filled in （还在规划、两张票没订、出发时间没定 / 四样没着落 / 按候选车次算出出门时间）, and no question is asked back.
- [ ] A context-free question of your own is answered from the seed too.
- [ ] Settings shows the seeded memory files and none of the WeChat / proactive / reminder cards.
- [ ] Re-running `pnpm seed:demo` and reopening `/today` shows the clean seeded state again.
- [ ] Read-path acceptance re-run for this seed: the six context-free questions against the travel seed, all filled in (the earlier 6/6 was the campus seed).
