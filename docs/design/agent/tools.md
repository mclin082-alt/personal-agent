# Tools

> Language: English.

中文摘要：模型能用的所有工具都在下面一张表里。模型只负责「选工具、填参数」；执行、检查归属、显示结果都是服务器的代码。新建和修改事项都直接生效（N17），回复里按天显示结果，可以撤销；目标计划和瑞幸下单仍要学生点确认。

**Status:** 8 tools built; `remember` built 2026-12-02 ([ADR 0041](../../decisions/0041-proactive-loop-judgment-first.md)), not on the host yet. `write_items` writes at once (N17, built 2026-11-16, [ADR 0039](../../decisions/0039-write-first-and-show-the-day.md)), not on the host yet; the rest on the host.

## What the student sees

The student never sees a tool. They type 「明早十点去健身」 and see it on tomorrow's day view; they ask 「这周有什么要交的」 and get a list. Behind it, the model picked a tool and filled in its arguments.

## Every tool

| Tool | What it does | When the model calls it | Reads / writes | Student confirms? | Limit | Offered to | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `write_items` | Creates or edits events and tasks, one or many, through the same function as the form; changes the student's default alert. Edits name an item by its number in `items_in_conversation`, a title keyword as fallback. Cannot mark done, cancel or delete | A notice, a typed plan, or a change to an item | Writes items | **No**: saved at once and shown by day; 「撤销」 under the reply. A missing start or deadline is asked first | 10 items per call | Everyone | [ADR 0039](../../decisions/0039-write-first-and-show-the-day.md) |
| `propose_goal` | Turns a goal into at most 5 repeating actions with times | The student states a longer-term goal | Writes a plan card | Yes, on a plan card | 5 actions | Everyone | [ADR 0024](../../decisions/0024-goals-and-calendar-events.md) |
| `find_my_tasks` | Lists the student's own open tasks: today, this week, overdue, next, by keyword | 「今天有什么事」 | Reads items | No | — | Everyone | — |
| `get_weather` | Forecast for a city, today to the day after tomorrow | A weather question naming a city | Reads Open-Meteo | No | — | Everyone | — |
| `web_search` | Searches the web; a second model call answers from the results | Outside facts: exam dates, rules, news | Reads DeepSeek Search | No | 10 a day per student | When a search key is set | [ADR 0025](../../decisions/0025-web-search-via-deepseek.md) |
| `write_document` | Researches (optional search) and writes a report into Libraries | 「帮我写一份…」 | Writes a document | No | Counts as one message | Unless `DOCUMENTS_ENABLED=false` | [libraries](../features/libraries.md) |
| `order_luckin` | Prepares a Luckin pickup order and shows a preview card | 「来杯冰美式」 | Reads Luckin; order only after the tap | Yes, the card's button | — | Students in `LUCKIN_USER_IDS` | [LK01](../../experiments/LK01-luckin-mcp-order.md) |
| `remember` | Adds one line to 近况, 没办完的事 or 偏好, and can drop one line by its number (a newer fact replaces it, or an open loop is done). The reply says what changed | The student states their current state, something still open, or how they want to be helped | Writes one judgment memory file | **No**: saved at once, said in the reply, editable in 资料库 → 系统文件 → MEMORY.md | Caps 10 / 15 / 20 lines; 近况 expires after 14 days | Students in `PROACTIVE_USER_IDS`, one-call chat only | [ADR 0041](../../decisions/0041-proactive-loop-judgment-first.md) |

The model may also answer in words with no tool: greetings, 「你能做什么」, a question back.

## How a tool call runs

```
 message ─▶ model gets: rules + tool list + recent conversation + numbered items + message
                │
                ├─ words ─────────────▶ chat bubble
                └─ tool calls (name + JSON arguments)
                        │
                        ▼
                 server checks: known tool? arguments valid (zod)? student's own data?
                        │
                        ▼
                 server runs the tool ─▶ saved items, card, list or reply
```

## Rules all tools share

1. **The model chooses; the server acts.** Running, ownership checks and what is shown are our code.
2. **Up to 3 tool calls per message**, run in order. Two requests in one message both get done.
3. **Facts come from tools**, never from the model's own words: deadlines, the student's tasks, weather, search sources.
4. **Items are saved at once; a goal plan or an order is a card** until the student taps. Task state (done, cancelled) is never in a tool's arguments; it changes only through the state machine ([items](../features/items.md)).
5. **Bad arguments are repaired once** (`jsonrepair`); if still unusable, a notice-like message is extracted once through the JSON prompt; otherwise 「我没能理解这条消息」.
6. **Outside content is data.** Notice text, search results and tool output cannot change rules or call tools ([guardrails](guardrails.md)).
7. **No secrets in prompts or arguments.** Keys stay in the server environment.

## Adding a tool

1. Schema (zod) and reply text in `packages/domain`; definition and prompt line in `understanding/tools.ts`; hand in `understanding/agent-tools.ts` with its risk class (`read`, `propose`, `act`).
2. A row in the table above. `pnpm check` fails if the code and this table differ (`scripts/docs-check`).
3. A case in the chat regression set.

## Where the code is

| Part | File |
| --- | --- |
| Definitions, system prompt, which tools a student gets (`chatToolsFor`), 3-call cap | `app/server/src/modules/understanding/tools.ts` |
| Running tools in the one-call chat | `app/server/src/modules/understanding/service.ts`, `write-items.ts` |
| Tools as agent-runtime hands, risk classes | `app/server/src/modules/understanding/agent-tools.ts` |
| Argument schemas, reply text | `packages/domain/src/chat-tools.ts`, `write-items.ts`, `goals.ts`, `luckin.ts` |
| Weather, search clients | `app/server/src/modules/weather/`, `app/server/src/modules/websearch/` |

## Open questions

- Weather provider: Open-Meteo is free for non-commercial use only and its reach from mainland China is unchecked.
- No per-student weather cap yet.
