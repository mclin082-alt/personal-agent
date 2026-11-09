# ADR 0026 · Feishu and the repository: one writer per fact, three fixed hand-offs

> Language: English.

Date: 2026-11-09. Status: **Rejected** (owner, 2026-11-10: the agent writes both places and the owner checks, so "who writes" is not the problem; the questions are what each place holds and how each is organized. Replaced by [ADR 0027](0027-feishu-and-repo-what-and-structure.md)). Original status: Proposed. Would amend [ADR 0020](0020-three-homes-feishu-planning-feishu-pa-repo.md): its three homes and its content test stay; this adds who writes each fact, the hand-offs between the two places, and the feedback flow. Relates to [ADR 0023](0023-outward-first-daily-quota.md).

**中文摘要：** 问题不在"东西放哪"，而在**同一件事有两个人写**：状态、计划、反馈在飞书和 repo 各有一份，agent 又不能主动写飞书，所以飞书总是过期。提议：**每条信息只有一个写的人**（飞书 = 你写，repo = agent 写），两边之间只走**三条固定通道**（预算 ↓、摘要 ↑、沉淀 →），并给 agent **两个很窄的长期写权限**（记反馈、在飞书当天页写一行 repo 摘要）。需要你：决定是否采用、何时采用（START HERE 规定 12/6 前不改系统结构，是否破例由你定）。

## Context

ADR 0020 decided **where** content goes. Three days of use show the friction is elsewhere: **who keeps each fact current.**

Found on 2026-11-09 (each can be checked):

1. **Same fact, two writers, so it drifts.**
   - The Feishu project card for Personal Agent still says the repo is frozen to packaging (ADR 0019). ADR 0023 ended the freeze on 11-08, and four features shipped on 11-09.
   - START HERE and the dispatch room still call the repo public. The owner confirmed it private on 11-09.
   - The 11-09 day plan was written twice (repo daily file and Feishu daily page), and the week's product goals were copied from the Feishu week page into the repo daily file.
2. **Feedback has two queues.** The Feishu `user feedback` table (fields 问题, 来源, 卡主路径吗, 结论 做 / 停车 / 不做, 原因) holds one placeholder row. The owner's nine acceptance items went to the repo backlog (B01 to B09) instead.
3. **The agent may write Feishu only when asked** (ADR 0020 §6). Every repo-to-Feishu update costs the owner a request, so in practice none happens. Feishu falls behind by design.
4. **Rules for agents live in four places:** AGENTS.md, START HERE §7, ADR 0020 / 0023, `delivery/daily/README.md`. The outward gate is written in three of them, the content test in three.
5. **Bookkeeping is a large share of the work.** On 11-09, 11 of 16 commits changed only documents (logs and corrections). One day is recorded four times: repo daily file, `status-log.md`, implementation plan, Feishu daily page.
6. **Session start is heavy:** about six repo documents and three Feishu pages before any work. START HERE alone carries its whole 10-22 history.

## What well-run teams do (sources checked 2026-11-09)

| Practice | Source | Use here |
| --- | --- | --- |
| One source of truth; elsewhere link, don't copy; a summary on a second page makes the information live in two places | [GitLab handbook-first](https://handbook.gitlab.com/handbook/company/culture/all-remote/handbook-first/), [GitLab docs style guide](https://archives.docs.gitlab.com/15.11/ee/development/documentation/styleguide) | Each fact has one home **and one writer**; the other side links |
| What the agent must act on lives in the repo; what it cannot see does not exist; AGENTS.md is a short map (~100 lines), not an encyclopedia | [OpenAI, Harness engineering](https://openai.com/index/harness-engineering/) (Feb 2026; the page returned 403 today, read through [summaries](https://ai-playbooks.pages.dev/reviews/harness-engineering-leveraging-codex-in-an-agent-first-world)) | AGENTS.md stays the agent's single rulebook |
| Change docs in the same change as the code; short docs; delete dead docs; after shipping, design docs are records of decisions | [Google documentation best practices](https://google.github.io/styleguide/docguide/best_practices.html) | Status and log lines ride in the code commit; a Feishu pitch page freezes once settled |
| A long-running agent resumes from git log, one progress file and one structured feature list; each session reads them first and ends with a clean commit | [Anthropic, Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) (2025-11-26) | The repo daily file and the backlog table are the progress file and the feature list; nothing more is needed at start |
| Load the smallest set of high-signal tokens; keep references and fetch just in time | [Anthropic, Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) (2025-09-29) | Short session start; Feishu pages are fetched only when the task needs them |
| Outside input lands in a triage inbox; accept, decline, mark duplicate or snooze before it enters the backlog | [Linear, Triage](https://linear.app/docs/triage) | Feishu `user feedback` = inbox; repo backlog = accepted items only |
| Whoever owns the time sets the appetite at a betting table; the team chooses tasks inside it | Basecamp Shape Up (already used in START HERE) | Feishu sets the weekly budget and goals; the repo picks and orders tasks |

These are company practices. Here there is one owner and one agent: keep the rules, drop the ceremony.

## Decision (proposed)

### 1. Split by writer first: Feishu is the owner's cockpit, the repo is the agent's workshop

**Every fact has exactly one home and one writer.** The other side holds a link or a clearly marked generated line, never a hand copy.

| Fact | Home | Writer | The other side |
| --- | --- | --- | --- |
| Direction, life, time, money, career; the owner's whole day | Feishu Planning | Owner | Nothing in the repo |
| Repo budget for the week: mode, hours, goals, not-this-week | Feishu week page, one fixed section "Repo this week" | Owner | Agent reads it; the repo daily Plan lists task IDs and order only |
| Outreach targets and messages (对外联系) | Feishu Base | Owner; the agent drafts into 消息草稿 when asked | Never in the repo (other people's data) |
| Feedback inbox (`user feedback`) | Feishu Base | Owner, or the agent on "记反馈" | Accepted items become repo B-IDs |
| Product ideas, competitors, pitches | Feishu Personal Agent | Owner | On settlement: ADR / PRD / research; Feishu header "settled →" |
| Decisions, design, backlog and task status, evidence, code | Repo | Agent (decisions approved by the owner) | The Feishu project card links; it does not restate |
| The repo's work log of the day | Repo daily file | Agent | One generated line on the Feishu daily page |
| Rules for agents working in the repo | AGENTS.md | Agent and owner | START HERE §7 links |
| Rules for the owner's system and for agents working in Feishu | START HERE | Owner | AGENTS.md links |

**Tie-break** for content both would write: split it into **raw input** (owner, Feishu) and **accepted item** (agent, repo), joined by an ID.

### 2. Three hand-offs; nothing else crosses

```text
            ① Budget  (weekly, owner writes)
Feishu week page ─────────────────────────────────▶ repo daily Plan (task IDs only)

            ② Digest  (daily, agent writes one marked line)
Feishu daily page ◀──────────────────────────────── repo daily file (Timeline, Review)

            ③ Settle  (when something is decided)
Feishu PA page / feedback row ────────────────────▶ ADR / PRD / B-ID
                                                    + back-link on the Feishu side ("settled → …", "→ B07")
```

### 3. Feedback flow (triage inbox)

1. **Capture:** one row in `user feedback`. The owner adds it on the phone, or says "记反馈：…" and the agent adds it.
2. **Triage:** the owner sets 结论 (做 / 停车 / 不做) and 原因; the agent may suggest. The week rule stays: at most 2 items in progress.
3. **Accept:** for 做, the agent creates a B-ID row in the implementation-plan backlog with a link to the Feishu record, and writes the B-ID back into the row (new field `Repo ID`).
4. The repo names sources pseudonymously ("student S1"), never by name.
5. B01 to B09 (already in the repo) get Feishu rows on the owner's yes, or stay as they are.

### 4. Two narrow standing write permissions in Feishu

ADR 0020 §6 ("write only when asked") stays, except for two slots where the agent is the source:

- add rows, and fill the `Repo ID` field, in `user feedback` (never 结论 without the owner);
- one block per day on the Feishu daily page, headed "Repo（agent 自动）": one to three lines in Chinese plus the link to the repo daily file.

Everything else in Feishu still needs a request in the conversation.

### 5. Less ceremony

- **Same commit:** status and Timeline edits go in the same commit as the code they describe. Target: at most one docs-only commit per session (the wrap-up).
- **One day, two records:** the Feishu daily page (owner) and the repo daily file (agent). `status-log.md` stops getting paragraphs; it becomes one line per day (date, the Review's Chinese summary, link).
- **Session start, just in time:** AGENTS.md (loaded automatically), the "Repo this week" section, today's repo daily file, the backlog table. Everything else when the task needs it; START HERE when the task touches the owner's system.
- **Each rule has one home:** repo rules in AGENTS.md (including the outward gate, which every repo session applies); Feishu rules in START HERE §7. The other side links.

### 6. One-time cleanup

| Item | Fix | Who |
| --- | --- | --- |
| Feishu PA project card: "repo 冻结，ADR 0019" | Replace the budget line with "see this week's page" | Owner, or agent on request |
| START HERE §5 and dispatch room: repo "公开" | "private" | Owner, or agent on request |
| Feishu daily page restates the repo day plan | Replace with hand-off ② | Owner decides |
| `user feedback` table | Add field `Repo ID`; backfill B01 to B09 or leave them | Agent on request |
| AGENTS.md, daily README, status-log | Apply §1 to §5; remove duplicated rules | Agent, after acceptance |

## Alternatives

- **Everything in Feishu.** The agent would depend on API access and on loading many pages each session; status could no longer change in the same commit as the code. Rejected.
- **Everything in the repo, including outreach and feedback.** Other people's names and messages in git; poor phone input for the owner. Rejected.
- **Keep "write only when asked" and sync by hand.** That is today's state; it produced the drift listed above.
- **A two-way sync script.** Two writers again, only automated; a conflict has no owner. Rejected.
- **Replace the ad hoc API calls with Feishu's official MCP server (`@larksuiteoapi/lark-mcp`, beta).** Independent of this decision; worth a look after a month if the two standing writes are used.

## Consequences

- The owner writes only in Feishu (plans, budget, feedback verdicts, outreach) and reaches the repo through links.
- The agent keeps the repo and two Feishu slots current without being asked.
- Costs: one new Base field; edits to START HERE §5 and §7; edits to AGENTS.md and the daily README; `status-log.md` changes form.
- **Conflict to resolve:** START HERE says not to change the system structure before 12/6, and system maintenance happens on Sundays. This proposal changes structure (hand-offs, permissions). The owner decides: adopt at the 11-15 weekly review, or at the 12/6 review. The cleanup in §6 fixes stale facts, not structure, and can be done at any time on request.

## Validation / Revisit

Two weeks after adoption, count: (a) facts found stale on either side at the weekly review (target 0); (b) docs-only commits per session (target at most 1); (c) feedback rows without a verdict for more than a week (target 0). Revisit at the 12/6 review.
