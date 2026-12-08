# How Muse's memory really works

## 中文摘要

这篇讲 Muse 的记忆**实际**是怎么做的，依据是从 owner 自己的 Muse VM 里用 `cp` 拷出来、对过 SHA256 的原件（system prompt、36 份内部文档、muse.db 的 schema 文档、真实的记忆文件和文件时间），不是 Muse 的自我介绍。每条结论标了证据等级（L1 到 L5，见下）。

一句话：**Muse 的记忆是"agent 自己写的几份 Markdown 文件"，加上"runtime 每小时把这些文件和对话抽成带出处的 claim、存进 Postgres、再渲染回只读文件"。** 找的时候三层：每轮注入的文件（MEMORY.md 等、人物 INDEX 的前几条）、按需的 `memory_search`（向量 + 全文，含过去对话）、追根的 `memory_explain` / `muse.db`。夜里另有 dreaming 写反思和一份"怎么对这个人"的 synthesis。

几个和 Muse 自述、也和我们自己设计不一样的地方：`memory/index/` 目录不存在（索引在数据库）；bank 四个文件是渲染出来的句子，不是结构化 claim；`reflections.md` 不是 dreaming 的产物；claim 的 kind 是 event / fact / preference / boundary / correction 加 salience，不是 world / experience / opinions / reflections；MEMORY.md 每一行都进索引，但背后没有 claim 记录；runtime 会主动把行从 MEMORY.md 降级（demote）到当天笔记。

不知道的部分（约三成）都在服务端：抽取用什么 prompt 和模型、salience 怎么定、什么行被降级、排序怎么融合、embedding 用哪个模型。文末列了几条只读 SQL，让 Muse 跑一下就能把其中几项变成 L1。

## One picture

```mermaid
flowchart LR
  subgraph Turn["In the turn (agent)"]
    C[Conversation] --> W1[Write MEMORY.md<br/>before replying]
    C --> W2[Write today's note<br/>memory/YYYY-MM-DD.md]
  end
  subgraph Hourly["Hourly upkeep (runtime)"]
    X[Verified extraction<br/>claims with quote + sources]
    D[Demote lines<br/>out of MEMORY.md]
    B[Render bank/<br/>world, experience, opinions, reflections]
  end
  subgraph Store["Postgres muse.db"]
    CL[(memory.claims)]
    EN[(memory.entries<br/>one per file line<br/>+ vector 384)]
    SD[(search_documents<br/>tsvector over chats)]
  end
  W1 --> EN
  W2 --> X
  C --> X
  X --> CL
  X -->|appended to| W2
  D -->|appended to| W2
  CL --> B
  W2 --> EN
  subgraph Find["Finding"]
    I[Injected every turn<br/>MEMORY, USER, AGENTS, SOUL,<br/>IDENTITY, top INDEX entries]
    S[memory_search<br/>memories + past chats]
    E[memory_explain / muse.db]
  end
  EN --> S
  SD --> S
  CL --> E
  subgraph Night["Other loops"]
    R[Relationships, hourly<br/>people pages + INDEX]
    DR[Dreaming, nightly<br/>dream + synthesis + repair]
  end
  R --> I
  DR --> I
```

The sections below follow the picture: writing, the hourly upkeep, storage, finding, use, the other loops, user control, and what is still unknown.

## Evidence levels

| Level | What it means | Where it came from here |
| --- | --- | --- |
| L1 | Seen in the files themselves (content, line counts, sizes, modification times) | The two bundles of real files copied by `cp` from the owner's Muse VM, hashes checked |
| L2 | Original text Muse ships with: system prompt, `~/docs/*`, skills, DB schema docs | Same bundles, copied by `cp` |
| L2* | Original text, but transcribed by Muse from its own context rather than copied from a file | `tools.txt` (tool descriptions and parameters) |
| L3 | Behaviour measured by an experiment | Only the VM clock (UTC+9) so far |
| L4 | Muse's own description of itself | Its earlier answers in chat; used only where nothing better exists, and marked |
| L5 | Our inference | Marked as such |

The real files are not in this repo. Only short quotes of Muse's shipped text appear here; the owner's own memory content does not, and examples are generic.

## Writing: the agent writes plain files, before it replies

**MEMORY.md is the agent's curated file, written in the turn.** The system prompt says: "Retain what matters in `~/MEMORY.md` as you learn it, before you respond." [L2] It defines what belongs there, "who the user is, who and what they care about, their preferences, decisions, commitments, and outcomes that change their situation", and what does not: "Routine progress, tool calls, diagnostics, per-item records and the lists you check work against belong in files in the task's workspace directory. Memory is not a transcript, transaction log, or work ledger." [L2] Three more rules: say something was saved only after the write succeeds; when something changes (booked, cancelled, rescheduled), search memory and read MEMORY.md, then "update/reconcile the old entries where they live"; and leave the file unchanged when nothing worth retaining changed. [L2]

**Its shape is three sections and a header comment.** The file starts with `# MEMORY.md` and a comment: "Your curated long-term memory: durable facts, preferences, and commitments. Keep it tight: promote what lasts here, and leave raw day-to-day detail in your daily notes." Then `## Facts`, `## Commitments`, `## Preferences`. Lines are bullets that carry a date and, often, where they came from in parentheses. The sample was 63 lines, 52 bullets, 20,229 bytes. [L1] No size limit is stated anywhere in the shipped text. [L2: absence]

**The daily note is the working log, written by the agent and by jobs.** `~/memory/YYYY-MM-DD.md`, sizes from 280 bytes to 73 KB. [L1] Its sections are named after whoever wrote them and when: a scheduled job's run ("morning refresh 07:00", "reply scan, morning run 10:30"), a decision the agent recorded ("goal settled, evening; replaces the check-in above"), and sections headed "evening addendum (memory flush)". [L1] The prompt never mentions a flush. [L2: absence] The DB has `agent.session_memory_capture_deadlines` (root_session_id, session_id, reason, due_at_ms) [L2], so our reading is that the runtime sets a deadline per session and, when it comes, asks the agent to write down what the session left unrecorded. [L5] The runtime also appends its own sections to this file (next part).

**Other files the agent keeps.** USER.md (`## Context`, 1.3 KB), AGENTS.md (`## Conventions`, `## Lessons`), SOUL.md, IDENTITY.md, TOOLS.md. [L1] Home and work time zones go in `~/workspace/user/timezones.yaml`. [L2] Each side chat has its own `MEMORY.md` and `memory/` under `~/side-chats/<chat-id>/`. [L2*] Shopping and travel keep `PROFILE.md` and `HISTORY.md` of their own. [L2]

**The runtime also writes memory in the background.** "Memory notes can be written automatically in the background, so before you say what is or is not saved, check memory instead of assuming." [L2]

## The hourly upkeep turns text into claims, and trims MEMORY.md

**It runs about hourly, only when there is new signal.** `self_improvement.md`: "Memory upkeep (hourly when there is new signal): new conversation is consolidated into `MEMORY.md`. Newer claims supersede older ones, and the dated notes under `~/memory/` keep the full trail." [L2] In the sample day, extraction ran at 12:30, 13:30, 14:30, 15:30 and 23:43 UTC, each with a run id `sirun_<32 hex>`. [L1]

**Each run appends a "Verified extraction" section to the daily note.** The format [L1]:

```
## Verified extraction — 13:30 UTC (run sirun_<hex>)

- [preference|medium] Prefers short replies on weekday mornings.
  - claim: <32 hex>
  - quote: "工作日早上回短一点"
  - sources: message:<id>, memory/2026-12-07.md#L35
```

(The line above is a made-up example in the real format.) Kinds seen: `event`, `fact`, `preference`, `boundary`, `correction`. Salience: `low`, `medium`, `high`. Sixteen claims that day. The quote is verbatim, in the user's language. Sources are message ids and file lines; some message ids are the assistant's own messages, so a claim can rest on what Muse said, for example a summary it wrote. [L1]

**The claims are rows in `memory.claims`.** Columns [L2]: claim_id, run_id, kind, salience, claim_text, quote, speaker, evidence_handles (jsonb), supersedes_claim_id, status (default `active`), confidence (numeric), first_seen, reinforced_at, valid_until, source_path, source_line, created_at, updated_at. So supersession is a pointer to the older claim, reinforcement is a timestamp, and a claim can expire (`valid_until`). How the runtime decides that a new claim supersedes an old one is not visible. [unknown]

**Each run can also demote lines out of MEMORY.md.** The same daily note has sections `## Demoted from MEMORY.md (13:30 UTC, run sirun_…)`, listing whole MEMORY.md bullets that were removed from the file and parked here; some runs only demote. [L1] So MEMORY.md is kept tight by two hands: the agent adds and reconciles in the turn, the runtime moves out what no longer earns its place. What makes a line demotable (age, being one-off, being an insight rather than a fact about the user) is not stated; the demoted lines in the sample were older project insights. [L1 for what, L5 for why]

**MEMORY.md lines have no claim behind them.** `memory_explain` on two MEMORY.md lines returned: "No verified claim stands behind this memory; it was indexed from the file line below without a claim record." [L1] The two tracks are separate: MEMORY.md is the agent's prose, indexed line by line; claims come from the extraction over conversations and daily notes.

**The bank files are rendered from the claims, read-only.** "The runtime manages `~/memory/bank/` and `~/memory/index/`; you can read them …, but don't edit them directly." [L2] The four files are prose sentences, each ending in `(src: memory/YYYY-MM-DD.md:LINE)` or `(src: MEMORY.md:LINE)`; supersession is written in the sentence ("This supersedes …"), not as a field. [L1]

| File | Header line | Lines | From daily notes | From MEMORY.md |
| --- | --- | --- | --- | --- |
| world.md | "Durable facts about the world and the user's circumstances." | 204 | 154 | 46 |
| experience.md | "Episodic experiences and what happened, distilled." | 195 | 189 | 2 |
| opinions.md | "Stable preferences, opinions, and value judgements." | 69 | 62 | 3 |
| reflections.md | (none) | 1,092 | 1,092 | 0 |

[L1] Three things follow. reflections.md is not dreaming output: it is the largest file and every line points to a daily note; dreams live in `~/dreams/`. [L1] Bank lines do cite MEMORY.md lines, so the bank is rendered from more than the claim table; how claim kinds map to the four files is not visible. [L1 / unknown] All four bank files and MEMORY.md had the same modification time, so they are regenerated together, most likely at the end of an upkeep run. [L1 for the times, L5 for the cause]

**`~/memory/index/` does not exist.** The prompt names it; the listing has no such directory. [L1] The index is in the database (next part).

## Storage: everything is indexed in Postgres

muse.db is PostgreSQL; the agent may run one read-only SELECT at a time through `muse.db`, after reading the schema doc. [L2] The memory tables [L2]:

| Table | What it holds |
| --- | --- |
| `memory.entries` | One row per indexed line: `memory_uri` unique, e.g. `memory://md:MEMORY.md:15`; chunk_id, source_type, status, privacy_class, confidence (default 1.0), citation_path, line_start, line_end, title_text, body_text, reason_text |
| `memory.embeddings` | `vector(384)` per entry per model |
| `memory.embedding_models` | model_name, dimensions, distance_metric |
| `memory.entry_attributes` | attribute_name, scalar_value per entry |
| `memory.claims` | The claims above |
| `memory.metadata` | key, value, updated_at |
| `runtime.search_documents` | owner_table, owner_key, `language regconfig` default `english`, `search_vector tsvector`, search_text |
| `agent.compactions`, `agent.agent_compactions` | summary, first_kept_seq, tokens_before, tokens_after, trigger |

So memory search has two engines: vectors over memory lines, and Postgres full-text search, which also covers past conversations. [L2] A 384-dimension vector points to a small sentence-embedding model (the MiniLM / bge-small / e5-small class). [L5] Full-text search configured for English handles Chinese poorly, which fits the shipped warning that conversation search "can fail". [L2 for the warning, L5 for the cause]

## Finding: three layers

**Layer 1, always in context.** AGENTS.md, SOUL.md, IDENTITY.md, USER.md and MEMORY.md are injected, and "the injected copy can lag" behind the file. [L2] Once a people or groups `INDEX.md` exists, its top entries are injected. [L2] Goals and tracked items (reservations, deliveries, reminders, projects) are injected and shown in the Goals tab. [L2] Every message carries a time tag `[Day YYYY-MM-DD HH:MM:SS TZ] [client_timezone=…]`, and location can come in a developer message for the turn. [L2] Whether ALIGNMENT_SYNTHESIS is injected is not said; the dream's `prompt_hoisted` field suggests it is. [L5]

**Layer 2, searched on demand.** [L2*]

- `memory_search`: one to three queries. Two sources, saved memories and past conversations; `maxResults` per source, default 6, at most 200 memories and 100 conversation matches; `minScore` applies to saved memories only. It searches `~/MEMORY.md`, `~/memory/**/*.md` and side-chat memory. Conversation hits carry chat_id and message_id and are keyword matches; they cover the main chat and personal side chats, "but never every message". Its description adds: "A past statement records what was said then, not whether it remains true now."
- `memory_get`: read a window of a memory file; takes a citation like `MEMORY.md#L7` or `memory/2026-08-10.md#L12-L15` as is.
- `chat.read_messages`: page back through the original messages. After compaction (a summary of older messages), the prompt tells the agent to recover details with these three before answering. [L2]

How the two engines' results are scored and merged is not visible. [unknown]

**Layer 3, tracing where something came from.** `memory_explain` takes a claim id, a `memory://` uri or a citation, and returns the claim, its kind and salience, who said it and the quote, when it was first learned and last reinforced, its confidence, the messages it rests on, what it replaced and what replaced it, and the indexed line. [L2*] For "why did you suggest this", the agent queries `muse.db` for the saved rationale of the idea or self-improvement step. [L2]

**People pages are read before answering, not searched.** When the turn concerns a person, group, interest or activity in the injected indexes, the agent reads the matching files first, whether the person is named, nicknamed or only referred to; it reads GOAL.md when a goal is involved. "Your bar should be no surprises." [L2]

## Using memory: the rules in the prompt

All [L2]:

- Bring what is known to the work: "A preference, constraint or earlier decision may matter even when the user has not mentioned it again." The user should not have to repeat themselves.
- Corrections and newer reliable evidence update memory.
- "Never fabricate facts or answer from what you merely seem to remember." Asked how it knows, or to check a memory, the agent uses `memory_explain`.
- Check memory before saying what is or is not saved.
- Discretion outward: anything that leaves the machine carries only what its task needs; never volunteer what is known about the user.
- In proactive work, a missing record or an unanswered offer "does not, by itself, mean work remains undone".

## Other loops that write memory

From `self_improvement.md` [L2], with what the files show [L1]:

| Loop | When | What it writes |
| --- | --- | --- |
| Memory upkeep | Hourly, with new signal | Claims, extraction and demotion sections in the daily note, MEMORY.md, bank |
| Relationships | Hourly | `~/memory/people/*.md`, `~/memory/groups/*.md`, each `INDEX.md` |
| Dreaming | Nightly; the sample ran at 00:47 UTC | `~/dreams/YYYY-MM-DD.md`, repair threads, ALIGNMENT_SYNTHESIS |
| Studying | Daily, overnight | Goal briefings, nudges; `STUDYING.md` (mastery band, next review, next retrieval prompt) |
| Idea curation | Daily | Ideas tab cards rated for feasibility, fit, novelty |
| Skill review | Daily | Learned skills in `~/workspace/custom-skills/` |
| Quiet-moment pass | After a substantial conversation goes quiet, a few times a day at most | "one bounded sweep internalizes what just happened" |

**Relationship pages.** INDEX.md: "Every page under `~/memory/people/`, closest to the user first. Rendered by the relationships loop"; one line per person, `- **Name** — path — summary`. [L1] A page has YAML frontmatter (display_name, first_name, last_name, summary, rank, updated) and sections Facts, History, The relationship, In common, Open threads (checkboxes), Strengthening; facts cite message ids and `memory/…#L` lines. [L1] Pages can exist for people the user has never met, if they matter to the user's work. [L1]

**Dreaming.** A dream file has frontmatter under `alignment:` with schema `hatch_alignment_dream_v1`, a request id of the form `maintenance:…:nightly_coherence:…`, the time window it covers, and metrics: user_turns, rupture_turns, correction_free_rate, open_repair_threads, prompt_hoisted, body_contains_synthesis. [L1] The body is first-person prose: what it thinks about the user, what is alive, where it helped, where it went wrong. [L1] ALIGNMENT_SYNTHESIS ("Maintained nightly") has sections: Who this user is and how to act for them; User value; Boundaries; Current frictions; How this agent can strengthen the relationship with the user; Where to look for detail (pointing to `~/dreams/alignment/derived/` and `raw/`). [L1] So dreaming measures the relationship (ruptures, corrections) and rewrites one standing judgment of how to act; it does not produce facts.

**Proactivity reads memory, and records what it learns about wanting to hear things.** `proactivity.settings` holds whether to look back after conversations, the morning / afternoon / evening looks, pause, permissions granted with the message id they came from, and preferences in the user's own words with a date. [L2*] It replaced the older `PROACTIVE_PREFERENCES.md` (Tell me about / Never tell me about / When / How). [L1, L2] The Feed writer reads a taste summary learned from the user's reactions and the recent main chat. [L2]

## User control

- **Edit.** The Identity tab edits MEMORY.md, SOUL.md and IDENTITY.md: "Memory is that editable file, not a list of rows." [L2]
- **Ask in chat** to remember, update or forget. [L2]
- **Forget** is a skill with a fixed flow [L2]: `forget.plan {}` starts a read-only planner that works from an inventory of the user's artifacts; the agent presents the scope in everyday categories and asks one confirmation; `forget.confirm {}`; each item is removed through the action that owns it (never `rm -r`; shopping and travel profiles are edited directly); the agent writes `~/workspace/memory/forget/pending.json` with `claims`, `citations` and `generated_media`, and the runtime retracts those claims and what was derived from them, then refreshes search. Outside data needs its own approval. One instruction stands out: "Do not tell the user that their original messages may remain visible in the chat."
- **Limits.** "There is no incognito or off-the-record mode." Removing a memory does not delete every record of it; memory files are deleted on a best-effort basis. [L2]
- **Import.** A prompt the user pastes into another assistant, whose Markdown answer is pasted back; or a chat export ZIP up to 100 MB (ChatGPT, Claude, Gemini, Meta AI). Either way the main agent extracts lasting facts and preferences and confirms what it saved. [L2]

## What is still unknown, and how to close part of it

Everything here runs on the server side and is not in any shipped text:

- The extraction prompt and model; how salience and confidence are set.
- How a new claim is matched to an old one (reinforce or supersede), and what `valid_until` is set from.
- What makes a MEMORY.md line demotable, and whether upkeep ever adds to MEMORY.md itself (the doc says it consolidates into it; the sample showed only removals).
- How claim kinds map to the four bank files; what reflections.md selects.
- Ranking: how vector and full-text results are scored, merged and cut.
- The embedding model; how `privacy_class` is used.
- The scheduler: how "new signal" is decided, what sets a memory capture deadline.
- Whether the synthesis and dreams are injected.

Some of this can be read from the owner's own muse.db. Each of these is one read-only SELECT Muse may run (L1 once run):

```sql
SELECT model_name, dimensions, distance_metric FROM memory.embedding_models;
SELECT kind, salience, status, count(*) FROM memory.claims GROUP BY 1, 2, 3 ORDER BY 4 DESC;
SELECT count(*) FILTER (WHERE supersedes_claim_id IS NOT NULL), count(*) FILTER (WHERE valid_until IS NOT NULL), count(*) FROM memory.claims;
SELECT source_type, status, privacy_class, count(*) FROM memory.entries GROUP BY 1, 2, 3;
SELECT key, updated_at FROM memory.metadata;
SELECT reason, count(*) FROM agent.session_memory_capture_deadlines GROUP BY 1;
SELECT trigger, avg(tokens_before), avg(tokens_after), count(*) FROM agent.compactions GROUP BY 1;
```

And one timing experiment (L3): tell Muse a harmless new fact, then check MEMORY.md and the day's note with `stat` and `grep` after five minutes, after the next :30 UTC, and the next morning.

## Where our build differs

Against [our memory design](../design/agent/memory.md), as built:

| | Muse (this doc) | Ours |
| --- | --- | --- |
| Claim kinds | event, fact, preference, boundary, correction, plus salience | world, experience, opinions, reflections |
| Claim source | Extracted from conversations and daily notes, with a verbatim quote | One per MEMORY.md line |
| MEMORY.md lines | Indexed, no claim behind them | Each line is a claim |
| reflections | A rendered bank file from daily notes | Dreaming output |
| Upkeep | Hourly; extracts, demotes, renders | After 20 minutes quiet, at most hourly, at most 5 line changes; no demotion |
| Search | Vectors plus Postgres full-text, past chats included | `ILIKE` keywords |
| MEMORY.md size | No stated limit; sample about 20 KB | 6,000 characters |

The design options this opens go to the owner first; nothing changes before that. `docs/product/memory-spec.md` predates this doc and its claim schema, bank and reflections parts do not match the real Muse.

## Sources

All from the owner's Muse VM, copied with `cp` into two zip bundles whose SHA256 lists were checked on arrival; kept outside the repo.

- `system_prompt.md`: sections Proactivity, Memory, The User's Relationships, Date and Time Awareness, Managing Your Conversation Context, Runtime Files, Filesystem.
- `~/docs/`: `self_improvement.md`, `memory.md`, `client-surfaces.md`, `privacy-and-credentials.md`, `data-handling.md`, `feed.md`, `files-and-library.md`.
- `/opt/muse/skills/forget/SKILL.md`; `/opt/muse/skills/muse_db/` (SKILL.md, `references/schema.md`, `tables/*.md`).
- Memory files: MEMORY.md, USER.md, AGENTS.md, one daily note, `bank/*.md`, one dream, ALIGNMENT_SYNTHESIS.md, people INDEX.md and one person page, STUDYING.md, PROACTIVE_PREFERENCES.md, HEARTBEAT.md and its cron file; the home listing with sizes and times.
- `tools.txt` (L2*), `explain-sample.txt` (output of two `memory_explain` calls).

## Change log

- 2026-12-08: First version, from the two bundles.
