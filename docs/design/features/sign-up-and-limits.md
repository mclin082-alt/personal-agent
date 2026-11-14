# Sign-up, account and limits

> Language: English.

中文摘要：学生用小红书帖子里的公开注册码（每个码有上限、可以随时关）或个人邀请码注册，必须勾选数据说明。用完每天或每周的额度后，到小红书群里领重置卡。删号由你在服务器上运行一条命令。

**Status:** on the host since 2026-11-11. Decisions: [ADR 0013](../../decisions/0013-pilot-invite-and-login.md), [0029](../../decisions/0029-public-signup-code-with-cap.md), [0030](../../decisions/0030-reset-cards-and-contact-line.md), [0032](../../decisions/0032-account-deletion-and-launch-safety-values.md).

## Proposed change (2026-11-14): try 3 messages without an account

**Not built; waits for the owner's yes.** Reasons and open questions: [ADR 0038](../../decisions/0038-guest-trial-before-sign-up.md).

**What the student sees**

- **Opening the site shows the chat, not the sign-up form.** Under the input: 「可以先试 3 条，不用注册。试用即同意《数据说明》」 and a small 「登录」 link.
- **After each message:** 「还可以试 2 条」, then 1.
- **At the 4th message, or on tapping 提醒, 设置 or web search:** a sheet 「注册后继续用，试过的内容都还在；到点还会提醒你」 with phone or email, password and the data-notice box. No code field.
- **After sign-up:** the same chat and tasks, then the existing home-screen and notification guide.
- **Guest caps reached:** 「今天试用的人太多了，请注册后使用」 with the sign-up form.

**How it works**

- The first message calls `POST /auth/guest`: a `users` row with no login name and no password and `guest_since` set, plus a normal session cookie. Everything else (scope, row-level security, items, messages) is unchanged.
- `POST /auth/register` with a guest session fills in that row (login name, password, notice version, `guest_since` cleared) instead of creating a new one.
- The chat route refuses a guest's 4th message with `guest_limit`. Guests get the chat tools without web search, reports, WeChat and Luckin.
- A worker job deletes guests older than 7 days through the existing account-deletion function.

**Build list**

| # | File | Change |
| --- | --- | --- |
| 1 | `app/server/db/migrations/0017_guest_users.sql` | `login_identifier` and `password_hash` nullable, `guest_since`, a check that an account has both |
| 2 | `packages/domain/src/api/auth.ts` | guest fields in `/me` (`guest`, `guestMessagesLeft`), error `guest_limit`, constants |
| 3 | `app/server/src/modules/identity/` (`service.ts`, `system-repo.ts`, `routes.ts`, `rate-limit.ts`) | `POST /auth/guest`, register upgrades a guest, guest caps, open registration with an account cap |
| 4 | `app/server/src/platform/config.ts` | `GUEST_MESSAGE_LIMIT`, `GUEST_PER_IP_DAILY`, `GUEST_DAILY_CAP`, `GUEST_TTL_DAYS`, `SIGNUP_CAP` |
| 5 | `app/server/src/services.ts`, `modules/agent/` | the 3-message check; the reduced tool set for guests |
| 6 | `app/server/src/modules/system/` | daily job: delete old guests (`pa_system`, allowlisted) |
| 7 | `app/server/src/platform/owner-stats.ts` | guests per day, reached 3, signed up |
| 8 | `app/web/src/App.tsx`, `pages/AuthPage.tsx`, chat page | chat first; counter line; sign-up sheet; no code field |
| 9 | Tests | identity (guest, upgrade keeps data, caps, deletion), row-level security, one chat-regression case, screen check |

**Estimate:** about 2 days with tests, the owner-test simulation and the screen check. Host update on 2026-11-16, post 03 on 2026-11-17.

## What the student sees

- **Sign up:** phone or email, password, a code, and a short data notice with a required 「我已阅读并同意」 box. No verification codes.
- **Code full:** 「这一批名额已满」.
- **Log in, forgot password:** the contact line (`SUPPORT_CONTACT`) says whom to ask.
- **Limit reached:** the limit, the reset time and 「想马上继续用，可以在小红书群里领一张重置卡。」 ([models](../agent/models.md)).
- **Settings → 帮助 / 账号:** the contact line; sign out.

## How it works

| Thing | How | Owner command |
| --- | --- | --- |
| Public sign-up code | One readable code per post (4 to 20 letters or digits), cap default 100, expires in 30 days, switchable off; stored as a hash | `pnpm admin signup-code create <code> --cap 100` |
| Personal invite | Single use | `pnpm admin invite` |
| Password reset | Owner makes a single-use link | `pnpm admin reset <login>` |
| Reset card | Restarts the student's daily and weekly counters from now | `pnpm admin reset-card <login>` |
| Delete an account | Deletes the user and everything it owns (messages, files, items, goals, memory, documents, runs, connections) in one transaction; cost rows stay without the account | `pnpm admin delete-user <login> --yes` |
| Owner numbers | Health, cost, sign-ups per day and per code, activity, message → card → confirmed → done, failures; counts only | `pnpm admin stats` |

## Rules and limits

- Registration mode stays `invite` (a code is always needed).
- The server refuses a sign-up without the current notice version and stores the accepted version.
- Sign-up rate limit: 30 per IP per hour.
- Sessions last 30 days, in a secure cookie.
- `pa_system` may read only ids, states and times for `stats`; never a text column (checked by a test).

## Where the code is

| Part | File |
| --- | --- |
| Sign-up, login, sessions, codes, rate limit | `app/server/src/modules/identity/` |
| Admin commands | `app/server/src/scripts/` |
| Owner stats | `app/server/src/platform/owner-stats.ts` |
| Sign-up page, data notice | `app/web/src/pages/AuthPage.tsx`, `DataNotice.tsx` |

## Open questions

- Self-service account deletion: not built.
- Compliance entity and 备案 (filing) before opening wider: not decided.
