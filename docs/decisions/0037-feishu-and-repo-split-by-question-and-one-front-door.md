# ADR 0037 · Feishu and the repository: split by question; the tree is the index

> Language: English. Status: **Accepted** (owner, 2026-11-13 and 2026-11-14). Replaces ADR 0027 §1 to §3. This file states the final design only; how it was reached is in git history and the daily files of 2026-11-13 and 2026-11-14.

中文摘要：飞书和 repo 按「问题」分。repo 的设计文档也一样：`docs/design/` 分 agent（AI 怎么想和做）、features（学生得到什么）、platform（跑在什么上）三组，每个文档只写现在的设计，所有 tools 在一个 `tools.md`，没有 archive 文件夹（§6）。飞书内部按 PM 的 6 个问题分区，页面按它回答的问题放好后**永不移动**，没有 Archive。只有「可能去做的事」（押注、论点、想法、计划）才有状态，写在**标题后面的括号里**；记录和资料没有状态。不写任何索引页或介绍页，人和 agent 都直接按目录树找：Personal Agent → 分区 → 状态 → 页面。你不需要做任何事。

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

## 4. Status: only on things we might do, after the title

**Only a page that can be done has a status.** Test: does it go from thought, to action, to built or given up? Bets, theses, rules, ideas, plans and strategies do. Standing pages with no content yet do too (`Empty`).

**Records and material have no status.** Competitor notes, trial records, interviews, post results, methods and guides, tables, the Bet log: they are facts, not things to finish. Exception: material that is out of date gets `Replaced` with a link to what replaced it.

**The status goes after the title, in brackets**, for example `Goals（Built）` or `Remember & Remind（Current）`. The topic is the strong search key; the status is a weak one, so it must not come first.

| Status | Meaning |
| --- | --- |
| `Current` | We act on it now. |
| `Thinking` | Not decided. |
| `Empty` | A standing page with nothing in it yet. |
| `Built` | Done; the body of the result is in the repo. |
| `Replaced` | A newer page or document took its place. |
| `Dropped` | Given up. |

- Sub-pages of a page with a status carry none; they follow their parent.
- For `Built`, `Replaced` and `Dropped`, the page's first line holds the link: `→ <repo document or replacing page>`.
- The agent renames the page when its status changes. Links use page ids, so they keep working.

## 5. The tree is the index: no landing pages

- **How to find anything:** Personal Agent → section (by its question) → page; the status, where there is one, sits after the title. The owner and the agent read it the same way. The agent lists a section with the wiki nodes API, then opens the page.
- **No page lists other pages.** Any such list falls behind the real tree, and neither the owner nor the agent needs it.
- **A section page holds one line: its question.** The question is part of the design, so it does not go stale.
- **The Personal Agent home holds only the owner's own notes.** It has no index, no current bet and no list of repo documents. The current bet is the `Current` page in 01 Strategy.
- The repo documents the owner should know are listed in the repo itself: `docs/project-map.md` §0.
- Placement rules live in the repo only (this ADR and AGENTS.md). The agent places new pages.

## 6. The repository: design documents by concept, current state only

Same idea as Feishu: **a document is named after the concept the reader has in mind, and says how it works now.** This is how AI product documentation is divided (OpenAI Agents SDK, Claude Agent SDK: one page per concept such as tools, memory, guardrails).

### 6.1 Three groups in `docs/design/`, one question each

| Folder | Question | Documents |
| --- | --- | --- |
| `design/agent/` | **How does the AI think and act?** | `loop.md` (how one message becomes steps) · `tools.md` (every tool) · `prompts.md` (what the model is told and what context it gets) · `memory.md` (what it remembers about a student) · `models.md` (which model for what, cost, usage limits) · `guardrails.md` (what the model cannot do; confirms; the gate) · `evals.md` (how answer quality is measured) |
| `design/features/` | **What does the student get?** | `chat.md` · `items.md` (events and tasks: fields, states) · `notifications.md` · `goals.md` · `libraries.md` · `wechat.md` · `sign-up-and-limits.md` · `ui.md` (layout) |
| `design/platform/` | **What does it run on?** | `architecture.md` (the modules, where the code is) · `data.md` (tables, RLS) · `security.md` · `deployment.md` |

- `docs/design/README.md` holds one line per folder: its question. No list of files (§5: the tree is the index).
- The other folders keep their names and jobs: `product/` (what we promise), `decisions/` (why), `experiments/`, `research/`, `delivery/` (plan, status, evidence).

### 6.2 A design document states the current design only

- No rounds, no "added on owner question", no build notes, no build order. How it was reached is in the ADR and the daily file.
- **A proposed change** is one section at the top, `Proposed change (date)`, with its build list. When it is built, the body is rewritten and the section is deleted; the reason goes to an ADR.
- Where the rest goes: reasons and rejected options → ADR. Acceptance criteria and test results → `delivery/`. Build order and status → `implementation-plan.md`.

### 6.3 One outline for every design document

1. 中文摘要 (1 to 3 sentences).
2. **Status line**: Designed / Built / On the host / Tested by the owner, with the date.
3. **What the student sees** (in `agent/` and `platform/`: what it does, in plain words).
4. **How it works**.
5. **Rules and limits**.
6. **Where the code is** (file paths).
7. **Open questions**.

Target length: under 150 lines. A longer one is split.

### 6.4 `tools.md`: every tool in one table

One row per tool, the same columns for all: what it does, when the model calls it, what it reads or writes, whether the student confirms, limit, decision. Below the table: the rules all tools share. **A test in `pnpm check` fails when a tool exists in the code but not in `tools.md`, or the reverse.**

### 6.5 No archive folders

`docs/design/archive/` and `docs/product/archive/` are removed (§3). Each file goes to the folder whose question it answers and starts with `Status: Replaced → <link>`. A link check in `pnpm check` keeps links between documents working.

## 7. Build list (2026-11-14)

1. Move every page in 99 Archive back to the section whose question it answers; then remove 99 Archive.
2. Add the status after the title of every page that can be done (§4); none on records and material.
3. Section pages: one line each, the question (done).
4. Home: remove the current bet, the list of repo documents and the agent's notes; keep the owner's notes.
5. AGENTS.md and `project-map.md` §0 follow this ADR.
6. Repository (§6): write the three design folders from today's files; move the archive files out; add the tools and link checks to `pnpm check`; update the folder READMEs.
