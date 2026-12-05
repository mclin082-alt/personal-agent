# ADR 0047 · The main-work wiki: live work apart from the old system, one front door per project

> Language: English.

中文摘要：「主要工作」这个飞书空间（the road to freedom）现在有 1136 页，最近一个月还在用的大约 150 页，其余约 1000 页是 5 月到 11 月初旧体系（Direction / Sense / Learn / Build / Apply / 待整理）留下的，和正在用的页面并排放在顶层。主线（求职）散在三个分支里：job hunting 在 Personal Agent 下面，简历和「目标公司与岗位」表在 Apply 下面，Roadmap 在 Direction 下面。几个入口页（首页、Apply 项目卡、Personal Agent 根页）写的还是 11 月初甚至 10 月的状态。agent 没有搜索可用（wiki 搜索不接受应用 token），只能把 1136 页整棵树走一遍，约 1100 次请求、5 分钟。改法：顶层只放正在做的项目（每个项目一个入口页，页顶是项目卡）、Roadmap 和一个「旧体系存档」；旧的五个分支整枝搬进存档，不拆不删，用到哪页再搬回现在的位置。求职从 Personal Agent 下面提到顶层，简历和公司表并进来。原「首页」改名「地图」，人和 agent 都先读它：这里有什么、每个入口回答什么问题、怎么找；AGENTS.md 只记地图这一页的 id。agent 这边：飞书工具默认不进存档，加按标题找和最近改动两个命令（是我们脚本里的命令，不需要新的飞书权限）。范围只限 the road to freedom 这一个空间（owner，12-05）。这修改 ADR 0037 §3（没有 Archive）和 §5（没有入口页）。**状态：已接受（owner，12-05：「动手」，当天做，不等 12-06），已在飞书做完。**

Date: 2026-12-05. Status: **Accepted** 2026-12-05 (owner: 「就地图吧，现在就做…动手」). Built in Feishu the same day. Amends [ADR 0037](0037-feishu-and-repo-split-by-question-and-one-front-door.md) §3 and §5, and widens [ADR 0040](0040-job-hunting-pages-one-question-current-state-only.md) to the whole space. Daily record: [2026-12-05](../delivery/daily/2026-12-05.md).

## Context

The owner, 2026-12-05: the main-work wiki can no longer be used well, neither by the owner nor by an agent. Measured the same day (full tree walk with the app token):

- **Size.** 1136 pages (1132 docs, 2 Bases, 1 sheet, 1 file), up to six levels deep. Edits by month: May 93, June 225, July 156, August 141, September 216, October 137, November 107, December (to the 5th) 30.
- **Live work is a small part, mixed with history at the top level.** Top-level branches and page counts: Personal Agent 123 (live), Build 445, Apply 281, Learn 142, Direction 59, Sense 58, 待整理与历史 19, plus 首页 and SaaS. Outside Personal Agent, only Roadmap (under Direction), Resume and the target-companies Base (under Apply) were edited after 11-06. One old project alone holds 138 pages.
- **The main line is split across three branches.** The job hunting working page sits inside Personal Agent; the resume and the 目标公司与岗位 Base sit under Apply; Roadmap sits under Direction. Since 12-05 the job target is wider than PA (AI product roles first, PA teams in parallel), so job hunting no longer belongs under the PA product.
- **Front pages are stale and an agent believes them.** 首页 still describes the 11/6–12/6 cycle and links October; the Apply project card gives an 11/29 exit; the Build card says every project is archived; the Personal Agent root holds loose notes. None says where the current state is.
- **Inside Personal Agent, ADR 0037 has drifted.** Five pages sit at the root outside the 01–06 sections (求职策略, 产品拆解, PM VS engineering, 中国版 Muse PM 文档集, Tech). 01 Strategy holds 27 pages, nine of them Replaced or Dropped.
- **The agent has no search.** `wiki/v1/nodes/search` rejects the app token (it needs a user token); the docs search API returns only files the app owns. So finding a page means walking the tree: about 1100 API calls and five minutes. Titles do not help much: two pages have no title, several are named `meta`, `Some`, `上一版`, `一些问题`, and dates and statuses are written four different ways.
- **ADR 0037 §5 ("the tree is the index") was written for an 80-page branch.** At 1136 pages the tree is not an index for either reader.

## Decision

### 1. Two kinds of top-level node: live and old system

The top level holds only:

| Node | What it is |
| --- | --- |
| 地图 (was 首页) | One screen, read first by both the owner and the agent: what this space is for, the live entries below with one line each (their question) and a link, and how to find things. No current state. |
| 求职 | The main line. Today's job hunting page, moved up. |
| Personal Agent | The product project, sections 01–06 and 90 as in ADR 0037. |
| Roadmap | Moved up from Direction (it is the top of the owner's planning, and AGENTS.md links it). |
| SaaS 出海（存档） | An archived project keeps its own top-level page and project card, with its status in the title. |
| 旧体系存档（2026-05 至 11-05） | The five old branches (Direction, Sense, Learn, Build, Apply) and 待整理与历史, moved whole, nothing renamed, split or deleted. |

- **The old system is archived by era, not by page status.** It was a different way of working (daily Sense / Learn / Build / Apply), closed on 11-06. Inside a live project, ADR 0037 §3 still holds: a replaced page stays in its section with `（Replaced）`.
- **Pulling a page back.** When an old page is needed again, move it into the live section whose question it answers. A move keeps the page id, so every link still works.
- **A new project** gets a top-level page; when it is archived it keeps its place and its title gets `（存档）`.

### 2. One front door per project: the project card

Every top-level project page starts with the project card the owner's START HERE already defines: 状态 · 阶段和出口 · 下一步 · 放弃条件（状态＋日期） · 回来从哪里接 · 最后更新. Below it, the owner's own notes, unchanged. The card is the only place that says "now" for that project; the decision log keeps the history (ADR 0040).

### 3. 求职 gathers what the main line needs

```
求职                          working page: project card + what I believe now
  决策记录
  目标公司与岗位（Base）        from Apply › library
  求职策略：入行 PA 产品        from the Personal Agent root
  投递策略：投谁、怎么投
  材料准备
    简历                        the Resume branch, from Apply
    中国版 Muse：PM 文档集      from the Personal Agent root
    PM VS engineering           from the Personal Agent root
  Today（此间无限）             one page per company
  PA 底子                       stays for now (open question 2)
```

The rest of Apply (interview notes, September JD pages, scripts) goes to the archive with Apply; interview notes can be pulled back when an interview is booked.

### 4. Personal Agent goes back to ADR 0037

- Root page: project card on top, the existing notes below.
- 产品拆解 → 02 Market. Tech's two pages → 90 Reference. 05 Growth keeps its question as its title (drop the `( 不是重点` suffix; the card says what is not a focus).

### 5. Page rules for the whole live space (ADR 0040, widened)

- One page answers one question; the title is that question or a short clear name. No dates in titles: the date goes in the `最后更新：YYYY-MM-DD` line at the top.
- Status only on things that can be done, in brackets after the title (ADR 0037 §4).
- No page lists other pages, except 地图 for the top level only (it changes only when a project starts or is archived).

### 6. Agent access

- `feishu.py` (chendian skill): `tree` skips the archive node unless `--all`; new `find <words>` (title match over the live tree, cached in the scratchpad for the session) and `recent [days]` (pages edited in the last N days). The live tree is about 150 nodes, so a walk drops from five minutes to well under one.
- **地图 is the agent's first read too.** AGENTS.md and the chendian skill hold one line: the 地图 page id, read it first (with `blocks`, which keeps the link targets). The top-level list lives only on 地图, so the owner can change it without touching the repo. Page ids do not change when pages move.
- No new Feishu permission is needed: `find` and `recent` are commands in our script over the tree it already reads. Wiki search would need a user token and an OAuth login; not worth it at about 150 live pages.
- No generated index page in Feishu and no copy of the tree in the repo (the titles include personal material; ADR 0020).

### 7. Build list (after the 12-06 review, at the owner's go)

1. Create 旧体系存档 and move the six old branches into it (wiki node move API; page ids kept).
2. Move job hunting to the top level as 求职; move Resume, the 目标公司与岗位 Base, 求职策略, 中国版 Muse PM 文档集 and PM VS engineering under it.
3. Move Roadmap to the top level; move 产品拆解 and Tech's pages inside Personal Agent.
4. Write the project cards (求职, Personal Agent, SaaS); rewrite 首页 and rename it 地图; keep every line the owner wrote.
5. `feishu.py`: `--all`, `find`, `recent`. AGENTS.md and the chendian skill: read 地图 first.
6. Check: an agent with no context finds the current job target, the resume and the Muse PM docs in three calls or fewer; the owner finds them from 地图 in two clicks.

## Alternatives

- **Keep ADR 0037 as is and tidy titles only.** Does not fix the size: the agent still walks 1136 pages, and the owner still sees nine top-level branches of which six are history.
- **Sort the ~1000 old pages one by one into live sections.** Days of work for pages nobody has opened since October; most answer questions the current work does not ask. Pull back on demand instead.
- **Delete the old system.** Loses material the owner may want (interview notes, project write-ups). Moving is free and reversible.
- **A second wiki space for the archive.** Cleaner, but a cross-space move needs owner permissions the app may lack, and links across spaces are harder for the agent. One node is enough.
- **A generated index page.** Goes stale between runs and duplicates the tree; the project cards and `find` cover the need.

## Evidence

- Full tree walk of the space on 2026-12-05 (counts above); search API calls with the app token the same day.
- Top-level pages read on 2026-12-05: 首页, Personal Agent, Direction, Sense, Learn, Build, Apply, 待整理与历史, SaaS.
- ADR 0040's own revisit line: "if yes, apply the same rule when tidying the rest of the tree."

## Consequences

- The owner opens 地图 and sees five live things and one archive.
- The agent reads 地图, opens the project card, and finds pages with `find`, without walking history.
- ADR 0037 §3 and §5 are amended as above; the agent must keep project cards current and move pulled-back pages into live sections.
- **Scope: the road to freedom space only** (owner, 2026-12-05). Other spaces, Planning included, are not touched, even where they link here; links keep working because page ids do not change.

## Validation / Revisit

- One week after the move: did the owner or an agent need the archive? Which pages were pulled back? If none, the archive line holds.
- If the live space grows past about 300 pages, revisit search (a user token for wiki search) before adding structure.

## Answers (owner, 2026-12-05)

1. Archive node: 旧体系存档（2026-05 至 11-05）.
2. PA 底子 moved to Personal Agent › 01 PA product strategy: it answers a product question.
3. Apply › Interview went to the archive with Apply; pulled back when needed.

## Build record (2026-12-05)

- Created 地图 and 旧体系存档 at the top. Moved the old 首页 (renamed 「…（旧版，到 2026-12-05）」), Direction, Sense, Learn, Build, Apply and 待整理与历史 into the archive, whole.
- Moved job hunting to the top and renamed it 求职; under it, in order: 决策记录, 目标公司与岗位 (Base), 求职策略, 投递策略, 材料准备 (简历 = old Resume, 中国版 Muse PM 文档集, PM VS engineering), Today.
- Moved Roadmap to the top; PA 底子 to 01; 产品拆解 to 02 Market; the empty Tech page to 90 Reference. Retitled 05 Growth / Marketing and SaaS, Going Global（存档）.
- Top-level order: 地图, 求职, Personal Agent, Roadmap, SaaS, archive. (The move API has no position; a move appends, so the order was set by moving in sequence.)
- Wrote the project cards on 求职 and Personal Agent (above the owner's text, which is unchanged and now sits under 随手记 on Personal Agent). Fixed one stale location line on 中国版 Muse PM 文档集.
- `feishu.py`: `map`, `find`, `recent`, `tree root`, `--all`, `--fresh`. Live walk: 134 pages, about 20 seconds, then cached for 30 minutes.
- Check (§7.6): from no context, `map` → `find 简历` → `find muse` reaches the job target, the resume and the Muse PM docs in three calls.
- Every move is logged with its old parent (agent scratchpad), so it can be undone. Nothing was deleted.

## Amendment (owner, 2026-12-05 evening): three maps, with an order of use

The owner: 地图, 调度室 (Planning + Execution) and START HERE are the core maps of Feishu; 地图 is the main one for agents, 调度室 second, START HERE least. The order decides how agents use them; each page keeps its own job.

| Map | Question | Agent tool |
| --- | --- | --- |
| 地图 (main-work space) | Where is the work content? | `map`, `find`, `recent` |
| 调度室 | Where is this month, this week, today? | `plan [date]`, `find --planning` |
| START HERE | How does the system work? | `start` |

- **No map holds current state.** The 调度室 top line now states a finding rule instead of hand-written links that went stale (it pointed to the week of Nov 16 and to a Daily link that had become another page): the month page is the 调度室 child named after the month; a week page sits under the month it starts in; the Daily is that week page's child named `Daily 调度室 | <week>`, one section per day. `feishu.py plan` applies the same rule.
- **START HERE §3** no longer holds the cycle, main line and numbers; it points to the month page and to the project cards. The read order splits by question: content goes through 地图, time through 调度室. Its content-placement section points to 地图, and the repo is named private. A change-log line records this.
- 地图 got one line naming the other two maps.
- **Not done: the Planning root still holds 16 loose pages from June and before.** A node 「2026-06 及以前（旧计划与旧系统页）」 was created for them, but the move API refuses (`no source parent node permission`): the app is not a member of the Planning space. The owner either adds the app to that space or moves them by hand.
- AGENTS.md lists the three maps in this order with their tools.
