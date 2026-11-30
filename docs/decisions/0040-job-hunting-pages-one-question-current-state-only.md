# ADR 0040 · Job hunting pages in Feishu: one question per page, current state only, history in one log

> Language: English.

中文摘要：飞书 job hunting 这一支按「一页只回答一个问题、只写现在」重排。job hunting 页是你的工作台（我现在相信什么、目标是什么）；决策和历史只进「决策记录」一页；投谁、到哪一步用你已有的「目标公司与岗位」表；通用材料一页；每家公司一页（Today 是第一页）；PA 底子一页（PA 是什么、中国规律、方法和测试）。日期只出现在决策记录、表里的下一步和每页顶上的「最后更新」。这是对 ADR 0037 §5「不写工作台页」的修改。**状态：已接受（owner，2026-11-30）。**

Date: 2026-11-30. Status: **Accepted** 2026-11-30 (owner, in conversation: "改"). Amends [ADR 0037](0037-feishu-and-repo-split-by-question-and-one-front-door.md) §5 for the job hunting branch only. Daily record: [2026-11-30](../delivery/daily/2026-11-30.md).

## Context

- **The pages mixed three times in one place: now, before, and next.** Each change of decision was pasted on top as a dated patch. Career bets held the 11-26 reasons, the 11-30 correction and an old queue together; the Today bet page held the owner's beliefs, Today's roles, shared materials, dropped tests and an old timetable. The owner: "看着太糟心了".
- **The job hunting branch grew after ADR 0037** and never got its split by question.
- **ADR 0037 §5 forbids a working page.** On 11-27 the owner found that the documents could not be recalled when thinking, partly because no page says what they believe now; the agent proposed allowing one working page per bet.
- **The target widened on 11-30** from Today only to teams building a China version of Muse, so per-company pages and a shared tracker are now needed.

## Decision

1. **One page answers one question and states the current state only.** When something changes, the line is rewritten. A decision also gets one row in the decision log.
2. **Dates appear in three places only:** the decision log, the next step in the tracker, and a "最后更新" line at the top of each page.
3. **The pages:**

| Page | Question | Written by |
| --- | --- | --- |
| job hunting (working page) | What do I believe now, and what is the target? | Owner |
| 决策记录 (was Career bets) | What was decided before, and why? Newest first, one decision per entry | Agent records, owner decides |
| 目标公司与岗位 (existing Base, linked, not copied) | Whom to apply to, and how far each has got | Both |
| 通用材料 | How far is each piece every team needs? | Owner writes, agent fills facts |
| One page per company (Today first) | How should this team's product win? Outline: their product → my trial → problems and changes → a short roadmap → application | Owner |
| PA 底子 | What is a PA, and how should a China PA work? Holds the method and the test conclusions | Both |

4. **Nothing is deleted when moving.** Each block goes to the page whose question it answers. Content that is no longer acted on (the S1–S4 test set) goes to a child page with status `Dropped`, following ADR 0037 §4.
5. **Scope: the job hunting branch only.** The rest of the tree waits until after 12-03.

## Alternatives

- **Keep the pages and add dated notes.** That is what made them unreadable.
- **One long page for everything.** Short to find, but it again mixes now, before and next.
- **A new tracker table.** The owner already has one (目标公司与岗位); a second would fall behind.

## Evidence

- The three pages as of 2026-11-30 and the owner's reaction in conversation.
- 11-27 note on the Today bet page (part 零, "为什么要有这一块"): documents written by the agent and with no working page are not recalled.

## Consequences

- The owner has one page to open first: job hunting.
- The agent must rewrite lines instead of appending, and must add a decision-log entry for each decision.
- AGENTS.md "Project" points to job hunting for the current state, since 01 Strategy's `Current` page is no longer where the bet lives.

## Validation / Revisit

- After 12-03: does the owner open job hunting first and find what they need? If yes, apply the same rule when tidying the rest of the tree.
