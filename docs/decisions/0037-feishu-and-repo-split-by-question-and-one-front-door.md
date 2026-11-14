# ADR 0037 · Feishu and the repository: split by question; the tree is the index

> Language: English. Status: **Accepted** (owner, 2026-11-13 and 2026-11-14). Replaces ADR 0027 §1 to §3. This file states the final design only; how it was reached is in git history and the daily files of 2026-11-13 and 2026-11-14.

中文摘要：飞书和 repo 按「问题」分。飞书内部按 PM 的 6 个问题分区，页面按它回答的问题放好后**永不移动**，没有 Archive；是否在做，看**标题前面的状态**。不写任何索引页或介绍页，人和 agent 都直接按目录树找：Personal Agent → 分区 → 状态 → 页面。你不需要做任何事。

## 1. Split by question

| | Feishu Personal Agent (PM desk) | Repository (engineering desk) |
| --- | --- | --- |
| Question | **Why, and for whom?** | **What exactly, how, and is it proven?** |
| Holds | Strategy and the bet; market and competitors; users and feedback; ideas; growth thinking; business and metrics; reading notes | PRD; ADR; design; experiments; sourced research; plan, status, daily file, evidence; code |
| Main reader | Owner | Agent |

- **Tie-break: would it change when the code changes?** Yes → repo. No → Feishu.
- **One body, one place.** The other side gets one line and a link.
- **The PRD is the border.** It stays in the repo, because the agent builds from it.
- Sourced facts that a decision or the code depends on → `docs/research/`. Notes, impressions and trials → Feishu.
- Competitor files in `docs/research/` and the 小红书 files in `docs/marketing/` stay in the repo; Feishu links to them.
- Nothing about the owner personally goes in the repo (ADR 0020).

## 2. Feishu sections: one per PM question

| Section | Question |
| --- | --- |
| **01 Strategy** | What do we bet on, and why? |
| **02 Market** | What are others doing? |
| **03 Users** | Who is it for, and what hurts? |
| **04 Ideas** | What could we build, and which is worth a try? |
| **05 Growth** | How do people hear of it and start using it? |
| **06 Business & Metrics** | Does it work, and can it pay? |
| **90 Reference** | Learning material, not PM work. |

- **The sections come from what a PM does**, not from the pages that exist. So a missing piece of work shows up as a gap.
- **Standing pages** that every PM set has are created even before they have content, with the status `Empty`: Positioning, Bet log, Trends, Target user, Conversations log, Messaging, Scoreboard, Bet reviews.
- Competitor pages share one outline: Positioning · Use cases · What they built · My trial · What we take from it.
- The Feedback & Competitors Base (ADR 0034) sits in 03 Users.

## 3. A page never moves

- **A page goes in the section whose question it answers, and stays there.** That holds when it is built, replaced or dropped.
- **There is no Archive.** Moving finished pages away breaks rule 1: you look for a strategy page under Strategy, not under Archive.
- A page answering two questions is split, or placed by its main question with a one-line link from the other section.

## 4. Status is in the title

Every page in 01 to 06 has its status as a title prefix, for example `Current · Remember & Remind` or `Built · Goals`.

| Status | Meaning |
| --- | --- |
| `Current` | We act on it, or it is still true and in use. |
| `Thinking` | Not decided. |
| `Empty` | A standing page with nothing in it yet. |
| `Built` | Done; the body of the result is in the repo. |
| `Replaced` | A newer page or document took its place. |
| `Dropped` | Given up. |

- **Why the title:** the status shows in the tree, so it can be seen without opening the page.
- For `Built`, `Replaced` and `Dropped`, the page's first line holds the link: `→ <repo document or replacing page>`.
- The agent renames the page when its status changes. Links use page ids, so they keep working.
- 90 Reference pages carry no status.

## 5. The tree is the index: no landing pages

- **How to find anything:** Personal Agent → section (by its question) → status → page. The owner and the agent read it the same way. The agent lists a section with the wiki nodes API, then opens the page.
- **No page lists other pages.** Any such list falls behind the real tree, and neither the owner nor the agent needs it.
- **A section page holds one line: its question.** The question is part of the design, so it does not go stale.
- **The Personal Agent home holds only the owner's own notes.** It has no index, no current bet and no list of repo documents. The current bet is the `Current` page in 01 Strategy.
- The repo documents the owner should know are listed in the repo itself: `docs/project-map.md` §0.
- Placement rules live in the repo only (this ADR and AGENTS.md). The agent places new pages.

## 6. Not yet applied: the repository

**Known gap, to fix when the repo is next reorganized** (owner, 2026-11-14). On 2026-11-13 historical files were moved into `docs/design/archive/` and `docs/product/archive/`. That breaks rule 3 in the same way the Feishu Archive did. The repo is left as it is for now.

## 7. Build list (Feishu, 2026-11-14)

1. Move every page in 99 Archive back to the section whose question it answers; then remove 99 Archive.
2. Add a status prefix to every page title in 01 to 06.
3. Section pages: one line each, the question (done).
4. Home: remove the current bet, the list of repo documents and the agent's notes; keep the owner's notes.
5. AGENTS.md and `project-map.md` §0 follow this ADR.
