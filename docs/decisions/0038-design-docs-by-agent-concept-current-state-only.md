# ADR 0038 · Design documents: one per concept, current state only, tools in one place

> Language: English. Status: **Proposed** (2026-11-14). Nothing is moved or rewritten until the owner says yes. Applies ADR 0037 §6 (the repository part that was left open).

中文摘要：把 `docs/design/` 按 AI 产品的概念重新分成三组：**agent**（AI 怎么想和做：loop、tools、prompts、memory、models、guardrails、evals）、**features**（学生看到什么：chat、notifications、goals…）、**platform**（跑在什么上：架构、数据、安全）。每个文档**只写现在的设计**，历史（Round 1/2、build notes）移到 ADR 和 delivery。所有 tools 放进一个 `tools.md`。**需要你做的：** 回答 §7 的 4 个问题；同意后我先做第 1 步（约半天），你看得懂再做后面的。

## 1. Context

- The owner will now read the repository often: some designs must sit next to the code, and the owner is the one who reviews and polishes them.
- The owner cannot read `docs/design/` today. Three causes, checked in the files:
  1. **Documents follow history, not concepts.** `chat-input.md` (316 lines) holds a Round 2 proposal, a summary, the tool-calling principle, the tool list, a weather pilot, the input bar, voice, limits, build notes twice and a "paused" note. `notifications.md` (277 lines) opens with Round 2 and has seven sections marked "added, owner question".
  2. **One concept is spread over many files.** Tools are described in `chat-input.md`, `agent-runtime.md`, `notifications.md`, ADR 0025 and ADR 0036. The code has them in one place (`app/server/src/modules/understanding/tools.ts`, schemas in `packages/domain/src/chat-tools.ts`): 7 tools.
  3. **Three kinds of text are mixed**: the design now, how it was reached, and the build order and test evidence.
- `stage1-architecture.md` (449 lines, 15 sections) is architecture, data model, understanding, reminders, deployment, cost and long-term evolution in one file.

## 2. What AI product repositories do (checked 2026-11-14)

| Source | How the documents are divided | Verified |
| --- | --- | --- |
| OpenAI Agents SDK (`openai-agents-python`, `mkdocs.yml`) | One page per agent concept: agents, models, **tools**, guardrails, running agents, streaming, handoffs, human in the loop, sessions, context, usage, MCP, tracing, testing. API reference is separate. | Read the nav file |
| Claude Agent SDK (code.claude.com) | One page per capability: agent loop, **tools reference**, permissions, sessions, hooks, subagents, MCP, memory and system prompts, skills. | Read the overview page |
| OpenAI "Harness engineering" post (2026-02) | `AGENTS.md` is a short map, not an encyclopedia; `docs/` is the system of record, with design documents, execution plans and product specs kept apart; an `ARCHITECTURE.md` on top. | Pattern confirmed from summaries; the post itself could not be opened, so exact folder names are not quoted |

Two things all three share: **a document is named after a concept the reader already has in mind** (tools, memory, permissions), and **a concept page describes how it works now**; history lives elsewhere (changelog, decisions).

## 3. Decision

### 3.1 Three groups inside `docs/design/`, one question each

| Folder | Question | Documents |
| --- | --- | --- |
| `design/agent/` | **How does the AI think and act?** | `loop.md` (how one message becomes steps) · `tools.md` (every tool) · `prompts.md` (what the model is told and what context it gets) · `memory.md` (what it remembers about a student) · `models.md` (which model for what, cost, usage limits) · `guardrails.md` (what the model cannot do; confirms; the gate) · `evals.md` (how we measure answer quality) |
| `design/features/` | **What does the student get?** | `chat.md` · `items.md` (tasks and events: fields, states) · `notifications.md` · `goals.md` · `libraries.md` · `wechat.md` · `sign-up-and-limits.md` · `ui.md` (layout) |
| `design/platform/` | **What does it run on?** | `architecture.md` (one diagram, the modules, where the code is) · `data.md` (tables, RLS) · `security.md` · `deployment.md` |

- `docs/design/README.md` holds one line per folder: its question. No list of files (ADR 0037 §5: the tree is the index).
- The other folders keep their names and roles: `product/` (what we promise), `decisions/` (why), `experiments/`, `research/`, `delivery/` (plan, status, evidence). They are the record; the owner reads the PRD and the plan, the rest on demand.

### 3.2 A design document states the current design only

- No "Round 2", no "added on, owner question", no build notes, no build order. Like ADR 0037: the final design; how it was reached is in the ADR and the daily file.
- **A proposed change** is written as one section at the top, `Proposed change (date)`, with its build list. When built, the body is rewritten and the section is deleted; the reason goes to an ADR.
- Where things go: reasons and rejected options → ADR. Acceptance criteria and test results → `delivery/`. Build order → `implementation-plan.md`.

### 3.3 One outline for every design document

1. 中文摘要 (1 to 3 sentences).
2. **Status line**: Designed / Built / On the host / Tested by the owner, with date.
3. **What the student sees** (for `agent/` and `platform/`: what it does, in plain words).
4. **How it works**.
5. **Rules and limits**.
6. **Where the code is** (file paths).
7. **Open questions**.

Target length: under 150 lines. A longer one is split.

### 3.4 `tools.md`: every tool in one table

One row per tool, same columns for all:

| Tool | What it does | When the model calls it | Reads / writes | Needs the student's confirm | Limit | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| `write_items` | Creates or edits tasks and events | The student gives a notice or asks for a change | Writes items | New item: yes. Asked-for edit: no | — | ADR 0036 |
| `find_my_tasks` | Lists the student's tasks | "What is due this week?" | Reads items | No | — | — |
| `propose_goal` | Suggests a goal | The student states a long-term aim | Writes a goal draft | Yes | — | ADR 0024 |
| `web_search` | Searches the web and answers with sources | A question about outside facts | Reads the web | No | 10 a day | ADR 0025 |
| `get_weather` | Weather for a city and day | Weather question | Reads a weather API | No | — | — |
| `write_document` | Writes a report into Libraries | The student asks for a document | Writes a document | No | — | — |
| `order_luckin` | Luckin order (experiment LK01) | — | — | — | — | LK01 |

(The rows above are a sample from the code; each cell is checked when the file is built.) Below the table: the rules shared by all tools (how many per message, what happens on failure, how a new tool is added).

**Kept true by a check**: a test in `pnpm check` fails when a tool exists in the code but not in `tools.md`, or the reverse.

### 3.5 Old designs come back out of `archive/`

`docs/design/archive/` and `docs/product/archive/` are removed (ADR 0037 §3). Each file goes to the folder whose question it answers and gets `Status: Replaced → <link>` as its first line.

## 4. Where today's files go

| Today | Becomes |
| --- | --- |
| `agent-runtime.md` | `agent/loop.md`; its gate section → `agent/guardrails.md` |
| `chat-input.md` | `features/chat.md` (current behavior + the Round 2 proposal as "Proposed change") · tools → `agent/tools.md` · limits → `agent/models.md` · build notes → `delivery/` |
| `notifications.md` | `features/notifications.md` (current only) · fields and event/task → `features/items.md` · acceptance → `delivery/notifications-r1.md`, `-r2.md` (exist) |
| `goals.md`, `artifacts.md`, `ui-muse-style.md` | `features/goals.md`, `features/libraries.md`, `features/ui.md` |
| `stage1-architecture.md` | `platform/architecture.md` (§1 to §3, §9) · `features/items.md` (§4) · `platform/data.md` (§5) · `features/wechat.md` (§6) · `agent/prompts.md` (§7) · `platform/deployment.md` (§11) · `agent/models.md` (§15) · §12 build order → plan · §14 evolution → `product/` |
| `security-design.md` | `platform/security.md` (translated; it is v0.1 and Chinese) |
| New, no source file today | `agent/memory.md`, `agent/evals.md`, `features/sign-up-and-limits.md` (from ADR 0029, 0030, 0022) |

## 5. Alternatives

- **Keep the files, add an index page.** Rejected: the problem is inside the files (history mixed with design), and index pages fall behind (ADR 0037 §5).
- **One file per feature only (no `agent/` group).** Rejected: tools, prompts and memory cut across features; that is exactly why tools are scattered today.
- **Copy the OpenAI harness layout whole** (design docs, exec plans, product specs, generated, references). Rejected for now: our `decisions/`, `delivery/` and `product/` already do those jobs; renaming them breaks many links for no gain to the reader.
- **Generate `tools.md` from the code.** Not now: the useful columns (when it is called, confirm rule) are not in the code. The check in §3.4 gives the same safety.

## 6. Consequences

- The owner finds a design by the concept name, and reads only what is true now.
- Cost: links change. About 40 files link into `docs/design/`; they are fixed in the same commit, and a link check is added to `pnpm check`.
- `project-map.md` §0 and AGENTS.md (the code section names `stage1-architecture.md`) follow.
- Obligation: after every build, the agent rewrites the body of the design document and removes the "Proposed change" section. If not, the documents drift again.

## 7. Open questions for the owner

1. **Three groups under `design/`** (`agent`, `features`, `platform`): agree? (Recommended.)
2. **Current state only**, history to ADR and delivery: agree? (Recommended.)
3. **How much at once?** Recommended: step 1 first, the owner reads it, then the rest.
4. **A Chinese summary on every design document**: wanted? (Recommended: yes, 1 to 3 sentences.)

## 8. Build list

**Step 1 (about half a day; the owner then judges whether it reads well):**

1. `design/agent/tools.md` with the table and the check in `pnpm check`.
2. `design/features/chat.md` and `design/features/notifications.md` rewritten to the outline, current state only; the chat Round 2 proposal kept as "Proposed change".
3. `design/README.md`: three questions.

**Step 2 (about one day):**

4. Split `stage1-architecture.md`; move and rewrite the remaining files per §4; write the three new files.
5. Empty the two `archive/` folders per §3.5.
6. Fix links; add the link check; update `project-map.md` §0, AGENTS.md and the folder READMEs.

**Not in this ADR:** tidying `delivery/` (40 files) and the historical part of `project-map.md`; reading the code itself.
