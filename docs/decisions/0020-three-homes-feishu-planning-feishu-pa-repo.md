# ADR 0020 · Three homes: Feishu Planning, Feishu Personal Agent, and this repository

> Language: English.

Date: 2026-11-06. Status: **Accepted** (owner, 2026-11-06: "this design can be put into practice"). **Amended by [ADR 0027](0027-feishu-and-repo-what-and-structure.md)** (2026-11-10): what Feishu Personal Agent and the repo each hold, and the structure of each. Supersedes [ADR 0008](0008-repo-lark-boundary.md) (Proposed, never accepted); [ADR 0019](0019-outward-first-four-weeks.md) was trimmed to match.

## Context

ADR 0008 split "thinking" (Lark/Feishu) from "commitment" (repo) and said personal career content never enters the repo. It was never accepted, and two things have changed since:

1. **The agent can now read and write Feishu, but the access method matters.** A pasted token (a Network secret for `open.feishu.cn`) worked on 2026-11-05 and failed a few hours later with "invalid access token" (Feishu tenant tokens are short-lived). Since 2026-11-06 the environment holds `FEISHU_APP_ID` and `FEISHU_APP_SECRET` as environment variables; each session mints a fresh tenant token from them. Read and write both passed on 2026-11-06. The secret lives only in the environment settings: never in chat, files or git.
2. **ADR 0008 treated Feishu as one place.** The wiki has two kinds of content with different jobs: the whole-life operating system (*Planning + Execution*: month, week and day plans across career, job search, income and every project) and the product thinking for this project (*Personal Agent* subtree).

What went wrong without a rule, all on 2026-11-05/06:

- The agent wrote the owner's personal planning content into this **public** repository (ADR 0019, `delivery/parking-lot.md`, daily files 11-06 to 11-08). ADR 0008 rule 4 already said this must not happen.
- Two daily systems now overlap: Feishu's daily page (Plan, Log, Review) and the repo's daily files (Plan, Timeline, Review).
- The repo parking lot held life-level ideas that are not about this product.

## Decision

### 1. Three homes, one question each

| Home | Answers | Holds | Visibility | Who writes |
| --- | --- | --- | --- | --- |
| **Feishu · Planning + Execution** | Where does my time go? | Month / week / day plans across all projects; career and job search; income; life-level parking lot; reviews of the owner's own work habits | Private | Owner; agent drafts only when asked |
| **Feishu · Personal Agent** | Should this product exist, and what should it become? (not decided yet) | Market and competitor notes, opportunity assessments, raw user interviews, business model, pitches waiting to be settled, architecture reading | Private | Owner; agent may add notes when asked |
| **This repository** | What is decided, how is it built, how far did it get, what is the evidence? | PRD, ADRs, design, experiments, sourced research, task status, the repo's own work log, code | **Public** | Agent and owner |

### 2. Where does a piece of content go (first "yes" wins)

1. Is it about the owner rather than the product (career, job search, money, mood, other projects, how the owner's time is split)? → **Feishu Planning. Never the repo.**
2. Must the agent or the code follow it, or is it a decision, a status or evidence about the product? → **Repo.**
3. Otherwise (product thinking not yet committed) → **Feishu Personal Agent.**

### 3. How the three connect (links, never copies)

```text
Feishu Planning ──(this week: repo mode + time budget, one line)──▶ Repo (implementation-plan Now)
      ▲                                                                 │
      └──────────(Feishu day/week page links to the repo daily file)────┘
Feishu Personal Agent ──(one-page pitch, settled as ADR / PRD / research)──▶ Repo
      ▲                                                                 │
      └──────────(page header: "settled → <repo path>")─────────────────┘
```

- **Planning → repo:** only the mode and budget reach the repo, for example "frozen to packaging until 2026-12-06 by owner decision". The reason, if it is personal, stays in Feishu.
- **Repo → Planning:** Feishu day and week pages link to the repo daily file for repo work; they do not copy it.
- **Personal Agent ↔ repo:** as in ADR 0008 §5: a pitch in Feishu; its conclusion goes into the repo as an ADR, PRD item or sourced research note with a background link; the Feishu page gets a header line `Status: settled → <repo path>`. Conflicts: the repo wins; changing a repo conclusion needs an experiment or a new ADR.

### 4. Daily records: two files, two jobs

- **Feishu daily page** is the owner's whole day: every project and life. Owner-owned.
- **Repo daily file** is the work log of this repository only: what was built, found, decided in the repo, and why. Agent-owned (AGENTS.md "Daily file"). No job-search tasks, no personal content.

### 5. Parking lots

- Life-level ideas (new products, side income, other projects) → a parking-lot section in Feishu Planning.
- Product ideas for Personal Agent → Feishu Personal Agent, with status "idea".
- Paused repo tasks → implementation-plan.md only (they already have IDs). The repo needs no separate parking lot.

### 6. Agent access to Feishu

- The repo stays the agent's source of truth for execution, because Feishu access is not reliable (see Context 1).
- When access works, Feishu content is **background**: it is not an accepted requirement or decision until it is settled in the repo.
- The agent writes to Feishu only when the owner asks in that conversation, and never puts credentials in either place.

## Migration (done 2026-11-06 unless marked open)

| Item | Action |
| --- | --- |
| ADR 0019 | Add a status line: the job-search plan moved to Feishu Planning; what stays in force is the repo freeze to packaging and the outside-signal rule. Whether to also remove the career text from the file (it stays in git history either way) is the owner's choice |
| `delivery/parking-lot.md` | Life-level rows move to Feishu Planning; repo rows are already in implementation-plan; delete the file |
| Daily files 11-06 to 11-08 | Non-repo tasks move to the Feishu Nov / week page; repo files keep only packaging tasks |
| AGENTS.md | Replace the "Outside signal rule" wording so it names no career content; add the section-2 test |
| Feishu Planning | Nov page: four-week plan, numbers to watch, parking lot (agent writes when the connection works and the owner says so) |
| Feishu Personal Agent | ADR 0008 §7 items still open (Task Catalog sync, rename the architecture page, header status lines); the page named "Some" with possible credentials: rotate the key, then delete the page |
| ADR 0008 | Status line: superseded by ADR 0020 |

**Open after migration:** the page "Some" and a pasted token on the Planning root page may contain credentials (owner to rotate and remove); the Personal Agent subtree still holds a Dual Track career page that belongs under Planning (owner to move); ADR 0008 §7 page tidying (Task Catalog sync, architecture page rename, status headers) is not done; the parking-lot rule in AGENTS.md now points to Feishu.

## Alternatives

- **Accept ADR 0008 unchanged.** It misses the Planning / Personal Agent split and the new partial access.
- **Everything about Personal Agent in the repo, including the owner's personal planning.** The repo is public and agent-facing; personal content does not belong there.
- **Mirror the repo into Feishu (or the reverse).** Copies drift (Task Catalog V0.1 vs V0.2 already showed it).

## Revisit

After the 2026-12-06 review, or when Feishu access is stable for a month.
