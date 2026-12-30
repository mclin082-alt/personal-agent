---
name: day-month-plan
description: 日计划、日复盘、月计划 — what to read and where to write when planning or reviewing the owner's day or month in Feishu 调度室. Use when the owner asks to plan today or tomorrow, write a day's Review, or plan or review a month. Not for a weekly review (use weekly-review), and not for an open question about direction or what to do with their time.
---

# Planning and reviewing a day or a month

`python3 .claude/skills/chendian/feishu.py plan [date]` finds the month card and the week's Daily page by date; `find <words> --planning` searches 调度室. The month card also holds this reading order (owner, 2026-12-19; no separate index).

## What to read, in order

- **Day:** the month card (the direction card), then this week's Daily page (Plan, Log and Review of every earlier day), then this month's earlier week Reviews, then the rules on the Methodology home page (rules only, not the case pages; name at most one rule the day's plan breaks).
- **Month:** plan down from the Roadmap (https://jcn6q1v5652h.feishu.cn/wiki/DkLuwW0fwiA2VGkW2j7czhuknah), and prune the Methodology rules (merge those unused for a month, rewrite those that got new cases).

Methodology: the owner's reusable methods, a map of six moments and their rules on one home page, the old pages linked as cases. https://jcn6q1v5652h.feishu.cn/wiki/ED7Fwd0sgi9qf5kasIXcACZmnVh

## Where things sit

- The month card holds direction, rules and how-to.
- From W2 of December a week's Daily page is titled by its dates only ("Dec 21 ~ 27, 2026") and sits under the month card, with at most three lines for the week on top (numbers, do, don't) and its Review as a child page.

## Writing

Only after a yes (AGENTS.md, "Read-only while discussing"). Then working rules go into the month card next to the line they belong to; the day's 补充 and Review, and the next day's Plan, go into the week's Daily page. The layout of a day's Review is in [the daily README](../../../docs/delivery/daily/README.md#end-of-day-review). Keep the owner's own text and say what changed.
