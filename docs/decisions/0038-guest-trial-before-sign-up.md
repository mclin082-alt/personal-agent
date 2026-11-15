# ADR 0038 · Try 3 messages without an account; sign-up needs no code

> Language: English.

中文摘要：打开网站点「开始试用」，不用注册、不用注册码，就能试 3 条；第 4 条时请他注册，注册后试过的内容都还在。提醒和微信要注册后才有。**已做好，还没上服务器**：下次更新服务器时自动打开，你不用改任何设置。

Date: 2026-11-14. Status: **Accepted** (owner's idea, 2026-11-14: "no sign-up code this time, nobody registers; open the page, try 3 for free, then log in; the 3 stay in the database"; owner said "开始做" without answering the five open questions, so the agent's proposed answers below are in force and open to change). **Built 2026-11-14, not on the host** ([record](../delivery/guest-trial.md)).
Supersedes decisions 1, 3 and 4 of [ADR 0029](0029-public-signup-code-with-cap.md) (a code is always needed). ADR 0029 decisions 2, 5 and 6 and [ADR 0013](0013-pilot-invite-and-login.md) decisions 2 to 6 stay.
Design: [sign-up-and-limits](../design/features/sign-up-and-limits.md), section "Proposed change".

## Context

- Post 01 had 43 views and 1 confirmed real user; post 02 had 20 views and no sign-up. A reader has to find the pinned comment, type a site address, then fill in a code, a login name and a password **before seeing anything**.
- The owner wants data first: let people use it, then ask them to sign up.
- The current bet (remember and remind) is judged by returning users, so the step that loses people before first use is worth removing.

## Decision

1. **A visitor can send 3 messages without an account.** One tap on 「开始试用」 on the first page creates a guest: an ordinary user row without a login name or password, with its own session cookie. Opening the page creates nothing. (Changed while building: the proposal had the first message create the guest. A button is one tap more but keeps the whole app the same for guests and accounts, and the tap is where the visitor accepts the data notice.)
2. **Sign-up turns the guest into an account.** The same row gets the login name and password, so messages, cards and tasks stay where they are. Nothing is copied.
3. **No sign-up code.** Registration is open, with a total cap on accounts and an off switch (both by configuration). Personal invite codes keep working.
4. **Notifications need an account.** On iPhone the home-screen app does not share the browser's session, so a guest would arrive there as a new, empty guest. The student signs up, adds the site to the home screen, logs in there and turns notifications on.
5. **Guests cannot use web search, reports, the WeChat connection or Luckin.** They can paste text and images, confirm, and see Tasks.
6. **A guest who does not sign up is deleted after 7 days,** with everything they sent.
7. **Guards:** new guests per IP per day, new guests per day for the whole site, and the monthly budget stop that already exists.

## Alternatives

- **Keep the code, make the post better.** No build, but the wall before first use stays.
- **Keep the trial in the browser only (no server row) and upload it at sign-up.** Rejected: understanding a notice needs the server and the model anyway, and it would create a second copy path for user data.
- **A demo with fixed examples, no real model.** Cheap and safe, but the reader cannot try their own notice, which is the whole point.

## Consequences

- Benefit: first use takes one step. We can count how many visitors try, how many reach 3, and how many sign up.
- Cost: sign-ups can no longer be counted per post by code; they are counted by date (posts are 2 days apart).
- **Compliance: this is a wider public offer than a capped code.** ADR 0029 kept the cap as the main guard while 备案 (filing for a public generative-AI service) is unverified. The daily guest cap and the account cap replace it; the owner accepts this risk by accepting this ADR.
- Privacy: guest content is stored before the full data notice is ticked. A one-line notice with a link sits under the input; the full notice and its box stay at sign-up.
- Security: a guest is an ordinary user for row-level security, so no new cross-user path. Deleting old guests is one new allowlisted `pa_system` job.

## Answers in force (agent's proposals; the owner said "start" without answering)

1. **"3" means 3 messages sent** (text, screenshot or both). Confirming or editing a card is free.
2. **Notifications only after sign-up.** Still to check on a device that the home-screen app does not share the browser's session (it is the agent's understanding of iOS, not tested).
3. **Account cap without a code: 200** (`SIGNUP_CAP`). Back to codes: `REGISTRATION_MODE=invite`.
4. **Guest caps: 5 new guests per IP per day, 300 new users per day for the site** (`GUEST_PER_IP_DAILY`, `GUEST_DAILY_CAP`).
5. **Compliance risk:** taken as accepted by "start"; the owner can switch back to codes in one line.

## Built (2026-11-14)

- Migration 0017: `users.login_identifier`, `identifier_kind`, `password_hash` nullable (all set or all null), `guest_since`.
- `POST /api/auth/guest`; `POST /api/auth/register` with a guest's cookie fills in the guest's row and ends its old sessions.
- `/api/me` adds `guest` and `guestMessagesLeft`; `/api/site` adds `guestMessageLimit` and `signupCodeRequired`.
- Sending a message as a guest after 3: `403 guest_limit`. Notifications and WeChat as a guest: `403 account_required`. Guests get no web search and no documents.
- Daily worker job at 04:10 Shanghai deletes guests older than 7 days with everything they sent.
- The data notice gained one line about the trial; its version is now `2026-11-14`.
- The first page's title is 「AI 助理」 (was 「学生事务助理」), following the positioning decided the same day.

## Validation / Revisit

- After post 03: visitors who send 1 message, who reach 3, who sign up, who turn notifications on.
- Revisit if guests cost more than about ¥1 a day, or when the 备案 answer is known.
