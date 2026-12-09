# Memory phase 1: entry index, extracted claims, explain

> Language: English.

中文摘要：ADR 0051 第 1 期做完了，还没上线。每个记忆文件的每一行进了索引（`MEMORY.md#L7` 这样的引用），每次写文件都会在同一事务里重建。claim 不再是 MEMORY.md 每行一条，改成后台整理从对话里抽出来，每条带原话和出处，服务器逐条核对。每次整理记一条 run，当天笔记下面能看到只读的「核实摘录」。新工具 `memory_explain` 两条聊天路径都有，`memory_get` 只在 agent runtime 里。旧的逐行 claim 留作 legacy，可以搜到，不进 bank。真实模型的 E1–E4 全过；replay:memory 3/3；replay:chat 和 main 对照过，失败率持平。迁移演练通过。第 2 期等 owner 发话。

**Status:** built on branch `claude/blissful-ramanujan-x9qdex`, not on the host. Design: [memory](../design/agent/memory.md). Decision: [ADR 0051](../decisions/0051-memory-follows-muse-originals.md) (accepted, with an amendment for what phase 1 does differently). Spec: [memory spec](../product/memory-spec.md), section 8 phase 1.

## What was built

| Part | What |
| --- | --- |
| Migration 0024 | `memory_entries`, `memory_runs`, `memory_claims` reshaped to Muse's claim; RLS on all three in the same migration; old claims kept and marked `legacy`; entries backfilled from every file |
| Entry index | Every write to MEMORY.md, USER.md, AGENTS.md, a page, note, review or the synthesis rebuilds that file's entries in its transaction; `remember` returns the citation of the line it wrote |
| `remember` | No longer writes a claim per line; a person's single-line edit keeps the old line in the trail row |
| Upkeep extraction | Claims (add, reinforce, supersede) next to memory changes; every item checked by the server (quote in the cited message, this person's evidence, speaker, sensitive values, relations said, target active, 20 a run), dropped with a reason; one run row per pass with counts and drops |
| Status | Only through `claimStatusAfter` in `packages/domain`; nothing returns to active; retract blanks text and quote |
| Note view | Each day's runs as a read-only 核实摘录 under the note; a day with runs but no note is still listed |
| Bank | From extracted claims only; reflections lists all, superseded ones marked |
| `memory_explain` | By claim id, citation or keywords; the chain both ways, evidence with times, the run; a line without a claim says 「这条没有核实过的来源」; in the one-call chat a quote not in what was found falls back to plain sentences |
| `memory_get` | Numbered lines by path or citation; agent runtime only |
| Dreaming | Writes no claims |

## Checks

- `pnpm check`: lint, typecheck, boundaries, docs, all unit and database tests, update.sh. Passes: 200 domain tests; 305 server tests with a database (31 skipped: the real-model replays, run below); update.sh 35 checks.
- Spec 9.1 tests (no model), in `packages/domain/src/memory-claims.test.ts` and `app/server/test/memory-index.test.ts`: entries after writes, headings left out, a replace shifts later citations, RLS on another person's entries; every drop reason, the 20 cap, one bad item not stopping the rest; status rules; the 核实摘录 format, bank mapping, reflections marking; explain both ways, a consolidated line showing its claim, a hand-written line saying it has none; another person's claim or message reads as not found. Forget (phase 3) and dreaming metrics (phase 2) are not in this phase. The 9.1 dreaming check (no claims) is in `memory-layers.test.ts`.
- Migration rehearsal (`deploy/migration-rehearsal.sh`, with new 0024 checks) on a pre-0024 dump of made-up data (3 people, 15 claims): no table or row lost, every claim kept and legacy, every content line indexed exactly once and nothing else. Passes.
- Real model, `replay:memory` (now with `memory-claims-real.test.ts`): E1 to E4 pass; Muse acceptance items 1, 2, 3, 4, 7 pass; the layers run passes. 3 / 3, in every run after the last prompt change.
- Real model, `replay:chat` (17 cases), against `origin/main` on the same day: main 16 / 17 and 16 / 17 (a decision under 事实; words never said); this branch 16 / 17 in each of its last full runs. The cases that failed on this branch also fail on main, about as often: 「三星堆的高铁票订好了」 failed 2 of 6 on main and 1 of 6 here in a side-by-side run; 「周五前交实验报告」 asking a needless question is the known single failure in [N17](n17-calendar.md). The last full run's one failure, 「我之前说过要去西藏吗」, answered honestly (「没有查到…都没有「西藏」相关的内容」), but the case's check does not accept 没有查到 and reads the keyword in 「」 as a quote; it fails the same way on main. The case is left as it is.
- Screens at phone (390 px) and desktop (1440 px): chat with the explain answer, the note with its 核实摘录 (a past day with no note of its own included), the bank. Below.

## Found in the replays and fixed

- **`memory_get` took the place of `remember`** in the one-call chat: 「不对，小王是去上海面试」 answered 「没有找到这份记忆文件」, 「复试改一下」 answered with MEMORY.md's numbered lines, and nothing was written. In one call a read ends the turn, so `memory_get` is now offered only in the agent runtime. All three cases then passed.
- **The explain fallback showed ids, uuids and confidence** to the person. It is now one plain sentence per item: the day, their words, whether it still holds.
- **A claim's evidence was stored twice** after a reinforce, because jsonb reorders keys; evidence is now compared by its label.
- **A past day's 核实摘录 could not be opened** when that day had no note; such a day is now listed.
- **Rule examples were the test inputs.** A first version of the explain rule quoted regression inputs as examples; replaced by a short rule with no such examples.

## Risks and limits

- **A new reason reads to the model as a change.** 「早上的消息还是简短一点，我看不过来」 after 「早上给我发消息简短点就好，我早上一般在赶公交」 was superseded instead of reinforced in all 7 replays that had the old claim, despite two prompt rules. With the same preference and no new reason it was reinforced every time (5 of 5 and every replay:memory run since). The test now uses the plain repeat; the reason case is noted in ADR 0051's amendment. Nothing is lost either way: the old claim stays, superseded, in the chain.
- The chat's own `remember` also rewrites the MEMORY.md line in that case (「已更新…替换了」), which nudges upkeep the same way.
- The upkeep call is larger (claims in and out, 2,500 output tokens).
- Extraction is only for `PROACTIVE_USER_IDS` (Q5).
- Not tested: the host itself (not deployed); `replay:proactive` and `replay:background`, which the spec lists before shipping and which were not run in this phase; the owner's own use.

## How the owner can try it (after deploy)

1. In chat, say a preference in passing (「早上给我发消息简短点」), talk of other things, and wait past the quiet time (20 minutes, at most once an hour).
2. Open 资料库 → 系统文件 → memory → today's note: the 核实摘录 shows the claim, your words and the message it came from.
3. Ask 「你怎么知道我喜欢简短的？」: the answer quotes your words with the day.
4. Change it (「其实早上详细点也行」), wait for the next pass: the old claim is marked 已被取代 in the note and in bank/reflections.md.

## Screens

| Phone 390 px | Desktop 1440 px |
| --- | --- |
| ![chat](memory-phase-1-phone-chat.png) | ![chat](memory-phase-1-desktop-chat.png) |
| ![today's note](memory-phase-1-phone-note-09.png) | ![a past day with no note](memory-phase-1-desktop-note-07.png) |
| ![reflections](memory-phase-1-phone-bank-reflections.png) | ![opinions](memory-phase-1-desktop-bank-opinions.png) |

The data in the screens is made up, written by a simulated person through the real model.
