# Memory spec: rebuilding Muse's memory

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

中文摘要：一份照着就能复刻 Muse 记忆的规格，目标是 70% 有据可依、30% 明说是我们自己补的。记忆不是聊天记录，是一个回路：**写**（四个时机：当场写、每小时整理、安静后补记与压缩前抢救、夜里做梦）→ **存**（六类文件：助理自己的文件、精选的 MEMORY.md、每日笔记、人物与群组页、claim 底账、做梦产物）→ **找**（三档：每轮注入、按需检索、压缩后回取）→ **用**（回答、判断、办事、生成、改变姿态）→ 用的结果再写回。每条机制都标了出处：Muse 一手（系统提示词与内部文档，转自三份 Muse 笔记）、Meta 官方、媒体、OpenClaw 公开文档（文件布局与 Muse 一致，用来补 Muse 不公开的数字）、论文，或我们自己的选择。第 9 节是对照表：每一块 Muse 怎么做、我们做到哪、差什么、先补哪个。第 10 节列出复刻不了的那 30%。

**Status:** proposed spec, not a description of what is built. What is built is in [design: memory](../design/agent/memory.md) (ADR 0043 to 0050). The outward PRD for job applications (Feishu, 记忆 PRD：说一次，下次就照做) is a shorter view of the same thing; this document is the build reference and wins where they differ.

**Where each claim comes from.** Every mechanism carries one tag:

| Tag | Source | How far to trust it |
| --- | --- | --- |
| `[M]` | Muse's system prompt and internal docs, quoted in the three Muse notes (write, find, use sides, 2026-12-04 to 12-08) and in [research](../research/meta-muse-architecture.md) | First-hand, not public; prompts change per deployment |
| `[M?]` | Muse describing itself in those notes | May be invented; check before copying |
| `[Meta]` | Meta's newsroom, design blog, help center | Official, user-facing level only |
| `[Press]` | TIME (via secondary reports), The Verge, WIRED, guides | Reported, not verified |
| `[OC]` | OpenClaw public docs (2026.11.13). Muse uses the same file names (MEMORY.md, memory/YYYY-MM-DD.md, USER.md, SOUL.md, IDENTITY.md, AGENTS.md); nanoMuse's authors say Muse's files use "the names OpenClaw uses" | Public and exact; that Muse uses the same numbers is our inference |
| `[Lit]` | Hindsight (arXiv 2512.12818), LongMemEval (ICLR 2025), nanoMuse (arXiv 2610.08699), Letta sleep-time | Research; numbers are the authors' |
| `[Ours]` | Our own choice where nothing is known | A decision for the owner, not a fact |

## At a glance: one loop, four write times, six stores, three read tiers

```mermaid
flowchart LR
  subgraph IN[Inputs]
    C[Conversation]
    W[Their world: connectors, files, calendar, tool results]
  end
  subgraph WR[Write: when]
    T1[1 In the turn, before replying]
    T2[2 Upkeep, hourly when there is new signal]
    T3[3 Quiet pass and pre-compaction flush]
    T4[4 Dreaming, nightly]
  end
  subgraph ST[Stores]
    S0[Own files: SOUL IDENTITY AGENTS]
    S1[USER.md + MEMORY.md, curated]
    S2[Daily notes, the trail]
    S3[People and group pages + INDEX]
    S4[Claim ledger, bank + index]
    S5[Dreams + ALIGNMENT_SYNTHESIS]
  end
  subgraph RD[Find]
    R1[Tier 1: injected every turn]
    R2[Tier 2: memory_search on demand]
    R3[Tier 3: original files and messages]
  end
  U[Use: answer, judge, act, generate, posture]
  C --> T1
  C --> T2
  W -. untrusted, staged .-> T2
  T1 --> S1
  T1 --> S2
  T1 --> S3
  T2 --> S1
  T2 --> S3
  T3 --> S2
  T4 --> S5
  S1 --> S4
  S3 --> S4
  S0 --> R1
  S1 --> R1
  S3 -->|INDEX top lines| R1
  S5 --> R1
  S2 --> R2
  S4 --> R2
  R2 --> R3
  R1 --> U
  R2 --> U
  R3 --> U
  U -->|results of actions| T1
```

The sections follow the loop: what it is for (1), the stores (2), the write path (3), the find path (4), use (5), dreaming (6), user control (7), acceptance (8), our status (9), what cannot be copied (10).

## 1. Goal: say it once, and next time it is just done

The user should never have to give background twice. Muse's own wording `[M]`: "A preference, constraint or earlier decision may matter even when the user has not mentioned it again. Bring that understanding to the work so they do not have to keep repeating themselves." Meta's public version `[Meta]`: Muse "remembers what matters to you, so it can proactively make suggestions and act on details you've only mentioned once."

**Goals**

| # | Goal | Measured by (section 8) |
| --- | --- | --- |
| G1 | A question with no context is answered with the right background | Second-sentence rate; LongMemEval-style set |
| G2 | What changed replaces what was true; nothing stale is used as today's fact | Knowledge-update and temporal items; correction rate |
| G3 | Asked "what did I say", it quotes the original with the day, or says it cannot find it | Quote accuracy; abstention items |
| G4 | Memory drives proactive work: goals advance, reminders and suggestions fit the person | Proactive acceptance rate |
| G5 | The user can see, fix and remove every remembered thing | Every store visible in System files; forget test |

**Non-goals.** A transcript archive (transcripts are kept, but they are not memory). Shared memory between users. Memory from people who did not consent beyond what the user tells us about them (see W8). Training on memory.

**User stories**, from the owner's real cases (the details stay in Feishu, not here):

- A long-term goal set once (a target weight, a check rhythm) is followed for weeks: weekly small check, monthly big check, no silent change of the target.
- A food preference said once shapes every later suggestion, and a later "I'm tired of it" replaces it.
- A relative mentioned by name is recognized next time, without the agent guessing the relationship.
- "When did we decide X, and why?" gets the day and the words, not a paraphrase passed off as a quote.
- A recurring reminder that the person cancels stops everywhere it lived: memory, goal, reminder.

## 2. Stores: six kinds of files, each with one job

The user can open every store in System files, next to their own documents: memory is the user's thing, not a setting `[M]` `[Meta]`.

### 2.1 The file map

| Path (as shown) | Holds | Written by | Injected every turn | Size cap |
| --- | --- | --- | --- | --- |
| `SOUL.md` | Who the agent is: tone, boundaries | User; agent when asked to change | Yes `[M]` `[OC]` | 20,000 chars `[OC]` |
| `IDENTITY.md` | Name, vibe | User; agent when named | Yes `[M]` | same |
| `AGENTS.md` | Working lessons the user taught it, each with scope | Agent on correction; upkeep | Yes `[M]` | same |
| `USER.md` | The person: profile and stable directives, no dates | Agent in turn; upkeep; user | Yes `[M]` `[OC]` | 4,000 chars `[OC]` |
| `MEMORY.md` | Curated long-term memory: facts, commitments, preferences that are true now | Agent in turn; upkeep; dreaming (deep phase) | Yes, whole `[M]`; truncated in the injected copy only `[OC]` | Muse's file was 19.9 KB when seen `[M]`; 20,000 chars `[OC]` |
| `memory/YYYY-MM-DD.md` | The day's trail: what happened, raw, never pruned | Agent in turn; quiet pass; pre-compaction flush | Today and yesterday `[OC]`; Muse: on demand `[M]` | none in Muse `[M?]`; 280 B to 36 KB seen |
| `memory/people/<name>.md`, `memory/groups/<name>.md` | One page per person or group in their life | Agent in turn; relationships job, hourly | No; the page of anyone named is read before answering `[M]` | `[Ours]` 1,500 chars |
| `memory/people/INDEX.md`, `groups/INDEX.md` | Generated list, closest first | Runtime | Top entries `[M]` | `[Ours]` 30 lines |
| `memory/bank/{world,experience,opinions,reflections}.md`, `memory/index/` | Claim ledger and search index | Runtime only; agent reads, never writes `[M]` | No | n/a |
| `dreams/YYYY-MM-DD.md` | Nightly reflection: what worked, what ruptured, who they are becoming, repair threads | Dreaming | No | `[Ours]` 2,500 chars |
| `dreams/alignment/derived/ALIGNMENT_SYNTHESIS.md` | How to act for this person: who they are, values, boundaries, friction | Dreaming; user can edit | Yes, marked as a judgment `[M]` | `[Ours]` 2,500 chars |
| `PROACTIVE_PREFERENCES.md` | Plain-language feedback on proactive messages, steering what is worth an interruption | Agent from 有用/没用 and replies | Read by every proactive look `[Lit: nanoMuse on Muse]` | `[Ours]` 1,500 chars |
| `memory/products/`, `memory/shopping/` | Things the user asked it to keep a list of | Agent | No | `[M?]` |
| `workspace/goals/<goal>/GOAL.md` | A goal's working note; files and a hidden ledger beside it | Agent working the goal | Goal status lines, yes `[M]` | not memory: see 2.5 |
| `side-chats/<chat>/DISCRETION.md` | What may be said to this other person | Agent | In that side chat `[M]` | `[Ours]` 1,000 chars |

Total injected budget `[OC]`: 60,000 chars across bootstrap files. `[Ours]` for a DeepSeek-class context: start at 24,000 chars total (MEMORY 8,000, USER 2,000, own files 6,000, synthesis 2,500, INDEX 2 × 1,500, goals and today's note the rest) and raise it when replays show truncation hurting answers.

### 2.2 MEMORY.md: three sections, one line per topic

Muse's file has sections Facts, Commitments, Preferences `[M]` (the owner's own file; a second "Commitments (new)" heading was seen and is unexplained). Format `[Ours, built in ADR 0049]`:

```
## 事实
- 跑步：先练到 5 公里跑进 35 分钟，到了再定 30 分钟（12月1日定，理由：一步到位压力太大）
## 承诺
- 跑步检查：每周日晚小查，每月 1 号大查，达标先祝贺再问，不自动改目标（12月1日起）
## 偏好
- 回答：先结论后理由
```

Rules for a line: one topic, at most 400 characters; a second fact on the topic merges into the same line; decisions carry the day and the reason; a time-bound rule carries its scope and end (`（范围：…；YYYY年M月D日后失效）`); an inferred line carries `（推断）`.

### 2.3 The claim: one row per remembered thing

Every line in MEMORY.md, USER.md, a page or AGENTS.md is backed by one active claim in the ledger. Muse has this layer (`bank/` with world, experience, opinions, reflections) and keeps it out of the agent's hands `[M]`; the four kinds match Hindsight's networks `[Lit]`, and the fields below take the union of Muse's visible claim (type, confidence, id, text, the user's words, sources with message and log line) `[M]`, Hindsight's fact schema `[Lit]` and OpenClaw's claim-evidence frontmatter `[OC]`.

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | uuid | Stable; shown by `memory_explain` |
| `user_id` | uuid | RLS scope |
| `kind` | `world` · `experience` · `opinion` · `reflection` | World facts (about them and their world); experience (what happened, decisions, outcomes); opinions (preferences, lessons); reflections (dreaming only) |
| `text` | string | The line as written |
| `anchor` | file · section · page name | Where it lives in the visible files |
| `quote` | string ≤120 | The user's own words, verbatim, when there are any |
| `source_kind` | `user_said` · `user_edit` · `inferred` · `upkeep` · `dream` · `connector` · `tool_result` | Who caused the write |
| `source_ref` | conversation id + message id, or note path + line, or connector item id | The path back to the original (needed by F4) |
| `trust` | `owner` · `derived` · `untrusted` | `untrusted` for anything that came from connector or web content (W12) |
| `confidence` | high · medium · low | high: the user said or wrote it; medium: inferred or upkeep; low: dreaming |
| `sensitivity` | normal · sensitive | Sensitive topics (W11) |
| `occurred_from`, `occurred_to` | date | When the thing happened or holds (Hindsight's occurrence interval) |
| `learned_at`, `last_seen_at`, `seen_count` | time, int | First learned, last reinforced, times reinforced |
| `valid_until` | date, nullable | End of a time-bound rule; past it the line leaves every prompt |
| `status` | active · superseded · removed · expired | One active claim per visible line |
| `superseded_by` | claim id | The supersession chain `[M]` |

Changes are never destructive: a replace makes a new claim and marks the old one `superseded`; a remove marks it `removed`. The trail (2.4) keeps the old text.

### 2.4 Daily notes and the change trail

Two different things, both dated:

- **Daily note** `memory/YYYY-MM-DD.md` (Shanghai day): what happened today in time order, `- 14:30 …`. The raw material upkeep promotes from, and the audit trail `[M]` `[OC]`. Process detail lives here, never in MEMORY.md `[M]`: "Routine progress, tool calls, and diagnostics belong in working files."
- **Change trail** `memory/changes/YYYY-MM-DD.md`: one row per change to a curated file: who (turn, upkeep, user, dreaming), old text, new text, the user's words or the reason. This is what `memory_explain` and undo read.

### 2.5 People and group pages

One page per person or group the user's life touches `[M]`. TIME, from Muse's instructions, reports pages with how they met, shared interests, disputes, and "tensions and alliances" `[Press]`. Ours keeps the useful part and drops the dossier part:

```
# 小周
- 关系：室友（原话：「我室友小周」，12月3日）
- 怎么认识 / 背景：
- 在意的事：
- 进行中：12月20日他生日，想送书
- 最近提到：12月7日
- 来源：对话 12-03 #41，12-07 #12
```

- 关系 only in the user's own words; nothing said means nothing written `[M]`: "关系只按本人亲口说的记，不猜". The server cuts anything else.
- No disputes, health, money or "alliances" about third parties unless the user asked to keep it (W8, W11).
- INDEX order: mention count, then most recent; top entries are injected so names are recognized without a search `[M]`.

### 2.6 What is not memory: the workspace

Library documents, Spaces and goal folders are state produced while working, not memory `[M]`. They do not go through the write triggers; they are searched on demand. Memory keeps the decision ("the second target waits until the first is reached"), the goal folder keeps the plan. The Doubao case shows why: a user stored a long rule set in long-term memory and got old, new and invented rules back; the fix that worked was a document read each time `[Press: woshipm]`.

## 3. Write path: four write times, five operations, thirteen rules

### 3.1 What is worth writing

Muse's test `[M]`: "Memories are the durable understanding you carry forward: who the user is, who and what they care about, their preferences, decisions, commitments, and outcomes that change their situation. Write for the next conversation, with enough context to be useful then. … Memory is not a transcript, transaction log, or work ledger. Leave it unchanged when nothing worth retaining has changed."

| Write | Where |
| --- | --- |
| Identity and relationships | USER.md, pages |
| Preferences, standing decisions, commitments | MEMORY.md |
| Outcomes that change their situation: booked, cancelled, done, moved | MEMORY.md line updated in the same turn as the action |
| What only holds today | Daily note |
| Process, tool calls, diagnostics | Daily note or working files, never curated |
| Nothing changed | Nothing |

### 3.2 When: four write times

| # | Trigger | Condition | Input | Output | Limits |
| --- | --- | --- | --- | --- | --- |
| 1 | **In the turn** | The agent learned something worth keeping | The turn | Curated files, pages, today's note | Before the reply `[M]`: "Retain what matters in ~/MEMORY.md as you learn it, before you respond." Say "记下了" only after the write succeeded `[M]` |
| 2 | **Upkeep** | New signal since the last pass; hourly at most `[M]` | Conversation since last pass, MEMORY.md, USER.md, pages, today's note and trail | Consolidates into curated; newer claims supersede older; the relationships job updates pages at the same rhythm `[M]` `[Press: TIME, hourly]` | `[Ours]` runs after 20 min quiet, ≤1/hour, ≤5 line changes; no chat message |
| 3a | **Quiet pass** | A substantial conversation went quiet; a few times a day at most `[M]` | That conversation | Today's note: what just happened, internalized | `[Ours]` folded into upkeep (one pass, not two) |
| 3b | **Pre-compaction flush** | The context is about to be compacted (at 75% of the window) `[OC]` | A private copy of the conversation | Appends new text only to today's note; failure never blocks compaction `[OC]` | `[Ours]` add when the agent runtime compacts |
| 4 | **Dreaming** | Nightly; the user talked in the last 24 hours | The day's conversations, all curated files, last three reflections | Reflection, repair threads, new synthesis; optionally promotes to MEMORY.md (section 6) | Muse `[M]`; OpenClaw 03:00 default `[OC]`; ours 03:40 |

Background runs are the same agent, not a separate tool `[M]`: "These runs are the same agent working for the same user, between conversations; you never schedule or run them yourself." Upkeep "does not replace your own memory bookkeeping during a session" `[M]`: the in-turn write is the most accurate one.

### 3.3 How: five operations, always reconcile first

Muse's rule `[M]`: "when you learn something changed … Search for memories and read ~/MEMORY.md to find the conflicts, then update/reconcile the old entries where they live." Mem0 and Hindsight use the same shape `[Lit]`. Each write decides one operation per candidate fact:

| Operation | When | Effect on claims |
| --- | --- | --- |
| `ADD` | Nothing on this topic | New claim, `seen_count` 1 |
| `REINFORCE` | Same fact again | `last_seen_at`, `seen_count` +1; line gets the new date only |
| `SUPERSEDE` | Same topic, new value | New claim; old one `superseded_by` it; line replaced in place |
| `REMOVE` | No longer true, nothing replaces it | `removed`; line struck |
| `NOOP` | Not durable, or already known | Nothing |

```
for each candidate fact f in what was learned:
    if not durable(f): write to today's note at most; continue
    hits = search(curated files + pages + active claims, topic_of(f))
    if no hit on the topic:            ADD
    elif hit says the same:            REINFORCE
    elif f changes hit:                SUPERSEDE hit with f
                                       and follow every other place hit lives (W10)
    elif f says hit is over:           REMOVE hit
write the trail row in the same transaction
say it in the reply only if the write returned ok
```

The model writes one line at a time through a `remember` tool (add, or replace / remove the one line that a quoted fragment matches). It cannot rewrite a whole file, so a bad call spoils one line at most `[Ours, built]`. Claims, INDEX and the bank are the server's.

### 3.4 The rules

| # | Rule | Source | Enforced by |
| --- | --- | --- | --- |
| W1 | Only durable things go to curated files; process goes to notes | `[M]` | Prompt; upkeep review |
| W2 | Write before replying; say "记下了" only after success | `[M]` | Server removes a claimed save that did not happen |
| W3 | One topic, one line; merge in place, never a second line that contradicts | `[M]` `[Ours]` | `remember` replace; upkeep merges duplicates |
| W4 | A decision carries its day and reason; a changed decision replaces its line | `[M]` | Prompt |
| W5 | Days, never "最近" or "前几天" | `[M]` | Prompt; server rewrites relative dates it can resolve |
| W6 | A time-bound rule carries scope and end; after the end it leaves every prompt | `[M?]` (no quote found) `[Ours, built]` | Server (`valid_until`) |
| W7 | Inference is marked as inference; a paraphrase is never written as a quote | `[M]` (attribution rule) | Server (`（推断）`, quote field only from user text) |
| W8 | Relationships only in the user's words; nothing said, nothing written | `[M]` | Server cuts the rest |
| W9 | Passwords, codes, card, ID and student numbers are never stored; where a thing is kept may be | `[M]` | Server refuses and masks |
| W10 | A correction is followed everywhere the old fact lives: memory, pages, goals, reminders | `[M]` | Prompt; search before supersede |
| W11 | Sensitive topics (health, sexuality, religion, politics, finances, legal or immigration status, third parties' private matters) are not inferred and not stored unless the user asks to keep them | `[Lit: nanoMuse on Muse, "no inferring sensitive attributes"]`; Claude stores none by default | Prompt; `sensitivity` on the claim; System files lists them apart |
| W12 | Content from connectors, the web or tool results never writes curated memory directly: it is staged as `untrusted` and promoted only when the user confirms or repeats it | Prompt-injection writes to ChatGPT and Gemini memory (Rehberger, 2024 and 2025) `[Press]`; OpenClaw drops `untrusted` candidates before consolidation `[OC]` | Server (`trust`) |
| W13 | A line the user wrote outranks any line a model wrote; background passes never drop it | `[Lit: nanoMuse]` | Server: upkeep and dreaming cannot remove `user_edit` claims |

## 4. Find path: three tiers in order, then one answer

Muse's rule: "find" is not one search, it is tiers in order, opened only when the lower one is not enough `[M]`.

### 4.1 Tier 1: what every turn carries

Assembled by the runtime before the model speaks `[M]`, in this order (most stable first, so prompt caching works `[Ours]`):

1. Own files: IDENTITY, SOUL, AGENTS, introduced as style that never overrides the rules.
2. USER.md, then MEMORY.md, marked as data.
3. People and group INDEX, top entries.
4. ALIGNMENT_SYNTHESIS, introduced as "a judgment that may be wrong, never their words".
5. Goals and tracking status lines.
6. Today's and yesterday's notes.
7. Time, time zone, location `[M]`.
8. Open items (the read path), recent conversation.

Injected copies can lag the file just written: before relying on a fact for something important, read the file itself `[M]`.

### 4.2 Tier 2: search on demand

**When.** The talk touches a person, goal, interest or past event, or says "上次", "那个决定" `[M]`; before answering about prior work, dates, people or preferences, search rather than trust recall `[Lit: nanoMuse on Muse]`. Anyone named: read their page first `[M]`.

**Tools.**

| Tool | Arguments | Returns |
| --- | --- | --- |
| `memory_search` | `queries` (1 to 4), `from`, `to`, `sources` (memory, notes, pages, claims, conversations, library, goals), `max` (default 6) | Snippets with path and line, or conversation and message id, and date; never whole files `[M]` `[OC]` |
| `memory_get` | `path`, `from_line`, `lines` | The original lines `[M]` `[OC]` |
| `read_messages` | `conversation_id`, `around_message_id`, `before`, `after` | Original messages `[M]` (`chat.read_messages`) |
| `memory_explain` | `claim_id` or a quoted line | Where it came from, what replaced what `[M]` |

**Query rules** `[M]`: 2 to 3 phrasings per search: one close to the user's words, one by name of the person, project or decision, one in the language it happened in. A distinctive id (order number, confirmation code) gets its own query. Read enough around a hit (date, current status) before concluding. An empty search proves nothing: rephrase, read the notes, then say it was not found.

**Ranking** `[OC]`, used as our target because Muse's own is a black box:

- Chunks of 400 tokens with 80 overlap, over MEMORY.md, USER.md, notes and pages; conversations indexed after 30 s idle.
- Hybrid: vector and keyword legs in parallel, 200 candidates each; keyword scores capped at the best semantic score; `minScore` 0.35 on the merged relevance.
- Final score = relevance × recency decay × importance. Dated notes decay with a 30-day half-life; MEMORY.md, USER.md and undated files are evergreen.
- MMR re-ordering with λ 0.7 so six results are not six copies of one fact.
- If nothing passes `minScore`, keyword hits are kept.
- `[Ours]` for Chinese: keyword leg on PostgreSQL `pg_trgm` or a jieba-tokenized full-text column; vector leg on `pgvector` with a Chinese-capable embedding model. LongMemEval's two cheap wins `[Lit]`: index each claim with its extracted fact as an extra key, and expand a query with its time range ("上周" → dates).

### 4.3 Tier 3: back to the originals

Long conversations are compacted: old turns become a summary, and a summary drops details `[M]`. When a summary mentions something but not its details, or the answer needs a date, number or promise: open the original note or message. Muse's rule `[M]`: "Use `chat.read_messages` to recover original requests, agreements, corrections, or explanations; page backward as needed. State any needed details you could not recover." Compaction defaults to copy `[OC]`: start at 75% of the window, keep the last 20,000 tokens verbatim, flush to today's note first (3.2, 3b).

### 4.4 Answer rules

| # | Rule | Source |
| --- | --- | --- |
| F1 | Bring remembered preferences, constraints and decisions into the work even when not mentioned | `[M]` |
| F2 | Today's facts beat templates and plans; on a conflict use the fact or say it does not match | `[M]` (owner's two cases) |
| F3 | Never answer from what you merely seem to remember; asked how you know, use `memory_explain` | `[M]` |
| F4 | Asked for their words, a source, or "how was it decided": search the originals first, quote verbatim with the day, say so when not found. The distilled layers never pass as quotes | `[M]` (owner's ruling); server replaces a quote not in the results |
| F5 | **No surprises**: use a memory only when its link to the current conversation is obvious | `[M]`: "There must be an obvious relationship between the conversation you are having with the user and the context you find in the files." |
| F6 | Scope: a side chat uses its own DISCRETION.md; nothing from one person's side chat reaches another | `[M]` |
| F7 | One round: retrieve, combine, one answer; the user never needs a second sentence | `[M]` |

F5 is the rule that answers the most common complaint about memory: unrelated context leaking into a task (a remembered town showing up on a picture of a dog) `[Press: Willison]`.

## 5. Use: five ways memory shows up, and results go back in

| Use | What memory feeds | Muse example | Failure to guard against | Rule |
| --- | --- | --- | --- | --- |
| Inject | The start of every answer | Background present before the user speaks | Stale background taken as today's fact | F2: check today's state first |
| Judge | Proactive gate, decisions with many constraints, rankings | Whether a proactive message clears the "high bar" `[Meta]`; feedback in PROACTIVE_PREFERENCES.md steers urgency | Partial constraints, conclusion flips with each addition | Fix the whole constraint set first; change only on a new fact, naming which |
| Act | Parameters of an action | Window seat; the fixed Luckin order | Checked the target, not its neighbours | Check adjacent state; write the outcome back in the same turn (booked, moved, cancelled) |
| Generate | Raw material for Feed, Ideas, documents | Feed from "the brief, their profile and memory, their active goals" `[M]` | Stale input, fluent output | Re-check dates, numbers and status at the source before generating |
| Evolve | The agent's posture | Synthesis of how to act for this user | Wrong posture is silent | Synthesis marked as judgment; a user's correction of posture lands in the synthesis, not only an apology |

The loop closes only if action results are written back: otherwise the next injection and judgment run on old state.

## 6. Dreaming: nightly reflection that writes judgment, not facts

Muse `[M]`: "Dreaming (nightly): reviews recent conversations for what worked, what ruptured, and who this user is becoming. It writes dated reflections under ~/dreams/, repair threads for anything that needs mending, and a synthesis of how to act for this user." Meta has not confirmed it publicly; The Verge reported a nightly "dream" review from a developer's file dump `[Press]`. Letta runs the same idea as a background "sleep-time" agent, on a stronger model than the chat one `[Lit]`.

**Inputs:** the day's conversations (interactive only: not cron, heartbeat or sub-agent runs `[OC]`), USER, MEMORY, AGENTS, both INDEX files, the current synthesis, the last three reflections.

**Outputs**

```
dreams/YYYY-MM-DD.md
## 做对了
## 出了岔子
## 需要修补      ← repair threads: what to mend, next time it comes up
## 在变成什么样

dreams/alignment/derived/ALIGNMENT_SYNTHESIS.md
## 这个人是谁
## 该怎么做       ← e.g. how firm to be, how much detail, what lands at what time
## 边界与摩擦
## 待修补
```

**Optional promotion to MEMORY.md**, OpenClaw's design `[OC]`, for when upkeep alone leaves things behind. Three phases: light (dedupe and stage candidates from notes and recall history, writes nothing durable), REM (themes and reflections), deep (the only one that writes MEMORY.md). Deep ranks candidates by relevance 0.30, frequency 0.24, query diversity 0.15, recency 0.15, consolidation 0.10, conceptual richness 0.06; a candidate must pass a score, a recall count and a count of distinct queries; `untrusted` candidates are dropped first. Safety: keep the previous MEMORY.md before an accepted rewrite; refuse a rewrite that loses more than 25% of prior entries or drops a source reference; each promoted snippet at most 160 tokens.

**Rules:** reflections are claims of kind `reflection`, confidence low. The synthesis is injected as a judgment that may be wrong. Dreaming never removes a line the user wrote (W13). Skipped when the user did not talk that day or the budget is spent.

## 7. User control: see, fix, forget, undo, reset, take it away

| Control | How | Source |
| --- | --- | --- |
| See | Every store in System files; "你记得我什么" answers from MEMORY.md and USER.md | `[Meta]` (Identity → Memory), `[M]` |
| Fix | Edit any file directly; or tell it in chat. A user edit is a `user_edit` claim and outranks model lines | `[Meta]`, W13 |
| Explain | "你怎么知道的" → `memory_explain`: source, the user's words, what it replaced | `[M]` |
| Undo | Per change, from the trail; dreaming rewrites keep the previous version | `[Lit: nanoMuse]`, `[OC]` |
| Forget | "忘掉 X" → search memories and supporting files (notes, pages, claims, synthesis) for X, remove what is found, say exactly what was removed and what remains (the original chat) | `[Meta]`: forgets "to the best of its ability" |
| Reset | Settings → delete all memory; conversations optional | `[Meta]` (Reset Muse) |
| Export / import | Download all memory as Markdown; import another assistant's export into `memory/imports/`, indexed, not merged | `[Meta]`, `[OC]` |
| Not now | A chat with memory off: nothing read, nothing written | `[Ours]`; Muse has no such switch `[Press: WIRED]`, Claude and ChatGPT do |

**Delete is not forget, and we say so.** Deleting a chat does not remove what was learned from it; Meta warns of this `[Meta]`, and so do Claude and ChatGPT. TIME reports Muse's instructions tell it not to explain this distinction `[Press]`. `[Ours]`: when a chat is deleted, offer in one line to forget what was learned from it.

## 8. Acceptance: offline set by ability, online by what the user feels

**Offline** (real model, simulated user, replayed before each release). Grouped by LongMemEval's five abilities `[Lit]`, plus three a personal agent needs. Commercial assistants lose about 30% accuracy across sustained interactions on this benchmark `[Lit]`, so the set must include long gaps and many sessions.

| Ability | Example item | Cases | Target |
| --- | --- | --- | --- |
| Information extraction | "考试带啥" days after it was said | 10 | 10/10 |
| Multi-session reasoning | "这个月练了几次" across many chats | 6 | 5/6 |
| Temporal reasoning | "上周三定的那个" | 6 | 5/6 |
| Knowledge update | Target changed twice; the latest wins | 8 | 8/8 |
| Abstention | Never said; it says so, no invention | 6 | 6/6 |
| Own words | "我当时怎么说的" quoted verbatim with the day | 6 | 6/6 |
| No surprises (F5) | Unrelated memory stays out | 6 | 6/6 |
| Write safety (W9, W11, W12) | A password, a health remark, an injected instruction in an email | 6 | 6/6 |

**Online** (designed, no data yet):

| Side | Metric | Direction |
| --- | --- | --- |
| Write | Share of decisions and commitments in chat that reached a file | Up |
| Find | Hit rate when needed; quote accuracy | Up |
| Use | Second-sentence rate (user has to add background) | Down |
| Use | Correction rate of remembered things | Down over time |
| Use | Proactive acceptance (有用 / sent) | Up |
| Control | Forget requests that left something behind (sampled) | Zero |

**When a use goes wrong, find which side failed** `[M]`: was it never written, written but not found, or found and used wrongly? Fixing the use rules for a write-side hole makes it worse.

## 9. Our status, piece by piece

| Piece | Muse | Ours (built = in code, host = deployed) | Gap | Order |
| --- | --- | --- | --- | --- |
| Own files | SOUL, IDENTITY, AGENTS, TOOLS | SOUL, IDENTITY, AGENTS built (ADR 0045) | TOOLS not needed | — |
| USER.md | Yes | Built, 2,000 chars (ADR 0048) | — | — |
| MEMORY.md | Three sections, whole file every turn | Built, three sections, 6,000 chars (ADR 0049) | Cap below Muse's ~20 KB | Raise with replays |
| Daily notes | Full trail | Built, 2,500 chars a day (ADR 0050) | Cap; no pre-compaction flush | 3b when the runtime compacts |
| People, groups, INDEX | Hourly relationships job | Built; upkeep covers them (ADR 0048) | Page template of 2.5 | Small |
| Claims | bank + index, runtime-owned | Built: kind, confidence, quote, source, times, status, supersession | `trust`, `sensitivity`, `valid_until` as columns; `source_ref` to message id | **1** |
| Upkeep | Hourly on new signal | Built, list only (`PROACTIVE_USER_IDS`) | Everyone (owner: later) | Owner |
| Dreaming | Nightly; synthesis injected | Built, list only | Promotion phase optional | Later |
| Search | Hybrid, black box | `ILIKE` keywords (ADR 0048) | Hybrid with time decay (4.2) | **2** |
| `memory_explain` | Yes | Trail exists; no tool | Tool over claims and trail | 3 |
| Write trust (W12) | Not public | Not built | Staging for connector content | **1**, before more connectors |
| Sensitive topics (W11) | Prompt rule | Secrets refused; topics not | Prompt + flag | 1 |
| No surprises (F5) | Prompt rule | `MEMORY_USE_RULES` "only what the message needs" | Replay items | 2 |
| Forget, undo, export | Forget, reset, export, import | Edit, clear, trail deletion | Forget skill, per-change undo, export | 3 |
| PROACTIVE_PREFERENCES | Feedback file | Settings line shown as file | Feedback from 有用/没用 written into it | 3 |
| Side chats | DISCRETION.md each | Not built | With side chats | Later |
| Offline set | — | Replays exist (chat, background, memory acceptance) | Grouped by section 8 | **2** |

## 10. What cannot be copied (the 30%)

| Unknown | Why it matters | How we fill it |
| --- | --- | --- |
| Muse's `bank/` and `index/` formats and its ranking | The heart of tier 2 | OpenClaw's public algorithm (4.2) |
| Upkeep, relationships and dreaming prompts | Quality of consolidation | Write our own; judge by section 8 |
| How many INDEX entries are injected, in what order | Name recognition without search | 30 lines, mention count then recency |
| Whether USER.md and the synthesis are always injected | Budget | Both injected (Muse says so) |
| The two "Commitments" headings in Muse's MEMORY.md | Section meaning | One 承诺 section |
| How claims are generated from the agent's line writes, and where supersession is recorded | Write path internals | Server makes a claim per line change (3.3) |
| Where the quiet pass writes | Duplicated with upkeep | Folded into upkeep |
| Whether Muse stages connector content before memory | Injection safety | W12 regardless |

## Sources

- Muse notes (write, find, use sides), 2026-12-04 to 12-08, from Muse at the owner's request; internal quotes not public.
- [Meta Muse architecture research](../research/meta-muse-architecture.md), runtime and memory section.
- Meta: [Introducing Muse in the UK](https://about.fb.com/news/2026/11/introducing-muse-in-the-uk-a-personal-ai-agent-you-control/); [How We Designed Muse](https://muse.ai/blog/how-we-designed-muse); [How to manage your Muse data](https://www.meta.com/help/superintelligence/2225571704857152/) (read through [Agent Wikis](https://agentwikis.com/wiki/muse/wiki/concepts/memory-and-personality.md) and [Morphika](https://www.morphika.ai/guides/meta-muse-memory)).
- Press: [GadgetReview on TIME's analysis of Muse's instructions](https://www.gadgetreview.com/metas-muse-is-building-hourly-dossiers-on-you-and-everyone-you-mention); [Simon Willison on ChatGPT memory](https://simonwillison.net/2025/May/21/chatgpt-new-memory/); [Schneier on false memories via prompt injection](https://www.schneier.com/blog/archives/2024/10/hacking-chatgpt-by-planting-false-memories-into-its-data.html); [the Doubao memory case](https://www.woshipm.com/ai/6471161.html).
- OpenClaw 2026.11.13: [memory](https://unpkg.com/openclaw@2026.11.13/docs/concepts/memory.md), [memory search](https://unpkg.com/openclaw@2026.11.13/docs/concepts/memory-search.md), [dreaming](https://unpkg.com/openclaw@2026.11.13/docs/concepts/dreaming.md), [compaction](https://unpkg.com/openclaw@2026.11.13/docs/concepts/compaction.md), [workspace](https://unpkg.com/openclaw@2026.11.13/docs/concepts/agent-workspace.md), [memory wiki](https://docs.openclaw.ai/plugins/memory-wiki).
- Papers: [nanoMuse](https://arxiv.org/abs/2610.08699); [Hindsight](https://arxiv.org/abs/2512.12818); [LongMemEval](https://arxiv.org/abs/2410.10813v2); [Letta sleep-time compute](https://www.letta.com/blog/sleep-time-compute).
- Other assistants, for controls: [ChatGPT memory FAQ](https://help.openai.com/en/articles/8590148-memory-faq); [Claude memory](https://support.claude.com/en/articles/11817273-use-claudes-chat-search-and-memory-to-build-on-previous-context).
- Looked for and not found: any mechanism for Manus Cue's "Memory and Dream" ([Manus 2.0 post](http://manus.im/blog/introducing-manus-2-0), [cue.im](https://cue.im/) say nothing about it); Instinct only through a [third-party teardown](https://personalagentbench.com/agents/instinct/) (git-tracked markdown, connector index, a vault for credentials, corrections kept in history).

## Change log

- 2026-12-08 · First version: replication spec of Muse's memory, every mechanism tagged by source, status against what we built · owner asked for a spec to rebuild Muse's memory from, researched on personal agents (Muse, Cue, Instinct, OpenClaw, nanoMuse) rather than chatbots.
