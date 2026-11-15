# Guest trial: try 3 messages without an account (delivery record)

> Language: English. Owner-facing summary first.

**中文摘要：** 「不注册先试 3 条」已做好，所有自动检查通过，还没上服务器。下次更新服务器时会自动打开（不用注册码，最多 200 个账号），你不用改任何设置。需要你：更新后用手机走一遍下面的「Owner test」，大约 10 分钟。

Decision: [ADR 0038](../decisions/0038-guest-trial-before-sign-up.md). Design: [sign-up-and-limits](../design/features/sign-up-and-limits.md).

## What changed

- First page: 「先试试，不用注册」 and 「开始试用」; title 「AI 助理」.
- A guest sends up to 3 messages; a bar shows how many are left; the 4th opens the sign-up page.
- Sign-up keeps the guest's messages, cards and tasks (same row, no copy).
- Notifications and WeChat need an account; guests get no web search or documents.
- No code field when registration is open; at most 200 accounts.
- Guests who never sign up are deleted after 7 days.
- `pnpm admin stats` shows 「试用：开始 → 用完试用 → 注册」.
- **The host turns this on by itself with the next update** (`deploy/compose.yaml` now passes `REGISTRATION_MODE`, default `open`). Back to codes: add `REGISTRATION_MODE=invite` to `deploy/.env`.

## Checks

| Check | Result |
| --- | --- |
| `pnpm check` (lint, types, module boundaries, docs, 117 domain + 236 server tests, update script) | **Pass**, 2026-11-14, local PostgreSQL 16 |
| GT-01 trial offered only in open mode; no code field then | Pass (server test) |
| GT-02 3 messages pass, the 4th gets `guest_limit` | Pass (server test) |
| GT-03 sign-up keeps the same user id and all 3 messages; the guest cookie stops working; login works after | Pass (server test) |
| GT-04 notifications and WeChat refuse a guest | Pass (server test) |
| GT-05 guest is not offered web search; the same person after sign-up is | Pass (server test) |
| GT-06 starting a trial while logged in creates nothing | Pass (server test) |
| GT-07 caps: per IP per day, users per day, accounts in total | Pass (server test) |
| GT-08 guests older than 7 days deleted with their messages; signed-up and recent guests kept | Pass (server test) |
| Every route without a session still answers 401, except the public list (now with `POST /api/auth/guest`) | Pass (isolation test) |
| Screen check, iPhone 13 size, local copy with a scripted model: 开始试用 → 3 notices → 4th opens sign-up → sign-up → Tasks shows the 3 cards | Pass ([first page](guest-trial-landing.png), [trial bar](guest-trial-bar.png), [sign-up](guest-trial-signup.png)) |
| `deploy/compose.yaml` renders with the new settings | Pass (`docker compose config`) |
| Chat regression set with the real model (`pnpm -F @pa/server replay:chat`) | **Pass**, 4/4, 2026-11-14 night |
| Real iPhone; whether the home-screen app shares the browser's login | **Not run**: owner test below |

## Owner acceptance (about 20 minutes)

**Step 0, the update (about 5 minutes).** The agent sends the package `pa-<date>-<commit>.tar.gz`. Upload it to the host's home folder (Workbench: file upload), then in the real shell:

```bash
~/personal-agent/deploy/update.sh
```

Expect the six numbered steps to end without a red line. Nothing in `deploy/.env` needs to change: the trial is on by default.

**Steps 1 to 7, on the iPhone (about 10 minutes).**

1. Open the site in Safari **in a private tab** (not logged in). Expect the title 「AI 助理」 and the card 「先试试，不用注册」.
2. Tap 「开始试用」. Expect the bar 「试用中 · 还可以发 3 条」.
3. Paste three notices one by one. Expect three cards and the bar counting down to 「试用次数用完了」.
4. Send a fourth. Expect the sign-up page (no 注册码 field).
5. Sign up with a test email. Expect the same chat with the three cards; confirm one that is due within the hour.
6. Add the site to the home screen and open it from there. **Note: logged in, or the first page?**
7. Log in there if needed, turn on notifications in Settings → 提醒, and wait for the confirmed card's notification.

**Step 8, on the host (1 minute):**

```bash
cd ~/personal-agent && docker compose -f deploy/compose.yaml --env-file deploy/.env exec api pnpm admin stats
```

Expect 「试用：开始 1 → 用完试用 1 → 注册 1」 in the 注册 section. Then delete the test account:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env exec api pnpm admin delete-user <email> --yes
```

**Tell the agent:** pass or fail per step, and the answer to step 6. Steps 1 to 5 and 8 accept the trial; step 7 also closes post 03's iPhone blocker.

## Owner acceptance results

Not run yet.
