# Chat round 2: delivery record

> Language: English.

**中文摘要：** 对话第 2 版已做完，在 `main` 上，**还没上服务器**。模拟测试和屏幕检查都通过：只有开始时间的日程不再追问，补充信息改的是同一张卡，一句话两件事出两张卡，在对话页不显示小红点。**用真实模型的回归测试还没跑**，因为环境里保存的 DeepSeek key 被 DeepSeek 拒绝了（无效）。**你要做的：**换一个有效的 key，然后我跑真实模型回归，通过后再打包。

Design: [chat-input.md, Round 2](../design/chat-input.md#round-2-proposed-2026-11-14-a-conversation-that-remembers-the-card). Started from the owner's iPad test of 2026-11-13 ([daily file 2026-11-14](daily/2026-11-14.md)).

## What was built (2026-11-14)

| Problem | Fix |
| --- | --- |
| 1. An event with only a start had nowhere to go | Two kinds. `write_items` items take `kind: event \| task`. An event needs only its start; with no end it is stored as start = end and shown as one time. A task has only a deadline. The default question for an event is 「什么时候开始？」. |
| 2. Follow-ups lost earlier details | Typed follow-ups no longer go through the one-message extraction. Every typed message goes to the tool call with the recent conversation **and the cards still waiting** (`<open_cards>`, last 2 hours, at most 3). |
| 3. A waiting card could not be changed by chat | `write_items` takes `card: <number>`; the server merges the change into that card (`editProposal`) and replies 「已更新卡片「…」：结束：无 → 11:30；地点：…」. A `match` that finds no task also looks among the waiting cards. |
| 4. One action per message | The prompt no longer says "one tool, one new item". The server runs up to 3 tool calls in order; one message can make up to 5 cards (`task_proposals` now unique per message and `seq`, migration 0016). The agent runtime keeps one card per message. |
| 5. Three cards and a badge for one thing | A replaced card folds to one line 「已更新，见下方新卡片」. On the web the card stands alone (its reply text could be out of date after an edit; WeChat still gets the full text). The Chat tab badge is hidden while the Chat page is open. |

**Change from the design:** no `kind` column. The kind is read from the data (a start = an event), which old rows already follow, so no backfill was needed. Migration 0016 only adds `seq` to `task_proposals`; RLS policy and grants are unchanged (same table).

Also fixed on the way: the change line said 「11月06日」; now 「11月6日」.

## Checks

| Check | Result |
| --- | --- |
| `pnpm check` (lint, types, boundaries, 117 domain + 229 server tests, host update script) | **Pass** |
| Chat regression set, scripted model (`test/chat-regression.test.ts`, 4 cases incl. the owner's 6-message conversation word for word) | **Pass** |
| Screen check, local server, emulated iPad, stand-in model | **Pass**: start-only event card with no question; the same card updated to 10:00–11:30 + place; 「截止是什么意思」 answered in words, card unchanged; two cards (日程 + 待办) from one message; badge hidden on Chat, 「3」 on Tasks |
| **Chat regression set, real model** (`pnpm -F @pa/server replay:chat`) | **Not run.** The DeepSeek key saved in the agent environment is rejected by DeepSeek (401 "invalid"). This is the check that shows the prompt works; it must pass before the package goes to the host. |
| Owner device check | After the real-model run and the host update |

## Regression set (owner rule 2026-11-14)

Every new version runs `test/chat-regression/cases.ts`: with the scripted model in `pnpm check`, and with the real model before a package is sent. Add a case whenever a real conversation goes wrong; never delete one. Run:

```bash
REPLAY_MODEL_API_KEY=… REPLAY_MODEL_BASE_URL=https://api.deepseek.com/v1 REPLAY_MODEL_NAME=deepseek-chat pnpm -F @pa/server replay:chat
```

It prints each conversation (student / assistant) as evidence and fails on any problem.
