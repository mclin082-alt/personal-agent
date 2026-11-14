# Sign-up, account and limits

> Language: English.

中文摘要：学生用小红书帖子里的公开注册码（每个码有上限、可以随时关）或个人邀请码注册，必须勾选数据说明。用完每天或每周的额度后，到小红书群里领重置卡。删号由你在服务器上运行一条命令。

**Status:** on the host since 2026-11-11. Decisions: [ADR 0013](../../decisions/0013-pilot-invite-and-login.md), [0029](../../decisions/0029-public-signup-code-with-cap.md), [0030](../../decisions/0030-reset-cards-and-contact-line.md), [0032](../../decisions/0032-account-deletion-and-launch-safety-values.md).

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
