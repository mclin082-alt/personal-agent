# Tools

> Language: English.

中文摘要：模型能用的所有工具都在下面一张表里。模型只负责「选工具、填参数」；执行、检查归属、显示结果都是服务器的代码。新建和修改事项都直接生效（N17），回复里按天显示结果，可以撤销；目标计划和瑞幸下单仍要学生点确认。

**Status:** 11 tools built; `memory_explain` and `memory_get` built 2026-12-09 ([ADR 0051](../../decisions/0051-memory-follows-muse-originals.md)), not on the host yet; `search_memory` built 2026-12-07 ([ADR 0048](../../decisions/0048-memory-layers-and-search.md)), not on the host yet; `remember` built 2026-12-02 ([ADR 0041](../../decisions/0041-proactive-loop-judgment-first.md)), one document since ADR 0043 and four files since [ADR 0045](../../decisions/0045-assistant-own-files.md) (2026-12-03), not on the host yet. `write_items` writes at once (N17, built 2026-11-16, [ADR 0039](../../decisions/0039-write-first-and-show-the-day.md)), not on the host yet; the rest on the host.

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
| `remember` | Changes one line of one file: adds a line under a heading, or replaces or removes the one line its text names. `file`: the memory document (default; 事实 / 承诺 / 偏好, one line per topic, ADR 0049), `daily` (today's note, ADR 0050), `user` (USER.md, who they are; section 关于我 always goes there), `person` / `group` with `name` (one page each, ADR 0048), `agents` (a lesson from a correction), `soul` (how it talks, only when asked), `identity` (its name, only when asked). `inferred: true` marks a line as an inference. `scope` and `until` keep a rule's range and last day; after it the line is no longer current. Refused: a 关系 not in the student's words, passwords, codes, card and ID numbers (ADR 0048 amendment). A replace not found in MEMORY.md is looked for in USER.md and back. Every change writes its claim (ADR 0048). The reply says what changed and where | The student says something that should hold next time, names someone in their life, corrects how it works, asks it to talk differently or gives it a name | Writes one line of a memory file or page | **No**: saved at once, said in the reply, editable in 资料库 → 系统文件 | MEMORY 6,000 (a line 400), a day's note 2,500, USER 2,000, a page 1,500 (60 of each kind), AGENTS 3,000, SOUL 2,000, IDENTITY 300 characters; no expiry | Every student, both chat paths | [ADR 0043](../../decisions/0043-memory-one-document.md), [ADR 0045](../../decisions/0045-assistant-own-files.md), [ADR 0048](../../decisions/0048-memory-layers-and-search.md) |
| `search_memory` | Searches the student's own past conversation (not proactive messages, not the message being answered; each hit with the turn before and after), every memory claim, extracted (ADR 0051) and legacy (ADR 0048), with what replaced them and the words they came from; the trail's history of each memory line (ADR 0051), people and group pages, nightly reviews, Library documents and goals. One-call chat: a second call answers from the results, quoting the student's words with the day; when the reply's only call found nothing, the model is asked once more without the tool. Agent: the results are the tool's output | A question about the past: their own words, how or when it was decided (where a memory came from goes to `memory_explain`). Not for a message that tells something new | Reads | No | 6 conversation hits, 6 others; 1 to 4 keywords, optional dates | Every student, both chat paths | [ADR 0048](../../decisions/0048-memory-layers-and-search.md) |
| `memory_explain` | Where a memory came from: by a claim id, a citation (`MEMORY.md#L7`, `memory://md:…`) or 1 to 4 keywords. A claim: kind, salience, the student's words, speaker, first and last seen, confidence, the messages and lines it rests on, the chain both ways, the run. A line: its file and section, who wrote or changed it (trail), the claim it was consolidated from, or 「这条没有核实过的来源」. One-call chat: a second call answers from it; a quote not in it falls back to what was found, said plainly (the day, their words, whether it still holds; no ids). Agent: the tool's output | Asked how it knows something or where a memory came from (「你怎么知道…」「这条哪来的」). Not a correction or a new fact: those go to `remember` | Reads | No | 3 claims and 3 lines by keywords | Every student, both chat paths | [ADR 0051](../../decisions/0051-memory-follows-muse-originals.md) |
| `memory_get` | Lines of a memory file as it is now, numbered, by path or citation (`memory/2026-12-07.md#L12-L15`) | The exact current text of a line a citation names (from `memory_explain` or `search_memory`). Never instead of `remember` | Reads | No | 40 lines by default, 200 at most | Every student, agent runtime only: in the one-call chat a read ends the turn, and the replay showed it chosen over `remember` for corrections | [ADR 0051](../../decisions/0051-memory-follows-muse-originals.md) |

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
