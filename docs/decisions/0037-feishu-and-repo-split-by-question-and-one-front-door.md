# ADR 0037 · Feishu and the repository: split by question, not by status; one front door for the owner

> Language: English.

中文摘要（已接受）：现在的规则按「定没定」分（没定放飞书，定了搬进 repo），所以同一件事两边都有，你记不住哪边放了什么。建议改成按「问题」分：**为什么做、给谁做 → 飞书（PM）；具体做什么、怎么做、做成没有 → repo（工程师）**，一件事永远只在一边。再加一个入口页，列出你必须知道的约 15 个标题。需要你回答文末 4 个问题，说 yes 后我才动飞书和 repo。

Date: 2026-11-13. **Amended 2026-11-14:** §5 and §6 below (§6 replaces §3 and §5 rule 1); replaces the Feishu section list of ADR 0027 §3. Status: **Accepted** (owner: "行, 做吧", 2026-11-13; all four recommendations taken: split as in §1, 小红书 files stay in the repo, competitor research stays in `research/`, the list of 8 repo titles as in §3). If accepted it replaces the content test of [ADR 0027](0027-feishu-and-repo-what-and-structure.md) §1 and §2; the three homes of [ADR 0020](0020-three-homes-feishu-planning-feishu-pa-repo.md) and the feedback tables of [ADR 0034](0034-feedback-and-competitors-in-feishu.md) stay.

## Context

Owner, 2026-11-13: "I cannot say what Feishu holds and what the repo holds. I should know at least every Feishu title and the repo documents I need, such as design. Some things seem to be in both."

Checked the same evening: Feishu Personal Agent has **67 pages**; `docs/` has **141 Markdown files** (36 ADRs, 12 design files).

**Finding 1: the rule itself makes every topic live in both places.** ADR 0027 splits by status: thinking → Feishu, decided → repo. So a topic starts in Feishu and its body moves when decided. Examples today:

| Topic | In Feishu | In the repo |
| --- | --- | --- |
| Current bet (remember and remind) | "Remember & Remind", "Hypothesis: forgetting…", body of "04 Direction & Business" | AGENTS.md paragraph, ADR 0035, RM01 |
| Goals | "Goals" | ADR 0024, `design/goals.md` |
| Agent runtime | "Agent runtime: shared brain…" (also restates build progress) | ADR 0028, `design/agent-runtime.md`, research |
| 小红书 growth | "Growth: 小红书…", "小红书第 1 帖…" | `docs/marketing/xiaohongshu/` |
| Muse and competitors | 01 section, about 20 pages | 5 files in `research/`, `product/muse-standard.md` |

**Finding 2: neither place shows what is live.**

- Feishu "04 Direction & Business" has 24 pages in one flat list: the current bet, a stopped bet, theses, ideas and settled pages side by side.
- The Feishu home lists a section "03 Ideas & Parking Lot" that does not exist, and its project card still says "job-search showcase, packaging only".
- `docs/design/` has 12 files; 4 are historical and 1 is paused. `project-map.md` was last rewritten on 2026-11-03.

## Standard practice (what large companies do)

- **Split by audience and kind of document, not by status.** Product documents (market, users, strategy, roadmap) live in the wiki or doc tool and belong to the PM. Engineering documents (ADR, design, runbook, test evidence) live next to the code and change in the same commit ("docs as code"). ByteDance does this with Feishu and the code repo; Google with Docs and the repo.
- **A document does not move when it is decided.** It gets a status at the top (Draft / Current / Replaced) and stays.
- **One front door per project**: a short landing page that lists only the live documents. Everything else is archive. Nobody is expected to know the archive.
- **One document crosses the border: the PRD.** It is the PM's order to engineering.

The owner's first idea (Feishu = PM, repo = software engineer) is the standard one. ADR 0027 moved away from it.

## Decision (proposed)

### 1. Split by question

| | Feishu Personal Agent (PM desk) | Repository (engineering desk) |
| --- | --- | --- |
| Question | **Why, and for whom?** | **What exactly, how, and is it proven?** |
| Holds | Market and competitors; users and feedback; direction, the bet, business model; growth and marketing thinking; ideas; reading notes | PRD; ADR; design; experiments; research the code depends on; plan, status, daily file, evidence; code |
| Decisions | Direction decisions **stay here**, marked `Status: Current` | Build decisions (ADR) |
| Main reader | Owner | Agent; the owner reads a short list (§3) |

- **Tie-break test: would it change when the code changes?** Yes → repo. No → Feishu.
- **A topic never moves.** No more "已沉淀 →" transfers of a body. When an idea is built, its Feishu page gets one line `Built → <repo link>` and stays where it is.
- **The PRD is the border.** It stays in the repo because the agent builds from it; Feishu links to it.
- Unchanged: one body, one place, the other side one line and a link; no repo status restated in Feishu; nothing about the owner in the repo.

### 2. Every page carries one of four statuses in its first line

`Current` (we act on it) · `Thinking` (not decided) · `Built → link` · `Replaced / Dropped → link`. Only `Current` and `Thinking` pages stay in sections 01 to 05; the rest go to 99 Archive.

### 3. One front door: the Feishu Personal Agent home

The home page becomes the owner's index, about one screen, kept by the agent at every wrap-up:

1. The current bet, one line, with its judgement date.
2. **Feishu, live pages** (target: 10 or fewer titles).
3. **Repo, what the owner should know** (8 titles, each with one line and the full link):
   - PRD v0.2: what we promise to build
   - Implementation plan: Now / Next / Later and task status
   - Today's daily file: what happened and why
   - Stage 1 architecture: how the system is built (5 diagrams)
   - Notifications design: the feature of the current bet
   - Agent runtime design
   - Web UI design (with Goals and Artifacts as its two small companions)
   - ADR list: every decision and its reason
4. One line: everything else is archive or the agent's working files; the owner does not need to know it.

The old essay on the home page (agent history, watch list) moves to a page under 01.

### 4. Tidy both sides so the folders match the index

**Feishu**

- Create the missing `03 Ideas & Parking Lot`; move the idea list, "首次端到端使用之后的待办想法", "Busy people…", "one principle, two layers" there.
- `04 Direction & Business` keeps: Remember & Remind (Current), the four thesis pages, Business Model, Growth. The stopped bet, the adopted hypothesis page, Goals, Agent runtime, Opportunity Assessment, Product Scope, 用户需求决定产品, 中国版 Muse 有多远, Wechat as Chat Interface → 99 Archive with a status line.
- Fix the project card.

**Repository**

- `docs/design/archive/`: move `system-architecture.md`, `technical-design.md`, `open-source-reuse-plan.md`, `task-contract.md`. `design/README.md` lists the live files first, one line each.
- `docs/product/archive/`: move PRD v0.1, C01 milestone, the Strategy Brief, `discovery/`.
- Rewrite `project-map.md` in English as the repo's own short index (same 8 titles first, history below).
- AGENTS.md: replace the "decided → repo" test with §1 to §3.

## Alternatives

- **Keep ADR 0027 and only add an index.** The index would help, but topics would keep moving and the two sides would drift again.
- **Everything in the repo.** One place, but the owner thinks and collects in Feishu, and undecided notes would sit beside rules the agent follows.
- **Everything in Feishu, PRD and design included** (the pure big-company layout). The agent builds from PRD, ADR and design and must change them in the same commit as the code; two systems for that would drift.

## Consequences

- Gain: one question decides the home; the owner needs to know about 18 titles, not 200.
- Cost: about 15 Feishu page moves and 8 repo file moves with link fixes; one extra wrap-up duty for the agent (keep the home page true).
- Decided direction now lives in Feishu, so the agent must read the home page and the current bet at session start (it already reads the bet page).

## Open questions for the owner

1. **Is the split in §1 right?** (Recommended: yes.)
2. **小红书 posts** are in the repo (`docs/marketing/xiaohongshu/`). By the new rule marketing belongs to Feishu. Recommended: keep the files in the repo, because the images are made by scripts from the running app, and link them from the Growth page.
3. **Competitor research in `research/`** (5 files): keep in the repo as sourced facts that ADRs cite (recommended), or move to Feishu 01?
4. **Is the list of 8 repo titles in §3 the right list?** Add or remove any.

## Build list (after the owner says yes)

1. Feishu: rewrite the home page (§3); create 03; move about 15 pages; add status lines; fix the project card.
2. Repo: `git mv` the 4 design and 4 product items into `archive/`; fix links (`grep` for the old paths); rewrite `design/README.md`, `product/README.md`, `project-map.md`.
3. AGENTS.md: new test, statuses, home-page duty at wrap-up; mark ADR 0027 §1 and §2 as replaced; add this ADR to `decisions/README.md` and the plan register.
4. Check: `pnpm check`; a link check over `docs/`; read the Feishu tree back and compare it with the home page.

## Applied on 2026-11-13

All build-list items done except `pnpm check` (dependencies not installed in this environment; documents only; a link check over `docs/` found no new broken links). Differences from §4: the old home-page essay stays at the bottom of the Feishu home instead of moving to 01; the project card is kept as the owner wrote it, under a note. Status lines on pages in 01, 02 and 05 are added when each is next edited.

## Validation / Revisit

One week after it is applied, the owner names from memory where five random topics live. Fewer than four right → revisit.

## 5. Amendment 2026-11-14: inside Feishu, one section per PM job

中文摘要（已接受）：飞书内部按「PM 的 6 项职责」分区，每个分区回答一个问题、有固定页面；没写的固定页面也先建，标 `Status: Empty`，缺什么一眼能看到。旧的 01–05 分区改名、页面挪位，内容一字不改。你要做的：看一眼新首页，以后加页面按分区页上写的问题放。

Owner, 2026-11-14 (accepted: "先把这次的设计补充到 ADR 0037，然后动飞书"; the three open questions were taken as recommended).

### Context

- §1 to §3 settled Feishu versus repo. **Inside Feishu the sections still gave no guidance.** Owner: "the second-level titles do nothing; only a keyword such as Users helps."
- The owner's pages are not complete, so the structure must come from **what a PM is supposed to do**, not from the pages that happen to exist. A missing page should show up as a gap.

Read on 2026-11-14 (67 pages):

- The User Feedback table sat under 01 Market, not 02 Users.
- "小红书第 1 帖" (post results) sat under 02 Users; its own first line says to split it.
- 04 Direction & Business held the bet, four theses, business model and growth in one flat list; its section page held an essay.
- A competitor teardown ("Set Alarm( Today") sat under 05 Tech Reading.
- Section pages still quoted the replaced ADR 0027 rule.

### Standard practice

A PM's work is one chain: **set direction → know the market → know the users → choose what to try → get users → check that it works and pays.** Product teams' wikis are usually sectioned this way (strategy, market, users, discovery and ideas, go-to-market, metrics), with the PRD and specs handed to engineering. Each section answers one question, so "where does this go?" is answered by "which question does it answer?".

### Decision

| Section | Question it answers | Standing pages | Not here |
| --- | --- | --- | --- |
| **01 Strategy** | What do we bet on, and why? | Positioning · Current bet (Remember & Remind) · Theses and principles (the thesis pages, Direction, 10× rule) · Bet log | Features → repo PRD |
| **02 Market** | What are others doing? | Landscape · one page per competitor · Competitor Features table (link) · Trends | Our users' feedback → 03 |
| **03 Users** | Who is it for, and what hurts? | Target user · Problems & use cases · Conversations log · User Feedback table (Base lives here) · How to find users | Post data → 05 |
| **04 Ideas** | What could we build, and which is worth a try? | Idea list · one page per big idea; this section page is the parking lot | Decided items → repo PRD / ADR |
| **05 Growth** | How do people hear of it and start? | Channel strategy · Messaging · Post results | Post files and images → repo `docs/marketing/` |
| **06 Business & Metrics** | Does it work, and can it pay? | Business model · Scoreboard · Bet reviews | Task progress → repo plan |
| **90 Reference** | Learning material, not PM work | Architecture reading · Model selection | Our own design → repo |
| **99 Archive** | Built, replaced or dropped | (unchanged) | |

Rules:

1. **A section page is a table of contents only:** its question, what goes in, what does not, and the list of standing pages. No essays.
2. **Standing pages exist even when empty**, with the first line `Status: Empty`. The gap is visible; the structure does not depend on what has been written.
3. **Competitor pages share one outline:** Positioning · Use cases · What they built · My trial · What we take from it. Applied when a page is next edited.
4. Page status lines (§2) are unchanged. A page answering two questions is split, or placed by its main question with a one-line link from the other.
5. Metrics and Business share one section while each is small; split when either passes about five pages.

### Page map

| Existing page | New place |
| --- | --- |
| Remember & Remind; Win by getting things done; Personal means said once…; GUI where allowed…; the 04 section-page essay (Direction) and the 10× rule, each made its own page | 01 Strategy |
| Product Landscape and the competitor pages under it; Set Alarm( Today; Market ceiling and paths to scale | 02 Market |
| Use Cases; Use Cases Research; 找用户; 回复 guide; Feedback & Competitors Base and its guide | 03 Users |
| The four pages of 03 Ideas | 04 Ideas |
| Growth: 小红书; 小红书第 1 帖 | 05 Growth |
| Business Model & Monetization | 06 Business & Metrics |
| The rest of 05 Tech Reading | 90 Reference |

Content of every moved page is unchanged. Not moved: the career reflection at the top of the "Today" competitor page is the owner's personal content; it moves to Planning only if the owner says so.

### Gaps a standard PM set has and Feishu did not

Created as `Status: Empty` pages: Positioning, Bet log, Trends, Target user, Conversations log, Messaging, Scoreboard, Bet reviews. Only Feishu was checked for these; some may already be partly covered in the repo PRD.

### Build list

1. Feishu: rename 04 → 01 Strategy, 01 → 02 Market, 02 → 03 Users, 03 → 04 Ideas, 05 → 90 Reference; create 05 Growth and 06 Business & Metrics; reorder the sections.
2. Move the 04 section-page essay and the 10× rule into their own pages under 01; rewrite every section page as a table of contents.
3. Move pages per the page map; create the empty standing pages.
4. Rewrite the "live pages" part of the Feishu home; leave the rest of the home as written.
5. Repo: AGENTS.md structure paragraph; mark ADR 0027 §3 as replaced; today's daily file.


### Applied on 2026-11-14

All five build-list items done. The Feishu tree was read back and matches the page map. Details:

- Sections renamed and reordered: 01 Strategy, 02 Market, 03 Users, 04 Ideas, 05 Growth (new), 06 Business & Metrics (new), 90 Reference, 99 Archive.
- The essay on the old 04 section page became "Direction: where the value lives, now and later"; the 10× rule became "Rule: 10× better, or don't build it". Both under 01, text unchanged.
- Eight standing pages created. Seven are `Status: Empty`. "Bet log" was seeded with the two bets already recorded in AGENTS.md.
- The Feishu home: only the summary and part 2 (Feishu) were replaced; part 1, part 3 and the older content below are as written. The link to "00 Repo" was dropped: that page no longer resolves.
- Not done, left to the owner: the career reflection at the top of the "Today" page; "Busy people" has two status lines that disagree (Thinking, and replaced by Remember & Remind); "小红书第 1 帖" is not yet split into the user part (03) and the post data (05).
- `pnpm check` not run (documents only).

## 6. Amendment 2026-11-14 (later): the tree is the index; no landing pages

中文摘要（已接受）：飞书左边的目录树就是索引，人和 agent 都按「Personal Agent → 分区 → 页面」直接找，不看介绍页。所以分区页只留一行问题（例如 What do we bet on, and why?），其余全删；首页只留当前押注和 repo 的 8 篇文档。你不需要做任何事。

Owner, 2026-11-14: "I think of the topic, jump to Users, then to the page. I never read the landing page. It lags behind; the tree is always current." Asked whether the landing pages were for the agent: they were not needed by the agent either, which reads the tree through the API. Owner: delete them; keep the one-line question, because it is part of the design and does not go stale.

### How to read Feishu (owner and agent)

1. **Topic → section → page.** Open Personal Agent, pick the section by its question (Users, Market…), open the page. The sidebar tree is the index.
2. **The agent reads the same way:** list the section's children with the wiki nodes API, then read the page it needs. It does not rely on any page that lists other pages.
3. **Placement rules live in the repo only** (§5 table, AGENTS.md). The agent places new pages; the owner does not need them on Feishu.

### What changes

- **Section pages hold one line: their question.** No lists, links, rules or essays. The question never goes stale because it is the design, not a copy of the content.
- **The Feishu home holds only what the tree cannot show:** the current bet in one line with its judgement date, and the 8 repo documents with their links (the repo is not in the Feishu tree). No list of Feishu pages, no rule paragraph, no summary. The owner's older notes below it stay as written.
- **Replaces** §3 item 2 (live Feishu pages on the home) and §5 rule 1 (section page as a table of contents).
- **The agent's wrap-up duty shrinks:** update the home only when the bet or one of the 8 repo documents changes. Moving or adding a Feishu page needs no index update.
- Unchanged: the sections of §5, status lines, `Status: Empty` standing pages (they show gaps in the tree itself).

### Build list

1. Feishu: clear each of the 8 section pages to its one question line.
2. Feishu home: remove the summary, the rule paragraph and part 2; keep the current bet and the 8 repo documents; keep the older notes.
3. Repo: AGENTS.md (front door, structure, how to list a section); `project-map.md` §0 note; today's daily file.


### Applied (§6) on 2026-11-14

Done: the 8 section pages hold only their question; the home holds the current bet and the 8 repo documents, then the owner's older notes as written. `pnpm check` not run (documents only).
