# ADR 0038 · Try 3 messages without an account; sign-up needs no code

> Language: English.

中文摘要：打开网站不用注册、不用注册码，直接试 3 条；第 4 条时请他注册，注册后试过的内容都还在。提醒要注册后才有。**这是提案，还没做**：你要回答下面「Open questions」里的 5 个问题，说可以之后我再开工（约 2 天）。

Date: 2026-11-14. Status: **Proposed** (owner's idea, 2026-11-14: "no sign-up code this time, nobody registers; open the page, try 3 for free, then log in; the 3 stay in the database"). Not built.
If accepted, supersedes decisions 1, 3 and 4 of [ADR 0029](0029-public-signup-code-with-cap.md) (a code is always needed). ADR 0029 decisions 2, 5 and 6 and [ADR 0013](0013-pilot-invite-and-login.md) decisions 2 to 6 stay.
Design: [sign-up-and-limits](../design/features/sign-up-and-limits.md), section "Proposed change".

## Context

- Post 01 had 43 views and 1 confirmed real user; post 02 had 20 views and no sign-up. A reader has to find the pinned comment, type a site address, then fill in a code, a login name and a password **before seeing anything**.
- The owner wants data first: let people use it, then ask them to sign up.
- The current bet (remember and remind) is judged by returning users, so the step that loses people before first use is worth removing.

## Decision (proposed)

1. **A visitor can send 3 messages without an account.** The first message creates a guest: an ordinary user row without a login name or password, with its own session cookie. Opening the page creates nothing.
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

## Open questions (for the owner, before building)

1. **What counts as "3"?** Proposed: 3 messages sent. (The other reading, 3 confirmed tasks, lets a guest chat without end.)
2. **Is it right that notifications come only after sign-up?** Proposed: yes; the sign-up prompt says 「注册后到点提醒你」. Needs one check on a device that the home-screen app really does not share the session.
3. **Total account cap without a code.** Proposed: 200, switchable off.
4. **Guest caps.** Proposed: 5 new guests per IP per day, 300 per day for the site.
5. **Do you accept the compliance risk above?**

## Validation / Revisit

- After post 03: visitors who send 1 message, who reach 3, who sign up, who turn notifications on.
- Revisit if guests cost more than about ¥1 a day, or when the 备案 answer is known.
