# ADR 0029 · Public sign-up code with a cap, and a data notice at sign-up

> Language: English.

Date: 2026-11-11. Status: **Accepted** (owner decision 2026-11-10, built 2026-11-11).
Supersedes: decision 1 of [ADR 0013](0013-pilot-invite-and-login.md) (invite-only, single-use codes). ADR 0013 decisions 2 to 6 (login name, no verification codes, admin reset links, security rules) stay in force.
Related: Feishu decision page "Growth: 小红书 marketing, not one-by-one outreach" (https://jcn6q1v5652h.feishu.cn/wiki/HszLwgFJJiMcfSkcQkIcphsLnne); [PRD v0.2](../product/prd-v0.2.md) F12; [ADR 0022](0022-token-based-usage-limits.md); plan item A1.

## Decision

**中文摘要：** 注册不再需要一人一个的邀请码：你在小红书帖子里放**一个公开注册码，最多 100 个账号，随时可以关**。注册页加了一段数据说明，必须勾选同意才能注册。你要做：在服务器上用 `pnpm admin signup-code create <码> --cap 100` 建码，然后发帖；想停就 `pnpm admin signup-code off <码>`。

1. **One shared sign-up code per post, with a cap.** The owner chooses a readable code (4 to 20 letters or digits) and a cap (default 100 accounts). Students type it on the sign-up form. The code is stored only as a hash, like an invite code.
2. **Switchable off at any time,** one code or all shared codes at once. Accounts already created keep working. Codes also expire (default 30 days).
3. **When the cap is reached** the form says the batch is full (`invite_full`), so the owner can open a new batch with a new code, for example one per post, and count sign-ups per post.
4. **Personal single-use invite codes stay** for one-to-one invitations. `REGISTRATION_MODE=invite` stays; fully open registration (`open`) is still not used.
5. **Data notice at sign-up.** A short Chinese notice (what is stored, who processes it, what we never do, what not to upload, how to get data deleted, usage limits) with a required "I have read and agree" box. The server refuses a sign-up that does not carry the current notice version and stores the accepted version on the account.
6. **Sign-up rate limit per IP raised from 10 to 30 per hour,** because students arriving from one post often share a campus or mobile-carrier address.

## Context

Two days of one-by-one outreach gave zero real users; the target list has only two teams. On 2026-11-10 the owner decided to market on 小红书 instead (posts with a sign-up entry, a user group, free allowance, reset cards). Per-person invite codes do not fit a public post. ADR 0013 kept invite-only mainly for compliance: offering a generative-AI service to the public may need 备案 (registration with the Cyberspace Administration). That question is still unverified.

## Alternatives

- **Fully open registration (`REGISTRATION_MODE=open`).** No code change needed, but no cap and no per-post count. Rejected: the cap is the main guard while 备案 is unverified.
- **Many personal invite codes handed out in the group.** Keeps one code per person, but the owner must hand them out by hand; it does not scale from a post.
- **Phone verification against account farming.** Needs an SMS provider and an entity (ADR 0013). Not now; the cap, the per-student limits and the ¥3,000 monthly breaker bound the cost instead.

## Consequences

- Benefit: a post can carry one code; sign-ups per post are visible (`pnpm admin signup-code list`); the owner can stop new sign-ups in one command.
- Cost: one person can open several accounts with one code. Bounded by the cap and the budget breaker.
- Compliance: still a public offer in practice, though small and stoppable. **Check 备案 before raising the cap past about 100 or opening a second large batch.**
- The data notice promises deletion on request and backups that expire after about a week. Deletion is still a manual admin task (S7b); it must be done when asked.
- Changing the notice text in substance means bumping `DATA_NOTICE_VERSION` in `packages/domain/src/api/auth.ts`.

## How it is built

- Migration 0008: `invites.max_uses`, `use_count`, `disabled_at`; `users.data_notice_version`. Existing used invites are counted as one use.
- Admin CLI: `pnpm admin signup-code create <CODE> [--cap N] [--days N] [--by LABEL]`, `list`, `off <CODE>`, `off --all`.
- Web: the sign-up tab is now "注册", the field "注册码", plus the notice (`app/web/src/pages/DataNotice.tsx`).

## Evidence

`pnpm check` passes (2026-11-11): 162 server tests, 6 of them new (cap reached, concurrent sign-ups never pass the cap, a failed sign-up does not use a place, off and expiry, code format, notice version stored and required). Tried in a phone-size browser against a local server: the form refuses to submit until the box is ticked, then signs up and the code's count goes from 0 to 1. **Not yet run on the pilot host.**

## Validation / Revisit

- After the first post: sign-ups per code, accounts per person (look for farming), cost per account.
- Revisit when the cap is reached, when the 备案 answer is known, or when payment starts.
