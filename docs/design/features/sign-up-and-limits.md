# Sign-up, account and limits

> Language: English.

中文摘要：打开网站点「开始试用」就能先试 3 条，不用注册码；想继续用再注册（手机号或邮箱 + 密码），试过的内容都还在。提醒和微信要注册后才有。最多 200 个账号；想改回注册码，把服务器设置 `REGISTRATION_MODE` 改成 `invite`。用完每天或每周的额度后，到小红书群里领重置卡。删号由你在服务器上运行一条命令。

**Status:** codes and limits on the host since 2026-11-11; the guest trial built 2026-11-14, **not on the host** ([record](../../delivery/guest-trial.md)). Decisions: [ADR 0013](../../decisions/0013-pilot-invite-and-login.md), [0029](../../decisions/0029-public-signup-code-with-cap.md), [0030](../../decisions/0030-reset-cards-and-contact-line.md), [0032](../../decisions/0032-account-deletion-and-launch-safety-values.md), [0038](../../decisions/0038-guest-trial-before-sign-up.md).

## What the student sees

- **First page (open mode):** title 「AI 助理」, a card 「先试试，不用注册」 with the button 「开始试用」 and 「点「开始试用」即表示同意《数据说明》」 (the notice opens in place). Below it, 登录 / 注册.
- **During the trial:** a bar above every tab: 「试用中 · 还可以发 N 条」 with 注册; at 0: 「试用次数用完了」.
- **The 4th message, 注册 in the bar, or 开启提醒:** the sign-up page: 「注册后继续用，试过的内容都还在；到点还会提醒你。已有账号就点「登录」（试用内容不会带过去）。」 Phone or email, password, optional name, data notice with the required 「我已阅读并同意」 box. No code field in open mode.
- **Settings as a guest:** no WeChat row; 提醒 shows 「注册后才能收到提醒」 with 注册; 账号 shows 「试用中（未注册）」 and 「7 天内不注册，试用内容会自动删除」; the sign-out button reads 「退出试用」 and asks first.
- **Invite mode (codes):** no trial card; the sign-up form has 注册码; full code: 「这一批名额已满」.
- **Log in, forgot password:** the contact line (`SUPPORT_CONTACT`) says whom to ask.
- **Limit reached:** the limit, the reset time and 「想马上继续用，可以在小红书群里领一张重置卡。」 ([models](../agent/models.md)).

## How it works

- **A guest is an ordinary `users` row** with no login name, kind or password and `guest_since` set. Everything else (sessions, row-level security, items, messages) is the same as for an account.
- **`POST /api/auth/guest`** creates the row and a session cookie. Already logged in: nothing is created.
- **`POST /api/auth/register` with a guest's cookie** fills in that row (login name, password, notice version) and ends its old sessions, so nothing is copied. `guest_since` stays, which lets the stats count guests who signed up.
- **Trial gate:** the two send routes refuse a guest's message once it has sent `GUEST_MESSAGE_LIMIT` messages (`403 guest_limit`). Notification and WeChat-connect routes refuse guests (`403 account_required`). Guests are not offered web search or documents.
- **Clean-up:** a worker job at 04:10 Shanghai deletes guests older than `GUEST_TTL_DAYS` with their files.

| Thing | How | Owner command or setting |
| --- | --- | --- |
| Open registration and trial | `REGISTRATION_MODE=open` (the host default since ADR 0038) | `invite` in `deploy/.env` = codes again, no trial |
| Trial size, caps | `GUEST_MESSAGE_LIMIT` 3, `GUEST_PER_IP_DAILY` 5, `GUEST_DAILY_CAP` 300 new users a day, `GUEST_TTL_DAYS` 7, `SIGNUP_CAP` 200 accounts | `deploy/.env` |
| Public sign-up code (invite mode) | One readable code per post, cap default 100, expires in 30 days, switchable off; stored as a hash | `pnpm admin signup-code create <code> --cap 100` |
| Personal invite | Single use | `pnpm admin invite` |
| Password reset | Owner makes a single-use link | `pnpm admin reset <login>` |
| Reset card | Restarts the student's daily and weekly counters from now | `pnpm admin reset-card <login>` |
| Delete an account | Deletes the user and everything it owns in one transaction; cost rows stay without the account | `pnpm admin delete-user <login> --yes` |
| Owner numbers | Health, cost, accounts per day, **trial: started → used all → signed up**, activity, funnel, failures; counts only | `pnpm admin stats` |

## Rules and limits

- The server refuses a sign-up or a trial without the current notice version (`2026-11-14`) and stores it on the row.
- Rate limits per IP: sign-up and reset 30 an hour; new guests `GUEST_PER_IP_DAILY` a day (in memory, reset on restart).
- Sessions last 30 days, in a secure cookie.
- `pa_system` may read only ids, states and times for `stats`; never a text column (checked by a test).
- Logging in to an existing account from a trial does not move the trial's content; it is deleted after 7 days.

## Where the code is

| Part | File |
| --- | --- |
| Sign-up, guests, login, sessions, codes, rate limits, trial gate | `app/server/src/modules/identity/` |
| Guest clean-up job | `app/server/src/modules/system/jobs.ts` |
| Admin commands | `app/server/src/scripts/` |
| Owner stats | `app/server/src/platform/owner-stats.ts` |
| First page, sign-up page, data notice | `app/web/src/pages/AuthPage.tsx`, `DataNotice.tsx` |
| Trial bar, sign-up page from the app | `app/web/src/App.tsx` |
| Tests | `app/server/test/guest-trial.test.ts` |

## Open questions

- Does the iPhone home-screen app really not share the browser's login? (Assumed; the reason notifications need an account.)
- Self-service account deletion: not built.
- Compliance entity and 备案 (filing) before opening wider: not decided.
