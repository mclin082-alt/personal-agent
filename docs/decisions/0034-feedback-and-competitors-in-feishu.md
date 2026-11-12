# ADR 0034 · Feedback and competitor features: one Feishu Base, two tables; the repo keeps only B-IDs and build status

> Language: English.

Date: 2026-11-12. Status: **Accepted** (owner, 2026-11-12: "放飞书 … do it"; applied the same day). Amends [ADR 0027](0027-feishu-and-repo-what-and-structure.md) on where feedback lives and how the repo backlog relates to it.

## Decision

**中文摘要：** 所有「外面的声音」和「别人做了什么」现在只在飞书一个 Base「Feedback & Competitors」里：**Competitor Features**（别人做了什么功能）和 **User Feedback**（自测、我们的用户、别人用户的反馈，同一张表，用 Source 区分）。你在飞书里看、想、做决定；repo backlog 每条只留 B 编号、一句话、链接和开发进度。你要做的：以后只在这个 Base 里记反馈和下决定，旧「user feedback」表不再用。

1. **One Base, two tables, split by what the thing is.** Base "Feedback & Competitors" (formerly "Competitor Watch"), under Feishu `01 Market & Competitors`: https://jcn6q1v5652h.feishu.cn/wiki/PQy7wnLroi7u1wkhMpjctcYAnTe
   - **Competitor Features**: a feature another product has (Today, Muse, Dots …). One row per feature.
   - **User Feedback**: something a person said or a problem someone hit. One row per item. Column `Source`: `Own test` (owner or agent), `Our user`, `Other product's user`. Our feedback and other products' users sit in one table because they serve the same goal; the overlap is the strongest signal.
2. **Things that are neither go to existing pages:** our own ideas nobody asked for → `03 Ideas & Parking Lot`; who a user is (profile, conversations) → `02 Users` (the table's `Who` holds only the name); company facts (price, free tier, funding) → product pages under `01`.
3. **Thinking and deciding happen in Feishu.** Columns `For us?`, `Our action` (Backlog / Idea / Watch / None / Undecided) and `Decision` (Do / Park / Drop) are filled there. The owner decides or confirms; the agent proposes in `Note`, marked "agent 建议".
4. **The repo keeps only what building needs.** When `Decision` = Do, the agent adds a B-ID row to the backlog in [implementation-plan.md](../delivery/implementation-plan.md#backlog-from-feedback): B-ID, one line, a link to the Base, build status. The agent writes the B-ID into the row's `Repo` field. Build status stays only in the repo (AGENTS.md: task status lives in implementation-plan.md).
5. **The agent reads the Base before choosing backlog work** (views "Backlog (to build)" and "Not decided yet"). New feedback is recorded in Feishu first, not in the repo.
6. **Guide for both readers:** Feishu page "Feedback & Competitors：使用说明" https://jcn6q1v5652h.feishu.cn/wiki/ErpowLsPJiUltSkCn1WcAzhjnfh , plus a description on every column.

## Simplified the same day (owner, 2026-11-12)

The owner found the first layout too scattered ("先总后分") and too many states to manage. Changes, which replace points 3 and 4 above where they differ:

- **One table, summary first.** First column `Problem` (one line); the original words moved to `Quote`; new attachment columns `User screenshot` (evidence of the problem) and `Fix screenshot` (evidence of the fix). Grouping by `Theme` gives the overview. A separate Issues table (Productboard, Linear and Jira Product Discovery link raw feedback to a summarised item) was proposed and **rejected as extra work for the owner**.
- **Three states, on our own rows only:** `To do`, `Fixed` (live on the host, users can use it), `Not now`. Columns `Decision` and `Blocks main path` were removed; `For us?`, `Our action`, `Kind`, `Likes` and others are hidden, not deleted.
- **Build status for B-items lives in Feishu.** The agent updates `Status` as work moves; code done but not on the host stays `To do` with a note. The repo backlog keeps B-ID, one line and the link; its older rows keep their text as history.
- Views: To do, Ours, Other products' users, By theme, All feedback.

## Context

On 2026-11-12 the owner said the sources were scattered and hard to manage: our own product, our own tests, our users' feedback, features seen in other products, and other products' users' feedback. They lived in four places: the repo backlog (B01–B17, with decision and reason), a Feishu table `user feedback` that mostly copied the backlog and sat in the job-search Base, the "Competitor Watch" Base (Features, Voices), and the `02 Users` page. The same item was written twice.

The agent first proposed the repo as the single to-do list. The owner rejected it: "放 repo 我看都不会看，这些东西需要经常思考的，放飞书", and the agent can read Feishu, so the extra step should be the agent's. The owner proposed the two-table split and asked whether it covers everything. It does for "what exists" and "what people say"; the remainders in point 2 already had homes.

## What was done (2026-11-12)

- Base renamed to "Feedback & Competitors"; table Voices → **User Feedback**, Features → **Competitor Features**.
- New User Feedback columns: `Source`, `Who`, `Decision`, `Blocks main path`; new options: Product "Personal Agent (ours)", Theme "Calendar & tasks", "Understanding & accuracy", "Operations".
- The 35 existing Voices rows set to `Other product's user`. 18 rows added for our side: B01–B14, B16, B17 ×2, and one parked item ("before the 14th" read as the 13th). B15 (user analysis) is research, not feedback, so it has no row.
- The old `user feedback` table renamed "user feedback (moved to Feedback & Competitors)"; its rows are kept as history. Its first row was a note by the owner, not feedback, so it was not copied.
- Views on User Feedback: All feedback, Ours (own test + our users), Other products' users, Backlog (to build), Not decided yet; the old "For us = Yes" and "By theme" kept.

## Alternatives

- **Everything in the repo.** Rejected by the owner: they would not read it, and the material needs frequent thinking.
- **Separate tables for our feedback and other products' users.** Rejected: the same goal and the same themes; one table with `Source` lets them be compared.
- **Mirror build status in Feishu.** Not done: two copies drift. Revisit if the owner finds the repo link not enough.

## Consequences

- Existing backlog rows B01–B17 keep their decision and reason text in the repo as history. New rows are short.
- Build status of B-items is kept in Feishu (simplification above), an exception to "task status only in implementation-plan.md", which still holds for N and S.
- Real users' nicknames and screenshots stay in Feishu only.
