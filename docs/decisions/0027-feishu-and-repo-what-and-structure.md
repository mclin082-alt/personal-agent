> **Update 2026-11-13:** §1 (content test) and §2 (bodies move when decided) are replaced by [ADR 0037](0037-feishu-and-repo-split-by-question-and-one-front-door.md). §3 to §6 (Feishu structure, tables, moves) stay.
> **Update 2026-11-14:** the section list of §3 is replaced by [ADR 0037 §2](0037-feishu-and-repo-split-by-question-and-one-front-door.md) (one section per PM job).

# ADR 0027 · Feishu and the repository: what each holds, and how each is organized

> Language: English.

> **Amended by [ADR 0034](0034-feedback-and-competitors-in-feishu.md) (2026-11-12):** feedback and competitor features live in the Feishu Base "Feedback & Competitors"; the `user feedback` table is retired.

Date: 2026-11-10 (working day 11-09). Status: **Accepted** (owner, 2026-11-10: "good job, do it"; section names in native English). Applied the same night, page moves included. Would amend [ADR 0020](0020-three-homes-feishu-planning-feishu-pa-repo.md) for the Personal Agent part; replaces the rejected [ADR 0026](0026-feishu-repo-one-writer-per-fact.md).

**中文摘要：** 两边都是 agent 写，你检查（飞书看得多，偶尔自己加研究）。所以只划 **what** 和 **structure**：**飞书 = 还没定的（想法、竞品、用户、对外、学习）；repo = 定了的和做出来的（决定、设计、实验、状态、证据、代码）。** 同一件事只在一边写正文，另一边一句摘要 + 链接。飞书 Personal Agent 现在 49 页平铺混放，提议整理成 **6 个分区**；repo 结构基本不动。**已采用并完成（2026-11-10）**：飞书已按 7 个分区整理好，规则写进了 AGENTS.md 和飞书首页。只剩你处理 "Some" 页（先换瑞幸 token，再删页）。

## Context

The owner's correction on ADR 0026 (2026-11-10): **the agent writes both places; the owner checks**, mostly in Feishu, and sometimes adds research there. There is no "who writes" problem. The questions are **what** each place holds and **how each is organized**. Slow updates do not matter if it is clear where a thing is.

A full read on 2026-11-09 night:

- **Feishu Personal Agent** (wiki "the road to freedom" → Personal Agent): 49 pages, mostly flat or nested by the date they were written, not by kind. Mixed together: competitor notes, user and product experience logs, a career page, a job posting, two "settled" plans still looking current (Discovery Brief V0.1, Task Catalog V0.1), a parking lot, an idea list, architecture reading, stubs (Roadmap 89 characters, Business Model 113, Persistent Storage 89), and **a page named "Some" that holds what looks like a Luckin MCP token** (open since ADR 0020).
- **Feishu Base** (the owner's outreach Base): tables `对外联系` (11 rows) and `user feedback` (1 row).
- **Repository:** six doc directories with clear jobs (product, decisions, design, experiments, research, delivery) plus code. Structure works; the problem is that some things exist in both places with no marked direction.

Things that exist on both sides today:

| Thing | Feishu | Repository | Problem |
| --- | --- | --- | --- |
| Discovery Brief | V0.1 full text | `product/discovery/product-discovery-brief-v0.1.pdf` | Same text twice; PRD v0.2 superseded both |
| Task Catalog | V0.1 | `product/discovery/task-catalog-v0.2.md` | Two versions; Feishu looks current |
| "system-architecture" | Reading list of other teams' articles | `design/system-architecture.md` (our earlier design) | Same name, different things |
| Muse and competitors | Notes and experience logs | `research/meta-muse-architecture.md`, `reference-products.md`, `personal-agent-landscape-2026-11.md` (sourced, cited by ADRs) | No links between them |
| Goals | Idea page "Goals" and item 1 of the idea list | ADR 0024, `design/goals.md`, shipped 11-09 | Feishu not marked settled |
| Luckin ordering | "形态 & 技术方案 设想", "Cloud + runtime 试验" | R01, LK01, `research/luckin-integration.md` | Feishu not marked settled |
| Feedback | `user feedback` table (1 row) | backlog B01 to B09 | Raw feedback and accepted work mixed |
| Project status | Project card on the PA home page | implementation-plan | Card restates status and is out of date |

## Decision (proposed)

### 1. What each place holds

**Test: is it decided, built or proven? → repository. Still being thought about, observed or collected? → Feishu.**

| Feishu Personal Agent holds | The repository holds |
| --- | --- |
| Market and competitors: what others do, the owner's impressions and trials | Product: vision, Muse standard, PRD (what we commit to build) |
| Users: interviews, product trials, use-case thinking, raw feedback, outreach | Decisions (ADR): what was chosen and why |
| Ideas and parking lot (status: 待验证 / 已沉淀 → / 放弃) | Design: how it is built |
| Direction and business thinking not yet decided | Experiments: hypothesis, tries, results |
| Learning: architecture reading lists, other teams' articles | Research: **sourced facts that a decision or the code depends on** (prices, interfaces, rules) |
| Project card and a map of the repository (links only) | Delivery: plan and status, daily log, acceptance, evidence; code |

Things about the owner (career, job postings, money, time) are neither: they go to Feishu Planning or the owner's career pages (ADR 0020 rule 1, unchanged).

### 2. One body, one place; the other side gets one line and a link

- When something is **decided**, its body lives in the repo. The Feishu page keeps its content as history and gets a first line: `状态：已沉淀 → <repo link>（日期）`.
- Feishu thinking is never copied into the repo. A repo document that used it links to the Feishu page as background.
- Repo status is never restated in Feishu. The project card says one line and links to the plan.
- Research splits by purpose: a fact the repo relies on lives in `research/` with sources; notes, impressions and trials live in Feishu. Each side links the other once, at the top.
- Feedback: the raw item lives in `user feedback`; if it becomes work it gets a B-ID in the repo backlog, and the table row gets the B-ID.

### 3. Feishu Personal Agent: structure

```text
Personal Agent  (home: project card, map of this space, links to the two tables)
├── 00 Repo       one page of links with one Chinese line each: current plan, latest daily file,
│                      ADR list, acceptance records, how to open the app. Links, no restated status.
├── 01 Market & Competitors       Product Landscape, Muse (+ its sub-pages), Dots, Instinct, Cue, Today
│                      (trials and team interview), China players, 非独立 app 类, WeChat as interface
├── 02 Users            Use Cases, Use Cases Research, 学生场景; links to 对外联系 and user feedback
├── 03 Ideas & Parking Lot     idea list (学生版), Goals idea, 停车场; every item carries a status
├── 04 Direction & Business       Opportunity Assessment (+ thinking), Product Scope, 中国版 Muse 有多远,
│                      用户需求决定产品 (+ ❌ page), Business Model, Why mini Muse
├── 05 Tech Reading         Architecture Reading List (renamed from "system-architecture"), 3 level version, VM per user,
│                      Persistent Storage, Set Alarm (Today), Model Selection
└── 99 Archive            Discovery Brief V0.1, Task Catalog V0.1 (→ PRD v0.2), 形态 & 技术方案 设想,
                       Cloud + runtime 试验 (→ R01 / LK01), Aha Moment, Roadmap stub
```

Rules for the space: a new page goes into one of 01 to 05; a page that is settled or replaced moves to 99 with its status line; nothing is deleted except credentials.

### 4. The two tables

| Table | Holds | Change |
| --- | --- | --- |
| `对外联系` | Who, channel, why, status, drafts, their opinion | None; never copied into the repo (other people's data) |
| `user feedback` | One row per raw item: 问题, 来源, 卡主路径吗, 结论, 原因 | Add `Repo` (B-ID) and `日期`; backfill B01 to B09 as rows with source "owner, 11-09 acceptance" |

Both stay in the owner's Base; the Personal Agent home links them.

### 5. Moves in Feishu (on the owner's yes)

| Page | Goes to | Why |
| --- | --- | --- |
| "Some" | **Rotate the Luckin token, then delete the page** | Looks like a credential |
| Positioning & Exit · Dual Track | Owner's Direction / career pages | About the owner, not the product |
| Today 岗位 | Owner's job-search pages | A job posting |
| 软件产品开发流程 | Learn · meta, or 05 | Method, not this product |
| Everything else | Section in §3 | Kind, not date |
| Project card | Keep 4 lines: 状态, 出口, 下一步 → repo plan link, 预算 → this week's page link | Today it restates a freeze that ended 11-08 |

### 6. Repository: structure (small changes only)

The six directories stay. Changes:

- `docs/product/discovery/` and the Strategy Brief: add a status line "historical input, superseded by PRD v0.2 / ADR 0009 to 0011; thinking lives in Feishu" (files stay).
- `research/meta-muse-architecture.md`, `reference-products.md`, `personal-agent-landscape-2026-11.md`: one top line linking Feishu "01 Market & Competitors".
- `project-map.md` stays the single map of the repository; Feishu "00 Repo" is its one-screen Chinese summary.
- AGENTS.md: replace the content test with §1 and §2 of this ADR when accepted.

## Applied on 2026-11-10

| Item | Result |
| --- | --- |
| Seven section pages under Personal Agent, each saying what goes there, with the rule and repo links | Done |
| Personal Agent home: project card (status and plan now link to the repo) and a space map with the rule | Done |
| Status line at the top of settled pages: Discovery Brief, Task Catalog V0.1, 形态 & 技术方案 设想, Cloud + runtime 试验, Goals, idea list, Roadmap, Aha Moment; Architecture Reading List renamed with a note | Done |
| `user feedback`: fields `Repo` and `日期`; B01 to B09 backfilled | Done |
| Page moves | **Done** (2026-11-10 00:45): after the owner made `claude-lark` an administrator of the space, all 19 moves passed; the career page, the job posting and the process page left the product space |
| "Some" (looks like a Luckin token) | Left in place: the owner rotates the token at Luckin, then deletes the page |

## Alternatives

- **ADR 0026 (one writer per fact, hand-offs, standing permissions).** Rejected by the owner: the agent writes both places; the problem is what and structure.
- **Move all product thinking into the repo.** The owner checks in Feishu and adds research there; the repo would fill with undecided notes the agent must not treat as rules.
- **Mirror the repo into Feishu.** Two bodies again.
- **Leave Feishu flat and rely on search.** The owner cannot see what exists or what is settled.

## Consequences

- The owner opens Feishu Personal Agent and sees six sections, what is settled (99 with arrows) and one page of repo links.
- The agent knows where every new thing goes before writing it.
- Cost: one pass of moving about 45 pages and adding status lines (about 1 hour of agent work, through the API), two table fields, a few repo status lines.

## Validation / Revisit

At the next weekly review: can the owner find any given item (a competitor note, an idea's status, a decision) in under a minute from the Personal Agent home? Revisit at the 12/6 review.
