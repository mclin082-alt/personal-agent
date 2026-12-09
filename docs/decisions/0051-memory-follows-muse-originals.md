# ADR 0051 · Memory follows Muse's originals: extracted claims, an entry index, demotion, explain and forget

> Language: English.

中文摘要：ADR 0048 的 claim 是照 Muse 的自述做的（MEMORY.md 每行一条，kind 是 world / experience / opinions / reflections，reflections 来自 dreaming）。拿到 Muse 的原件后看清：真实的 claim 是 upkeep 每小时从对话和笔记里**抽出来**的，带原话、说话人和出处，kind 是 event / fact / preference / boundary / correction 加 salience；MEMORY.md 的行只是被索引，背后没有 claim；upkeep 还会把过时的行移出 MEMORY.md；reflections 不是 dreaming 的产物，dreaming 只评估关系。本 ADR 提议照原件改：每行进索引、claim 改为抽取、加降级、加 memory_explain / memory_get / forget、dreaming 不再产 claim。分三期，规格见 [memory spec](../product/memory-spec.md)。**状态：已接受。** owner 转发第 1 期任务时确认了五个问题（旧 claim 留作 legacy 可搜不进 bank；不上向量，第 3 期只用 pg_trgm；MEMORY.md 仍 6,000 字；忘记时如实说聊天记录里原话还在；抽取只给 PROACTIVE_USER_IDS）。第 1 期已做完，未上线；第 2 期等 owner 发话。

Date: 2026-12-08. Status: **Accepted** (2026-12-09: the owner confirmed Q1 to Q5 when forwarding the phase 1 task; phase 1 built, not on the host; phase 2 waits for the owner). Changes [ADR 0048](0048-memory-layers-and-search.md) (claims, dreaming, search) and [ADR 0046](0046-memory-trail-and-upkeep.md) (upkeep gains extraction and demotion). Keeps [ADR 0043](0043-memory-one-document.md), [0049](0049-memory-facts-commitments-preferences.md) and [0050](0050-daily-notes.md).

## Context

- ADR 0048 built Muse's layers from Muse's description of itself. The owner then had Muse copy its originals out with `cp` (system prompt, `~/docs`, the muse.db schema docs, real memory files with their times), hashes checked ([research](../research/muse-memory-mechanism.md)).
- The originals contradict four parts of what we built: claims are extracted from conversation and notes, not mirrored from MEMORY.md lines; every file line is indexed without a claim; upkeep demotes lines out of MEMORY.md; `reflections.md` is a stream of extracted facts, and dreaming writes relationship metrics and a synthesis, not claims.
- What we built for the in-turn write (`remember`, guards, three sections, daily notes, trail) matches the originals and stays.

## Decision

Adopt [the memory spec](../product/memory-spec.md), in three phases, each shipped on its own:

1. **Index and claims**: `memory_entries` (one row per file line, citation `path#Lnn`); `memory_claims` reshaped to Muse's claim (kind, salience, text, quote, speaker, evidence, supersedes, status, confidence, valid_until, run); `memory_runs`; upkeep extracts claims, server-checked; the note view shows each run's 核实摘录; `memory_explain` and `memory_get`.
2. **Upkeep complete**: demotion (at most 3 a run, never a boundary or a running commitment); the bank rendered from claims and lines; people pages in Muse's layout with a closeness rank; dreaming with metrics, repair threads and Muse's synthesis sections, no claims.
3. **Find and forget**: `search_memory` over entries, claims and past messages with citations and trigram ranking; `forget_plan` and `forget_confirm`, bound to the plan's content, and saying that chat history keeps the original words.

## Alternatives

- **Keep ADR 0048's per-line claims.** Cheaper, and nothing is broken for the user today. But a claim that only mirrors a line adds no evidence: it cannot say who said it or show the words, which is what `memory_explain` and corrections need.
- **Copy Muse exactly, including its forget wording.** Muse tells its agent not to mention that original messages stay in the chat; that conflicts with being straight with the person.
- **Embeddings now.** Muse uses 384-dimension vectors; for us it is a host extension and a model call per write before any search miss has been seen. Deferred (Q2 in the spec).

## Evidence

- [How Muse's memory really works](../research/muse-memory-mechanism.md): the extraction sections in a real daily note, the `memory.claims` and `memory.entries` columns, `memory_explain` output on MEMORY.md lines, the demotion sections, the bank line counts, the dream front matter, the forget skill.
- What we have: [design: memory](../design/agent/memory.md).

## Consequences

- One migration with three tables' changes and their RLS policies; legacy claims kept or removed per Q1.
- Upkeep's call grows (claims in and out); one run's cost goes up, the number of runs does not.
- Two read-only tools and two forget tools; prompts change on every chat path, so every replay runs again with the real model.
- The bank, the note view and System files change shape; screens are checked at phone and desktop width.

## Validation / Revisit

- The tests and the replay set E1 to E12 in the spec, phase by phase; `deploy/migration-rehearsal.sh` on a pre-0024 dump.
- Real use: the owner asks 「你怎么知道的」 and gets the words and the day; a correction supersedes the old claim; a forget leaves nothing behind (sampled).
- Revisit the `[Ours]` choices (salience rule, demotion criteria, bank mapping, ranking) when real use shows a problem, or when a read-only query on the owner's Muse database shows Muse's own numbers.

## Owner decisions

Q1 to Q5 in the spec's section 10, confirmed by the owner when forwarding the phase 1 task:

- Q1: the per-line claims of ADR 0048 stay, marked `legacy`: searchable, not in the bank.
- Q2: no embeddings; `pg_trgm` only, in phase 3.
- Q3: MEMORY.md stays at 6,000 characters.
- Q4: forget tells the person plainly that the original words remain in the chat history.
- Q5: extraction only for `PROACTIVE_USER_IDS`.

## Amendment: phase 1 as built

What phase 1 does differently from the text above, found while building and replaying it ([delivery](../delivery/memory-phase-1.md)):

- **`memory_get` is offered only in the agent runtime.** In the one-call chat a read ends the turn; the real-model replay showed the model choosing it over `remember` for 「不对，是上海」 and 「复试改一下」, so those corrections were never written. The agent runtime can read and then act.
- **`memory_explain` falls back to plain sentences.** When the written answer quotes words not in what was found, the person gets one sentence per item (the day, their words, whether it still holds), not the raw record with ids and scores.
- **Dreaming writes no claims from phase 1 on** (the reshaped kinds have no `reflections`); its metrics and Muse's synthesis sections are phase 2.
- **The bank is rendered from extracted claims only** in phase 1; MEMORY.md lines join it in phase 2.
- **A day whose runs extracted claims shows its note** in System files even without a note of its own, so its 核实摘录 can be read.
- **A new reason reads to the model as a change.** 「早上还是简短一点，我看不过来」 after 「早上简短点，我在赶公交」 was superseded, not reinforced, in all 7 replays where the old claim was there, despite two prompt rules; the same preference with no new reason was reinforced in every replay (5 of 5). Left as is: the text and the old claim both stay, and the chain is shown.
