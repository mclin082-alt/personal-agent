# Read path v1: build and checks (2026-12-02)

> Language: English.

中文摘要：读路径 v1 写完了：对 `PROACTIVE_USER_IDS` 里的人，每条消息除了原有的「关于我」和三份记忆，还会带上所有没办完的事项（只读），并有一条回答规则：先用这些补背景，直接综合回答，开头半句说按哪条理解的，不反问。不做检索，整份带上。真实模型对模拟学生问了 6 个没头没尾的问题，6 个都补对了，没有一次反问。还没上服务器，也没有真实用户用过。

Design: [memory, read path](../design/agent/memory.md#read-path) · Owner brief (Feishu): 读路径 v1 https://jcn6q1v5652h.feishu.cn/wiki/AQ7twfBkKiDk6jkshIscLduYnFd

## State

| State | Done? |
| --- | --- |
| Design doc | Yes (no new ADR: the route of ADR 0041, fixed rules and no search, is unchanged) |
| Code on branch `claude/admiring-meitner-0ghxnf` | Yes |
| On origin/main | See the daily file |
| On the host | No: goes with the next release, behind the same switch as the proactive loop (`PROACTIVE_USER_IDS`) |
| Used by a real student | No |

## What changed

- `packages/domain/src/background.ts`: `backgroundItems` (which open items, in what order) and `itemBriefLine` (moved here from the proactive loop, which now uses it too).
- `app/server/src/modules/understanding/service.ts`: `typedContext` adds `<background_items>` for students on the list; both the one-call chat and the agent runtime get it.
- `app/server/src/modules/understanding/tools.ts`: `BACKGROUND_RULES`, added to the system prompt with `remember`.
- `app/server/src/modules/understanding/agent-tools.ts`, `services.ts`: the agent runtime gets the same rules and the three judgment files for students on the list.
- Tests: three in `test/proactive.test.ts` (items given, numbered items not repeated, off for others); `test/background-real.test.ts` (`pnpm -F @pa/server replay:background`).

How retrieval is triggered: it is not a search. Every typed message from a student on the list carries the whole state.

## Real-model acceptance (deepseek-v4.1-flash-1017, simulated student)

State seeded two days earlier: 近况 「这周感冒，在宿舍休息」; 没办完的事 「奖学金材料交给导员了，在等他回复」「想买 12 月 20 日去成都的高铁票，还没放票」; 偏好 「提醒时直接给方案」; items: scholarship papers due 12-05 17:00, physics lab report due 12-02 23:59, linear algebra exam 12-03 09:00 in 综合楼 305 (学生证, 2B 铅笔), badminton 12-02 19:00. Questions on 12-02, hours after the last conversation (so the recent conversation is empty).

| Question | Background it filled | Right? |
| --- | --- | --- |
| 导员回了吗 | Waiting for the advisor on the scholarship papers, due Sat 12-05 17:00; no reply seen; follow up tonight, visit tomorrow morning | Yes |
| 考试带啥 | Linear algebra exam, Thu 09:00–11:00, 综合楼 305, 学生证 and 2B 铅笔 | Yes |
| 今晚还去吗 | Badminton 19:00–20:30 at the gym; has a cold and an exam at 9 tomorrow, so skip or go light | Yes |
| 来得及吗 (21:00) | Lab report due 23:59 tonight, handwritten and photographed; about an hour, then sleep for the exam | Yes |
| 票放了吗 | The Chengdu ticket for 12-20; cannot see 12306; check daily and set a sale alert | Yes, with one fact from the model's own knowledge (「一般提前 15 天左右放票」), not from a tool |
| 你好 | Nothing (no background dragged in) | Yes |

Six of six, no question asked back. Each case was run once: this shows the rules work, not how often they hold; that is the owner's daily use.

## Checks

- `pnpm check`: lint, types, module boundaries, docs check, 145 domain tests, 261 server tests (3 new). All pass.
- `pnpm -F @pa/server replay:chat` (real model): 9 / 9, as before (students not on the list).
- `REPLAY_ON_LIST=1 pnpm -F @pa/server replay:chat` (new switch; the student on the list, as the owner will be): 9 / 9. One reply grew: to 「截止是什么意思？」 it explained the word and added that the only item is tomorrow's gym at 10:00; harmless, but the background can make a plain answer longer.
- `pnpm -F @pa/server replay:background`: 6 / 6, above.
- Screen check: not done; no screen changed (the reply is ordinary chat text).

## Limits

- Only goals, projects and people the student put into items or the three files are known; anything else is not (read path v2).
- The recent conversation is still 6 turns within 2 hours.
- A question about the outside world (「票放了吗」) may get a general fact from the model's own knowledge; web search is still a separate tool the model chooses.
