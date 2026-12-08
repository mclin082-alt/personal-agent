# ADR 0042 · A shared demo account behind /today, seeded and reset by a script

> Language: English.

中文摘要：给 Today 团队做一个演示入口：/today 点开就以一个共享的演示账号进聊天，账号里预先装好三星堆出行规划的近况、没办完的事、偏好和一个事项，聊天页空状态放三个没头没尾的问题，点一下就发，读路径当场补背景。演示账号是一个有登录名的正式账号（保留邮箱 `today-demo@demo.invalid`，随机密码、从不示人），不是访客：访客的试用计数是终身累计的，演示会被第 21 条消息锁死；正式账号也不会被访客到期删除（GT-08）碰到。种子脚本 `pnpm seed:demo` 建号并重置（清对话、取消事项、重写三份记忆和计划事项），打印 user id，填进 `PROACTIVE_USER_IDS` 读路径才对它生效。**状态：已接受并已实现（2026-12-03），未上服务器，未人工验收。**2026-12-08 修订：改成通用 demo，入口 `/demo`（`/today` 保留），横幅和账号名不再写 Today，见文末修订。

Date: 2026-12-03. Status: **Accepted** 2026-12-03 (owner: "你改，改好后我人工验收"). Built 2026-12-03 on branch `muse/today-demo-2026-12-03`; not on the host yet; not yet accepted by the owner. Builds on the guest trial ([ADR 0038](0038-guest-trial-before-sign-up.md)) and the proactive/read-path switch ([ADR 0041](0041-proactive-loop-judgment-first.md)).

## Context

- The owner is applying to the Today team with a written analysis plus this product as the evidence. A recruiter gives a demo minutes, not an afternoon: the landing page asks for a tap, the sign-up wall stops them, and a fresh account remembers nothing, so the one thing worth showing — "it remembers you, a context-free question gets a filled-in answer" — never happens.
- The fix has two halves. The door: wider guest limits (20 messages, 50 guests per IP per day, 21-day guest TTL; defaults changed in config, Compose and the examples). The room: an account that already has a life in it, entered in one tap.
- The seeded scene is travel, still in planning (Sanxingdui, a trip the owner has actually taken and written the analysis from): the product's claim is that the value sits before and after booking, not in the booking. The user stays a student — the real user, and the one the owner can talk about in an interview.

## Decision

1. **One shared demo account, a real account, not a guest.** A guest's trial counter counts every message ever sent (ADR 0038), so a shared guest would lock at message 20 forever; and a guest row is deleted by the TTL purge. An account with a reserved login name (`today-demo@demo.invalid`) is exempt from both by construction. Its password is random, set by the seed script, never printed or shown; nobody signs in with it directly.
2. **The reserved login name is the marker.** `GET /api/me` reports `demo: true` for exactly that account. No new column, no migration. The web app shows the demo banner and the starter questions, and hides the WeChat, proactive-settings and reminder cards (a visitor must not rewire a shared account, and those features are not the demo).
3. **`POST /api/auth/demo`** issues a session for the demo account, and only for it; without the account on the host it answers `demo_off`. A visitor already in the demo account gets no new session. The web app calls it only when the path is `/today` (the proxy already falls back to the SPA for that path); any other path behaves as before.
4. **The seed is a script, not a migration:** `pnpm seed:demo` creates the account if missing, then resets it — conversation deleted (attachments and proposals follow by cascade), open items cancelled, the three judgment files rewritten, the plan item written again — and prints the user id for `PROACTIVE_USER_IDS`. Re-running it is the reset; the owner runs it before a demo and nightly while the link is out. The 近况 line still expires after 14 days (ADR 0041), so an un-refreshed seed quietly goes stale: another reason to re-run it.
5. **Nothing else changes.** The demo account is on no other list: no Luckin, no WeChat, no agent runtime. The read path reaches it only through `PROACTIVE_USER_IDS`, like any other student.

## Alternatives

- **A guest row with a purge exemption flag.** Needs a schema change or a config-carried user id in the purge path, and the guest message counter still locks the demo after 20 messages in total. Rejected.
- **A `DEMO_USER_ID` environment variable as the marker.** Workable, but one more host-only value to get wrong, and the demo would silently follow whatever account the id names. The reserved login name is in the code, testable, and the seed script finds the account by it. Rejected.
- **Per-visitor demo accounts copied from a template.** Every visitor gets a clean account, but then nobody can watch "the" demo account from the admin side, copies drift from the seed, and sign-up caps and the daily guest cap start to matter. One shared account plus a reset script is enough for a link sent to one hiring team. Rejected for v1.

## Amendment (owner, 2026-12-08): one generic demo, not one per company

中文：demo 不再写死给 Today：横幅改成「这是演示账号，里面是演示数据」，账号名改成「演示账号」，入口加 `/demo`，`/today` 保留（已经发出去的链接照样能开）。种子场景（三星堆）不动：它是 owner 自己的真实经历，跟投哪家无关。按公司定制的是书面分析，不是产品。

The owner: 「给 today 的，不是通用的……投递哪家都不用改 demo，不然投一家改一家不麻烦吗」. The account, the seed and the read path stay as decided above; only what names one company goes.

- **Banner** 「这是演示账号，里面是演示数据」, in place of 「这是给 Today 团队的 demo（演示数据）」.
- **Display name** 「演示账号」. The seed sets it at every reset, so the account already on the host (named 「Today 演示」) is renamed by the next `pnpm seed:demo`.
- **Path:** `/demo` is the link to send; `/today` keeps working, because it already went out with one application. Both call `POST /api/auth/demo`; nothing else on the server changes.
- **Not changed:** the reserved login name `today-demo@demo.invalid` (it is the marker in code and on the host, and nobody sees it), the ADR's file name, and the seeded scene, which is the owner's own trip and fits any application. What is tailored per company is the written analysis, not the product.
