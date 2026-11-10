# ADR 0030 · Reset cards handed out by the owner, and a public contact line

> Language: English.

Date: 2026-11-11. Status: **Accepted** (owner decision 2026-11-10 on the 小红书 growth route; built 2026-11-11).
Related: Feishu decision page "Growth: 小红书 marketing, not one-by-one outreach" (https://jcn6q1v5652h.feishu.cn/wiki/HszLwgFJJiMcfSkcQkIcphsLnne); [ADR 0029](0029-public-signup-code-with-cap.md) (sign-up code); [ADR 0014](0014-model-usage-limits.md) and [ADR 0022](0022-token-based-usage-limits.md) (limits).

## Decision

**中文摘要：** 学生用完当天或本周的额度后，你在小红书群里给他「重置卡」：在服务器上运行 `pnpm admin reset-card <手机号或邮箱>`，他的今日和本周计数从现在重新开始。额度提示里会告诉学生去群里领。登录页和设置页显示你的联系方式（`deploy/.env` 里填 `SUPPORT_CONTACT`）。你要做：填好 `SUPPORT_CONTACT`；有人来领卡就运行那条命令。

1. **A reset card restarts both counters** (today and this week) for one account from the moment it is given. Earlier messages stay recorded for cost; they just stop counting against the limit.
2. **Only the owner gives cards,** by hand, with `pnpm admin reset-card <phone-or-email>`. There is no self-service and no code for students to redeem: the point is that they come to the group.
3. **Cards given are counted per account** (`pnpm admin usage`, column `reset_cards`), so the owner can see who has had one or two and is a candidate for payment later.
4. **The limit message points to the group:** "想马上继续用，可以在小红书群里领一张重置卡。"
5. **A public contact line,** set in `SUPPORT_CONTACT` (for example "小红书 @name（私信）"), is shown on the login page (forgotten password), in the data notice (deletion) and in Settings, Help. Empty means generic wording ("联系我们", "在小红书群里联系我们").
6. **Limits stay in messages for the launch** (15 a day, 50 a week, ADR 0014). The token allowance of ADR 0022 is still to be built; the reset card works the same way with either.

## Context

The 小红书 route gives every account a free allowance and hands out more use in the group, so the group becomes the place where people talk and give feedback. Strangers also need a way to reach the owner for password resets and deletion requests, which ADR 0013 and the data notice (ADR 0029) leave to the owner by hand.

## Alternatives

- **Redeemable reset codes posted in the group.** Less work for the owner, but codes get shared outside the group and the group loses its reason. Possible later if handing out cards by hand takes too long.
- **Raise the limits instead.** Simpler, but nothing brings people to the group, and cost is less bounded.
- **Build the token allowance first (ADR 0022).** Not needed to launch; the message limits already work.

## Consequences

- The owner must run a command for each card; a phone-friendly admin page may be needed if cards become frequent.
- A student can reach the per-account limit quickly; the 100-account cap and the ¥3,000 monthly breaker still bound total cost.
- Migration 0009 adds `users.usage_reset_at` and `users.usage_resets_granted`.

## Evidence

`pnpm check` passes (2026-11-11): 163 server tests; the new test shows a card resets the counters for that student only, a message after the card is understood, and the usage report counts the card. Tried the CLI against a local database. **Not run on the pilot host.**
