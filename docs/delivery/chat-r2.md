# Chat round 2: delivery record

> Language: English.

**中文摘要：** 对话第 2 版已做完，在 `main` 上，**还没上服务器**。模拟测试、屏幕检查、**真实模型回归（和服务器同一个模型，跑了两遍）全部通过**：你那段 6 句的对话现在从头到尾只有一张卡，没有卡壳。**你要做的：**下次服务器更新时一起上，然后在 iPad 上试一次。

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
| **Chat regression set, real model** (`pnpm -F @pa/server replay:chat`; DashScope `deepseek-v4.1-flash`, thinking off, the host's model) | **Pass.** First two full runs 4/4. A third run failed once: the model gave the 10:00 start but marked the time unsure because there was no end, so the card asked 「什么时候开始？」 (seen in 1 of about 6 runs). Fixed in the prompt and the tool description (a missing end never lowers the time's certainty). After the fix: the two gym cases 12/12 and the full set 4/4 twice. Transcript below. |
| Owner device check | After the host update |

### Real-model transcript (run 2, 2026-11-14)

Clock: Fri 2026-11-13 23:00, one minute per message.

| Student | Assistant |
| --- | --- |
| 明早十点去健身 | Card: 日程「健身」，时间 11月14日 周六 10:00，提醒 提前 10 分钟. No question. |
| 就是明天早上去健身房健身 | 已更新卡片「健身」：地点：无 → 健身房。 |
| 截止是什么意思？ | Explains 截止 belongs to 待办; 日程 has a start and maybe an end. Card unchanged. |
| 大概到11:30 | 已更新卡片「健身」：结束：无 → 11月14日 11:30。 |
| 你怎么不问我地点呢 | 地点已经填好了：「健身房」，10:00 到 11:30；想换地方就告诉我。 |
| 公园附近的健身房 | 已更新卡片「健身」：地点：健身房 → 公园附近的健身房。 |
| *Said well:* 明早十点去健身 → 在公园附近的健身房，到十一点半 | Done in **2 messages**: one card, 10:00–11:30, 公园附近的健身房. |
| 明早十点去健身，周五前交实验报告 | **Two cards**: 日程「健身」 10:00; 待办「交实验报告」 截止 11月20日 周五 23:59. |
| 周五前交实验报告 | One 待办 card, 截止 周五 23:59, no start. |

Before (owner's iPad, 2026-11-13): the same six messages gave three cards, lost 10:00 and the place, and stalled once.

**Note for this environment:** Node's `fetch` does not use the agent proxy by default, so the key was not added and every call failed with "invalid API key" until `NODE_USE_ENV_PROXY=1` (now in the `replay:chat` script). The server on the host is not affected.

## Owner device check (after the host update, about 3 minutes)

Not packed yet: goes out with the next batch (owner, 2026-11-14).

1. Send 「明早十点去健身」. **Pass:** one card, 类型 日程, 时间 tomorrow 10:00, no question.
2. Send 「在公园附近的健身房，到十一点半」. **Pass:** the same card now shows 10:00–11:30 and the place; no second card.
3. Send 「截止是什么意思」. **Pass:** an answer in words; the card does not change.
4. Send 「后天下午三点开会，周五前交报告」. **Pass:** two cards, one 日程 and one 待办 (截止).
5. While on the Chat page, look at the Chat tab. **Pass:** no red number. Go to 待办: the number shows.

If one fails, send a screenshot of that step.

## Regression set (owner rule 2026-11-14)

Every new version runs `test/chat-regression/cases.ts`: with the scripted model in `pnpm check`, and with the real model before a package is sent. Add a case whenever a real conversation goes wrong; never delete one. Run:

```bash
REPLAY_MODEL_API_KEY=proxy-injected pnpm -F @pa/server replay:chat
```

Defaults are the host's model (DashScope, `deepseek-v4.1-flash`, thinking off); `REPLAY_MODEL_BASE_URL`, `REPLAY_MODEL_NAME` and `REPLAY_MODEL_EXTRA_BODY` change them. Outside the agent environment, put the real key in `REPLAY_MODEL_API_KEY`.

It prints each conversation (student / assistant) as evidence and fails on any problem.
