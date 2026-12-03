# Memory as one document: build and checks (2026-12-03)

> Language: English.

中文摘要：记忆改成一份「我的记忆」文档做完了：设置里一个文本框看全文、可改可清空；模型用 `remember` 加一行、或按原文改 / 删一行，回复里说一句；所有学生都有。Muse 的写入规矩和「不吓到人」规矩进了提示词。旧的 关于我 + 三份文件由迁移合并成一份。真实模型回放：聊天 9/9（名单内外各一遍），读路径 6/6，主动循环 4/5（一例因为记忆更全，看到「感冒」后发了一条本不该发的，详见下文）。本地 demo 彩排：设置里改一行，下一句回答就用上；聊天里说「票订好了」，模型原地改掉那一行并建了日程。还没上服务器。

Design: [ADR 0043](../decisions/0043-memory-one-document.md) · [memory](../design/agent/memory.md)

## State

| State | Done? |
| --- | --- |
| ADR | Yes (0043, accepted 12-03) |
| Code on origin/main | See the daily file |
| On the host | No: the next package; the migration runs in `update.sh` |
| Used by a real student | No |

## What changed

- `packages/domain/src/memory.ts`: files are `memory` and `coffee`; `applyRemember` (add under a section, replace or remove one line by its text, dated, capped at 6,000 characters), `rememberReply`, `memoryDocInputSchema`. The judgment-file code (lines, caps, 14-day expiry) is gone.
- `app/server/src/modules/memory/`: `saveDocument` (version check, 409 `memory_changed`), `remember` on the document; `PUT /api/memories/memory` replaces `PUT /api/memories/about`.
- `app/server/db/migrations/0020_memory_one_document.sql`: 关于我 and the three files become one document per student, each under its heading, numbered lines turned into list lines with their dates; the old rows go.
- `understanding/tools.ts`, `service.ts`, `agent-tools.ts`: `remember` and Muse's write rules for every student; `MEMORY_USE_RULES` (no surprises) wherever the document goes into a prompt; the read path's background still only for `PROACTIVE_USER_IDS`. The proactive loop reads the document.
- `packages/domain/src/background.ts`: a date-only task's background line shows its day, not 23:59.
- Web: Settings shows one 「我的记忆」 box; the demo's starter questions stay until the visitor asks something, under a message the assistant sent first.
- Demo seed: writes the document; the plan item is date-only.

## Checks

- `pnpm check`: 148 domain tests, 265 server tests (with a database), update.sh 30 checks. All pass.
- Real model (deepseek-v4.1-flash-1017):
  - `replay:chat`: 9 / 9; with `REPLAY_ON_LIST=1`: 9 / 9. No unasked saves.
  - `replay:background`: 6 / 6.
  - `replay:proactive`: 4 / 5. `remember` now saved all three facts of the first case (cold, waiting for the advisor, how to be reminded); the old code saved one of three in three runs. With the cold in memory, the case 「one ordinary class this afternoon, nothing to send」 sent a 「感冒期间上课方案」 in 2 of 4 runs (old code: 0 of 3, without the cold in memory). The gate's rule says to skip when the student is sick or resting; it did not. Left for the loop's next round, not tuned here.
- Local demo rehearsal (API, worker and web, real model): Settings shows the one document; after editing 「高铁要靠窗」 to 「高铁要靠过道，方便起身」, 「座位怎么选」 answered from the edit; 「高铁票我订好了，周六早上 9:05 那班」 replaced the open line in place (「已更新：…（替换了：去三星堆的高铁票还没订）」) and added the train and the museum-ticket todo. The worker's evening look sent the demo account a proactive message on its own (「三星堆周末行待办 … 今晚能定的三件事」); the starters now stay under it.
- Screen check: Settings and chat at phone width, above. Not checked: desktop width.

## Limits

- No daily log, background upkeep or dreaming yet (ADR 0043, next).
- No expiry in code: stale 近况 lines stay until the model or the student removes them.
- The demo account is on `PROACTIVE_USER_IDS`, so the host's morning and evening looks write into its shared chat; a seed run clears them until the next look.
