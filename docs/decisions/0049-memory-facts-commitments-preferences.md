# ADR 0049 · MEMORY.md becomes 事实 / 承诺 / 偏好, one line per topic, with the write rules Muse's file shows

> Language: English.

中文摘要：照 Muse 的 MEMORY.md 改我们的记忆文档（owner 给了一份自己的 Muse 记忆做样本，这里只提炼结构和规则，不带任何个人内容）。**结构**：从「近况 / 没办完的事 / 决定 / 偏好」四个小标题改成三节：**事实**（你的生活和手上的事现在是什么样，包括做过的决定和还差什么）、**承诺**（助理答应替你持续做的事，带频率和截止）、**偏好**（你希望事情怎么做，带适用范围）。文件顶上有一段「关于这个文件」的说明，界面显示、不存进文档、不给模型。**写法**：一个话题一行，有新情况就改这一行，不再一件事一行地往下加；每行开头是话题，括号里是日期和来源（你说的 / 推断）；带理由、范围和失效日、做到哪一步（已做 / 已确认 / 未确认）；改了旧结论写明「改了，取代之前的…」；长内容只放一个指向资料库的位置。每天的流水细节不进这份文件。**写入逻辑的问题不止文档**：见「写入逻辑的问题」一节，这次修 1–4；第 5 条（真正的每日笔记）owner 说做，见 [ADR 0050](0050-daily-notes.md)；第 6 条（给所有人开后台整理）owner 说先不做：现在信息少，开了大概率空跑，信息多了或演示时再做。**状态：已接受（12-08），正在做。**

Date: 2026-12-08. Status: **Accepted** 2026-12-08 (owner: 「写代码 5 做，6 先不做」), being built. Changes the headings of [ADR 0043](0043-memory-one-document.md) (decision 3) and the classification order of [ADR 0048](0048-memory-layers-and-search.md); keeps everything else in them. Owner's ask (2026-12-08, with their own Muse `MEMORY.md` as the sample): 「MEMORY 文档奇怪，不该是事实、承诺、偏好吗？你照着我 muse 的记忆改改，注意脱敏……其实大概就是提炼规则。不过记忆的问题不单单是这个文档吧？你的写入逻辑估计也有问题。另外保留 MEMORY 中的说明。」

## Context

Our MEMORY.md (the demo's seed shows it best) is a list of short dated lines under 近况, 没办完的事, 偏好 and 决定, one fact per line, at most 120 characters: 「去三星堆的高铁票还没订（12月8日）」「三星堆博物馆的门票还没订（12月8日）」… Muse's file, read side by side, differs in the document and in how it gets written:

| | Ours | Muse's |
| --- | --- | --- |
| Top of the file | Nothing | A short note: what this file is, who writes it, that it can be out of date, that you can edit it or ask to forget (shown, not part of the file); and a one-line comment: keep it tight, promote what lasts, leave day-to-day detail in the daily notes |
| Sections | 近况, 没办完的事, 决定, 偏好 (关于我 moved to USER.md) | Facts, Commitments, Preferences |
| A line is | One fact | One topic, updated in place as it moves: state, what is pending, what was decided and why |
| Each line carries | A date | Date and source (who said it), reason, scope and expiry, how far it got (sent / verified / unconfirmed), what it replaced, where the full material is |
| Day-to-day detail | Goes into 近况 | Stays in the daily notes; only what lasts is promoted |

What Muse's file does, as rules (taken from the shape of the owner's sample; none of its content is used here):

1. **Three sections, three questions.** 事实: what is true about the person and the things in hand. 承诺: what the assistant took on and keeps doing for them (a recurring check, a role it was given), with its rhythm and end. 偏好: how they want things done. A user's own open to-do is not a 承诺; it is part of the topic's 事实 line, and an item when it has a time.
2. **One topic, one line, updated where it is.** A trip, a plan, a project is one line that changes as it moves; a new fact about it is merged into that line, not added below it.
3. **Every line opens with its topic and carries its date and source:** 「考研复试：…（12月2日）」; unmarked is what the person said, 「（推断）」 an inference.
4. **Reasons stay with decisions:** 「…改成只报一所，因为…」.
5. **Scope and expiry on anything time-bound:** 「到期末考试结束为止」「只在考试周」. Past its end, the line is removed or rewritten.
6. **How far it got, said plainly:** 已做 / 已确认 / 未确认 / 还没回. A plan is not a fact; a sent form is not a reply.
7. **A changed conclusion says what it replaced:** 「（12月1日改，取代之前的…）」, in the same line; the old wording stays in the claim chain (ADR 0048).
8. **Long material is a pointer,** not a copy: 「全文：资料库 › 复试准备」.
9. **Lessons are written with the mistake:** what went wrong and the rule now (AGENTS.md for how the assistant works; 偏好 for how they want things).
10. **What does not last does not go in:** today's meals, a passing mood, the steps of a task, transcripts. Those belong to the daily layer.

## Decision

1. **Headings:** `## 事实`, `## 承诺`, `## 偏好`, in that order. `remember`'s section takes these three (or one the person made); USER.md keeps 关于我 as it is. Classification, in order: a lasting way they want things done → 偏好; something the assistant agreed to keep doing → 承诺; everything else that should still hold next time → 事实.
2. **The note.** Above the document, System files shows (not stored, not sent to the model): 「这是助理的长期记忆：它从你们的对话里留下觉得值得记的事实、承诺和偏好，每次对话开始都会读。它是助理的理解，可能过时。这里每一行你都可以改，也可以让它忘掉某件事。」 What stays out of the file (rule 10) is told to the model in the prompt, not in a comment inside the file.
3. **Line form:** `- 话题：内容（日期）`. The model writes the topic and the content; the server adds the date at the end, as it does now, and the markers it already writes keep the source: no marker means the person said it, 「（推断）」 an inference, a scoped line its range and 「起」. Keeping the date last leaves every parser of a line (claims, scoped expiry, replace) as it is. The line cap goes from 120 to 400 characters, since a line now holds a topic. The 6,000-character document cap stays.
4. **Merging is the normal write.** The prompt and the upkeep pass say: find the topic's line first; if there is one, `replace` it with the merged line; add a new line only for a new topic. The reply still says what changed (「已更新：…」).
5. **Rules 4 to 10 above go into the chat and upkeep prompts** as they are worded there, next to the rules already there (write before answering, never passwords or codes, a correction fixed everywhere).
6. **Migration,** one pass in the migration, no model: 近况, 没办完的事 and 决定 lines go under 事实, 偏好 stays, 承诺 starts empty; line text is kept word for word. Merging the old one-fact lines into topic lines is left to the upkeep pass, and to the person.
7. **The demo seed** is rewritten in the new form, for example: 「三星堆一日游：计划这周末去，攻略做到一半；还差高铁票、博物馆门票、出发时间和午饭，都没定（12月8日）」 under 事实, and the three preferences under 偏好.
8. **Readers change with it:** the read path, the proactive loop and dreaming read 事实 where they read 近况 / 没办完的事 now. Claims: 事实 and 承诺 → experience, 偏好 → opinions (as before).

## 写入逻辑的问题 (what is wrong besides the document)

The owner is right that the document is the smaller half. Six problems in how memory gets written, the first four fixed by this ADR:

1. **Granularity.** `remember` adds one fact per line (120 characters) or replaces one line. A topic ends up as five scattered lines, and no single line says where the thing stands. Fixed by decisions 3 and 4.
2. **Lines lose their context.** A line keeps only a date; who said it, why, until when and how far it got live in the claim or nowhere. The model reading the document cannot tell a plan from a done fact. Fixed by decisions 3 and 5.
3. **Wrong categories.** Five headings decided "in this order" make the model sort by grammar (is it a 决定 or a 近况?) instead of by question. Three sections with one question each, fixed by decision 1.
4. **No note, no rule of what stays out.** Nothing tells the person what the file is, or the model what does not belong in it. Fixed by decision 2 and rule 10.
5. **There is no daily layer to promote from** (owner: do it; [ADR 0050](0050-daily-notes.md)). Muse writes the day first and promotes what lasts. Our `memory/日期.md` is the trail of edits to the memory files (ADR 0046), not notes of the day, so whatever the model does not save in the turn is lost, and transient state has nowhere to go but the long-term file. A real daily note (written by the upkeep pass from the day's conversation) is the fix; it is a new layer and its own ADR.
6. **Only people on the list get the second chance** (owner: not now; there is too little to process yet, so it would mostly run empty; again when there is more, or for a demo). Upkeep and dreaming run for `PROACTIVE_USER_IDS` only, for cost. Everyone else gets the in-turn write and nothing that catches what it missed. Opening upkeep to everyone costs one metered call per quiet hour per active person.

## Alternatives

- **Keep the headings, add the line rules.** Fixes problems 1, 2 and 4 but keeps sorting by grammar, and the owner's point is the shape itself.
- **Let the model rewrite the whole document** (closest to Muse). Makes merging trivial, but one bad call can erase what the person wrote; ADR 0043 rejected it and the reason holds. A whole-line replace already merges one topic at a time.
- **Copy Muse's English headings.** The product is Chinese; the person reads 事实 / 承诺 / 偏好.

## Consequences

- Prompts change for chat, the read path, upkeep, the proactive loop and dreaming: `replay:chat` (also `REPLAY_ON_LIST=1`), `replay:background` and `replay:proactive` must be run again, and a case added for a merge (a second fact about the same trip updates its line instead of adding one).
- Longer lines make each mistake bigger: a bad replace now spoils a topic, not a fact. The claim chain keeps the old wording, and the reply says what was replaced.
- The memory PRD in Feishu (记忆 PRD：说一次，下次就照做) describes the old headings; it needs the same change once this is accepted.

## Validation

- The demo's three starter questions answer as well as before from the new seed.
- In replay, a second fact about the same topic updates the topic's line (no second line), and the reply says 「已更新」.
- A migrated document keeps every old line, word for word, under its new heading.

## Change log

- 2026-12-08 · Proposed · owner's ask with their Muse MEMORY.md as the sample.
- 2026-12-08 · Accepted with 5 (ADR 0050), 6 deferred · owner. Line form changed to date-last, so the line parsers stay; the comment line inside the file dropped, its rule goes to the prompt. Owner-identifying examples in the prompts and in System files' samples replaced with generic ones.
