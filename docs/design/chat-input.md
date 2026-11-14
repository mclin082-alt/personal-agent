# Chat input: typing, voice and tool calling

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

**中文摘要：** 聊天改成 **tool calling**：模型从一张工具清单里自己选工具，第一版工具是「出任务卡」「查我的任务」「查天气」，其中**天气是第一个试点**。改数据的工具只出确认卡，事实来自数据库和天气接口。语音用浏览器自带识别，浏览器不支持时提示用输入法语音。用量改成按 token 计算，给学生显示百分比条，见 [ADR 0022](../decisions/0022-token-based-usage-limits.md)。**你要做的：**定天气服务商、token 额度数值，以及周日 review 的预算和停止线。

**Round 2 (owner said yes 2026-11-14; built the same day, not on the host; record: [chat-r2.md](../delivery/chat-r2.md)):** a conversation that remembers the card; events and tasks as two kinds. See the next section. The status line below is the state of round 1.

Status: **Paused by the owner on 2026-11-08 ("不做了"); nothing more is planned until the owner or the Sunday review reopens it.** State when paused: **Orders 1–3 built 2026-11-08 (input bar, browser mic, tool calling with `propose_task` and `find_my_tasks`, weather pilot); tests pass; not run against the real model. Order 4 (token limits, ADR 0022) and v2 tools not built.** Design below as proposed, with the notes under "Build notes". Owner decisions of 2026-11-08 are folded in: typing yes, **tool calling** instead of a separate intent step, **weather as the first pilot tool**, voice through the browser's built-in recognition, token-based limits with a percentage bar. Follows the gap in [ui-muse-style](ui-muse-style.md#gaps-this-design-does-not-fix). Budget and stop line: the 2026-11-08 review. Build status will live in [implementation-plan.md](../delivery/implementation-plan.md).

Change note: the first version of this file (same day) used a fixed intent classifier (notice / question / change / complete / other). The owner replaced it with tool calling after asking how general assistants work. The old version is in git history.

## Round 2 (proposed 2026-11-14): a conversation that remembers the card

**中文摘要：** 对话要像正常聊天一样记得上下文：一件事只出一张卡，追问和修改都在这张卡上改；日程（event）和待办（task）分开，各自问各自缺的东西；一条消息里有几件事就都处理。**你要做的：**看下面「用户看到的样子」，回「可以」就开始做。

Built 2026-11-14 after the owner's yes; checks and what is still open: [delivery record](../delivery/chat-r2.md). **Change while building:** no `kind` column; the kind is read from the data (a start = an event), so old rows need nothing. Migration 0016 only lets one message hold several cards.

### Why (owner test, 2026-11-14, two iPad screenshots)

Adding 「明早十点去健身」 took **eight messages and stalled once**. The notification itself arrived on time (09:50). In an earlier test, a message with two requests kept only the last one. Owner's view: any model can follow three turns; something in our code makes it worse. **That is right: the model is fine; we give it too little and use too little of its answer.** Causes, read in the code (not yet replayed with the real model):

| # | Cause in the code | What the owner saw |
| --- | --- | --- |
| 1 | **An item is "a deadline, with a start only if there is also an end".** The prompt says `start_at` is null unless an end is given. 「十点去健身」 has a start and no end, so the start has nowhere to go. | First card: 「截止时间未知」. Later 10:00 shown as 「截止」. |
| 2 | **A follow-up is understood with the text of one earlier message only** (`extractionUserPrompt`, `earlier_notice`), **not with the card's current fields.** After two follow-ups the first details are gone. | 「大概到 11:30」 → the card lost 10:00 and 健身房. |
| 3 | **A card not yet confirmed cannot be changed by chat.** Edits look only among confirmed tasks (`write-items.ts`, `matchItem` on `tasks.list`). | 「公园附近的健身房」 → 「没有找到和「健身」有关的待办」 (the stall). |
| 4 | **One action per message.** The prompt says "pick at most one tool" and "new items: at most one per message"; the server runs only the first tool call. | Two requests in one message → only one done. |
| 5 | **Every new version of a card stays on screen, and the Chat tab badge counts unconfirmed cards.** | Three cards for one thing, a badge of 3 while the owner was on the Chat page. |

### What the student sees (target)

**Example 1: an event with a start only.**

> 学生：明早十点去健身
> 卡片 **日程** · 健身 · 明天 10:00 · 提前 10 分钟提醒 · [确认] [修改]
> (no question: an event needs only a start. The end and place are optional.)
> 学生：在公园附近的健身房，到十一点半
> **The same card updates in place:** 明天 10:00–11:30 · 公园附近的健身房. A small line under it: 「已更新：结束 11:30；地点」.

**Example 2: a task.**

> 学生：周五前交实验报告
> 卡片 **待办** · 交实验报告 · 截止 周五 23:59 (time not given, so shown as end of day, 「可改」)

**Example 3: two requests in one message.**

> 学生：明早十点去健身，周五前交实验报告
> **Two cards**, one event and one task, each confirmed on its own (the student can keep one and drop the other).

**Example 4: a question in the middle.**

> 学生：截止是什么意思？
> The assistant answers in words and the card stays as it was. The next message still edits that card.

Rules the student feels:

- **One thing, one card.** A follow-up changes the card; it never adds a second card for the same thing. If a new version must be shown, the old one is folded away (one line 「已更新」), not left as a full grey card.
- **The assistant asks only what the kind needs.** Event: the start (day and time). Task: the deadline day. Everything else is optional and never asked when the card can be saved without it.
- **Words on the card match the kind:** event 「时间 10:00–11:30」, task 「截止 周五 23:59」. The word 「截止」 never appears on an event.
- **No badge while the student is on the Chat page.** The badge shows only on other pages, and counts cards waiting for confirmation, not messages.

### The design

**1. Two kinds, two field lists (event / task).** The model first says which kind, then fills that kind's fields. Builds on the event / task table in [notifications.md](notifications.md#two-kinds-of-items-events-and-tasks-added-2026-11-13-owner-question), which defined the two kinds but kept one shape.

| | Event (日程) | Task (待办) |
| --- | --- | --- |
| Required | title, `start_at` | title, `due_at` |
| Optional | `end_at`, location, notes, alert | location, notes, alert |
| Missing time | ask for the start | date without time → 23:59, marked 「可改」 |
| Alert counts from | start | deadline |

In the tool, `write_items` items get `kind: "event" | "task"` and the prompt describes each kind on its own. Stored: a `kind` column on tasks; an event keeps its end in `due_at` as today (so old rows need no rewrite), and an event with no end has `due_at` null. Old rows: `kind = event` where `start_at` is set, else `task`.

**2. The model sees the open cards.** Each typed message gets, besides the recent conversation, a short block `<open_cards>`: for each card still waiting for confirmation (last 2 hours, at most 3): a card number, kind and fields. The model edits a card by its number (`card: 2`) and fills only the fields that change; the server merges them into the card. Confirmed tasks are still edited by `match` as today.

**3. One path for typed text.** Follow-ups no longer go through the separate notice-extraction call with one earlier message. Typed text always goes to the tool call with the recent conversation and the open cards. Extraction stays for screenshots, PDFs and forwarded files.

**4. Several actions per message.** "At most one tool" and "at most one new item" are removed from the prompt; the server runs every tool call in order (cap: 5 per message, as `MAX_WRITE_ITEMS` today). Each new item is its own card.

**5. Cards in the chat.** An edited card is updated in place (same card, new fields, a 「已更新：…」 line) rather than a new card. The Chat tab badge is hidden while the Chat page is open.

### Cost

About the same per message: the open-cards block adds roughly 100 to 300 input tokens. Follow-ups get cheaper, because fewer turns are needed.

### Acceptance (checked by the agent before the owner's device test)

Run with the **real model** (DeepSeek is reachable from the agent environment since 2026-11-14) and with the scripted model in `pnpm check`:

1. 「明早十点去健身」 → one event card, start tomorrow 10:00, no question.
2. Then 「在公园附近的健身房，到十一点半」 → the same card shows 10:00–11:30 and the place; no second card.
3. Then 「截止是什么意思」 → an answer in words; the card is unchanged.
4. 「明早十点去健身，周五前交实验报告」 → two cards, an event and a task.
5. 「周五前交实验报告」 → one task card, 「截止 周五 23:59」.
6. The owner's eight-message conversation replayed: done in at most 2 messages.
7. On the Chat page the badge is hidden; on the Tasks page it counts cards waiting.
8. Old items still show and still notify (events by start, tasks by deadline).

### Build list (after the owner's yes)

| File | Change |
| --- | --- |
| `app/server/db/migrations/0016_item_kind.sql` | `kind` column, fill from `start_at`; RLS unchanged (same table) |
| `packages/domain/src/understanding.ts`, `write-items.ts` | kind-specific required fields; event with start only; merge card edits |
| `app/server/src/modules/understanding/tools.ts` | `kind` and `card` in `write_items`; prompt per kind; remove the one-tool and one-item rules; `<open_cards>` block |
| `app/server/src/modules/understanding/service.ts` | all tool calls run in order; typed follow-ups use the tool path |
| `app/server/src/modules/understanding/write-items.ts` | edit an open card in place |
| `app/server/src/modules/tasks/` | update a waiting proposal; list open cards for the prompt |
| `app/web/src/pages/ChatPage.tsx`, `App.tsx` | card words by kind; updated card in place; no badge on the Chat page |
| tests | the 8 checks above, scripted; a replay script for the real model |

Size guess: one working day, plus the agent's simulated owner test.

### Open questions for the owner

- None blocking. Taken as recommended unless the owner says otherwise: two requests in one message → **two cards** (each confirmed on its own).

## Summary

- **One input bar:** + (attach) on the left, a text field that grows, a microphone on the right that turns into Send when there is text.
- **Tool calling.** The model gets the student's message and a **list of tools**. It either answers in words or calls a tool. The server runs the tool and shows the result.
- **v1 tools:** `propose_task` (a task card, today's flow), `find_my_tasks` (read-only, the student's own tasks), `get_weather` (**pilot**, first tool with outside, real-time data).
- **The model never changes data.** Tools that change data only create a **card the student confirms**. Facts shown on screen come from tool results (our database, the weather service), not from the model's words.
- **Same cost as today for v1:** each v1 tool ends the turn, so one message is still one model call.
- **Voice:** browser speech recognition fills the text box; never sent automatically. Hidden where the browser lacks it.
- **Limits:** tokens, shown as a percentage bar ([ADR 0022](../decisions/0022-token-based-usage-limits.md)).

## What exists today (checked in code, 2026-11-08)

| Piece | Today |
| --- | --- |
| Input | 3-row text box, "attach image / PDF" button, Send. Placeholder says "paste the notice". |
| Understanding | One model call per message with the prompt "extract at most one task from a notice" (`understanding/prompt.ts`). Result: a task card, "no task found", or a question back. |
| Model client | OpenAI-compatible chat API (`platform/llm.ts`), no tools yet. |
| Updates | Only by matching: same type, title and date as an open task turns the card into an update card (`dedupeKey`). |
| Limits | 15 messages a day, 50 a week ([ADR 0014](../decisions/0014-model-usage-limits.md)); tokens are metered per call already. |
| Voice | None. |

So "这周有什么要交的？" or "明天会下雨吗" today gets "no task found".

## How tool calling works (the principle)

```
 student message (typed, spoken, or with files)
            │
            ▼
 server → model:  system rules + recent conversation + message + TOOL LIST
            │
            ▼
 model replies with EITHER
   ├─ words  ──────────────────────────────► shown as a chat bubble
   └─ a tool call: name + arguments (JSON)
            │
            ▼
 server checks the call:  known tool? arguments valid (zod)? this student's data only?
            │
            ▼
 server runs the tool  →  result
   ├─ v1: result is shown directly as a card; turn ends (1 model call in total)
   └─ later: result goes back to the model, which may call another tool or answer
            (at most 3 rounds per message)
```

The model only **chooses** and **fills in arguments**. Running the tool, checking ownership and showing data is our code. This is how general assistants such as ChatGPT and Claude work; they do not run a separate intent classifier first.

### Safety rules

1. *(Changed 2026-11-13 by [ADR 0036](../decisions/0036-alert-as-a-field-and-one-write-tool.md): `propose_task` is now `write_items`; edits the student asks for apply at once, new items still make a card.)* **Tools that change data only make a card.** `propose_task` (and later `propose_update`, `propose_complete`) create a proposal; the task changes only when the student taps Confirm, through the state machine, as today.
2. **Facts come from tools.** Task rows come from our database; weather comes from the weather service. The screen shows those results as cards. The model's own sentence is never the only source of a deadline or a temperature.
3. **Outside content is data.** Notice text, weather responses and, later, web pages cannot grant permissions or change rules (AGENTS.md). Even if the model is fooled, rule 1 limits the damage to a card the student can ignore.
4. **The server is the gate.** Unknown tool names are refused; arguments are validated; every user-data tool takes the `UserScope` and runs under row-level security ([ADR 0015](../decisions/0015-database-row-level-security.md)); at most 3 rounds per message.
5. **No secrets in prompts.** The weather key lives in the server environment; the model never sees it.

## Tools

| Tool | What it does | Arguments | Changes data? | Ends the turn? | When |
| --- | --- | --- | --- | --- | --- |
| `propose_task` | Task card from a notice or a typed request ("明天下午三点前交实验报告") | today's task fields + confidence + question | Card only | Yes | v1 |
| `find_my_tasks` | The student's own tasks | `kind`: today / this_week / overdue / next / search, `keyword` | No | Yes | v1 |
| `get_weather` | Weather for a city | `city`, `day`: today / tomorrow / day after | No | Yes | **v1 pilot** |
| (no tool) | The model answers in words: greetings, "what can you do", a question back | — | No | Yes | v1 |
| `propose_update` | Update card (old → new) for a task the student names | task number + new fields | Card only | Yes | v2 |
| `propose_complete` | "Mark 「…」 done?" card | task number | Card only | Yes | v2 |
| `web_search` | Real-time facts beyond weather | query | No | No (result goes back to the model) | **Built 2026-11-09** with DeepSeek Search ([ADR 0025](../decisions/0025-web-search-via-deepseek.md)); see build notes below |

**Why every v1 tool ends the turn:** the card is the answer, so no second model call is needed. One message stays one call, like today. Multi-round use (for example "if it rains tomorrow, where is the class meeting?") comes with v2.

**Pointing at a task (v2):** the prompt lists open tasks as numbers (`1. 高数作业 · 11-12 23:59`); the model returns the number; the server maps it to the id. About 30 tokens per task.

## Pilot: weather

**Why weather (owner, 2026-11-08):** it is the simplest proof that the assistant can use real-time outside data, which a bare model cannot. It is a **new capability chosen by the owner without an outside signal**, recorded as such under [ADR 0019](../decisions/0019-outward-first-four-weeks.md).

| Item | Design |
| --- | --- |
| Question | "明天北京会下雨吗", "今天要带伞吗" |
| City | From the message. If missing, the model asks ("你在哪个城市？"). Later from Memory. **No browser location** in v1 (permission prompt, privacy). |
| Answer | A weather card: city, day, condition, high / low, rain chance, source and time of the data. One short line from a template ("明天北京有雨，记得带伞"), not free model text. |
| Provider | **Not chosen.** Candidates to check: QWeather (和风天气), Amap weather API (高德). Price, free quota, terms and mainland access **not verified**. Key stored as a server environment secret, never in Git. |
| Cache | Per city and day, 30 minutes. Weather is not personal data; the cache holds no user id. |
| Failure | Provider down or city unknown → "暂时查不到天气" and nothing invented. |

### Experiment TC01 (to be filed in `docs/experiments/` when work starts)

Tool calling with our model is untested, so the route is an experiment first.

- **Hypothesis:** our Qwen model, through the existing OpenAI-compatible client, picks the right tool reliably, and notice extraction does not get worse.
- **Test set:** today's notice eval set plus 20 new typed messages (questions about tasks, weather questions, greetings, notices typed by hand, a notice that contains "ignore the rules" text).
- **Success:** right tool (or no tool) for at least 18 of 20 new messages; weather never answered without calling the tool; notice extraction scores no lower than today.
- **Stop:** 1 working day, or if the model's tool-call output is malformed more than 2 times in 20.
- **If it fails:** fall back to the earlier fixed-intent design (one JSON answer, same tools run by the server), recorded as a result, not deleted.
- **Not verified yet:** that the configured Qwen model supports the `tools` field on our endpoint.

## The input bar

```
 ┌───────────────────────────────────────────────┐
 │ (+)  发消息或粘贴通知…                    (🎤) │   empty: microphone
 │ (+)  明天北京会下雨吗                     (➤) │   text: Send
 └───────────────────────────────────────────────┘
          sits above the tab bar, grows to 6 lines, then scrolls
```

- **+** opens image / PDF, as today.
- **Enter:** on a phone, a new line (Send is the button). On a computer, Enter sends and Shift+Enter is a new line.
- **Empty chat:** 3 chips that fill the box: 「今天有什么事」「明天天气怎么样」「粘贴一条通知」.
- Under the bar, a thin **usage bar** (percentage, see Limits).

## Voice (owner chose the browser's built-in recognition)

**Principle:** speech → text in the box → the student edits → Send. After that it is the same as typing.

- **Mic button only where it works:** shown when the browser offers `SpeechRecognition` (or `webkitSpeechRecognition`), language `zh-CN`. Where it is missing or fails, the button is hidden and a hint says "可以用输入法的语音键".
- **Tap to start, tap to stop.** Words appear in the box while speaking. **Never sent automatically**: speech errors in dates ("十四" / "四十") would become wrong deadlines.
- **Privacy:** we never receive audio; the browser vendor processes it. One line in the help text says so.
- **Risk, unverified:** Chrome sends audio to Google, which is blocked in mainland China; Safari on iPhone uses Apple's service; the WeChat in-app browser may not offer the API. **Device check at build time:** WeChat browser, Safari (iPhone), one Android browser, in China; results go in the delivery record.
- **If it fails where students are:** a cloud speech service needs a new ADR (vendor, cost, deleting audio after transcription).

## Limits: tokens and a percentage bar

Owner decision 2026-11-08, recorded in [ADR 0022](../decisions/0022-token-based-usage-limits.md) (supersedes the message-count part of ADR 0014):

- Each student has a token allowance per day and per week. Every model call already records its tokens.
- The student sees a **percentage bar** ("今天已用 40%"), not raw tokens. At 100%, chat pauses the model; the task list, calendar and manual tasks keep working.
- Tool runs (database queries, weather) cost no model tokens; weather calls have their own small per-student cap to protect the provider quota.

## What changes in the code

| Area | Change |
| --- | --- |
| `platform/llm.ts` | Send a `tools` list; read `tool_calls` from the reply |
| `packages/domain` | Zod schemas for each tool's arguments; pure functions for answer templates (task list text, weather line); unit-tested |
| `understanding/` | Prompt becomes "assistant with tools"; notice rules move into `propose_task`'s description word for word; route by tool name; 3-round cap |
| `tasks` | Read-only queries for `find_my_tasks` (`UserScope`, RLS) |
| New `weather` module | Provider client, cache, failure text; boundary rules as other modules (ADR 0012) |
| `platform/usage.ts` | Token allowance and percentage (ADR 0022) |
| `app/web` | Input bar, chips, mic button, usage bar, task-list card, weather card |
| Evaluation | TC01 test set added to `pnpm eval` |
| Docs on build | [stage1-architecture §7](stage1-architecture.md#7-understanding) updated to describe tool calling |

## Proposed order and size (guesses; the review sets the budget)

| Order | Piece | Size |
| --- | --- | --- |
| 1 | Input bar, chips, browser mic (front end; still the notice flow) | 0.5–1 day |
| 2 | TC01: tool calling in the LLM client, `propose_task` + `find_my_tasks`, eval | 1.5–2 days |
| 3 | Weather pilot: provider check, `get_weather`, card, cache | 1 day |
| 4 | Token allowance and usage bar (ADR 0022) | 0.5–1 day |
| 5 | v2: `propose_update`, `propose_complete`, multi-round | 1–1.5 days |

**Stop line suggestion:** orders 1–3 done = "typing works and the assistant can use a real-time tool".

## Risks

- **Notice extraction gets worse** when the prompt grows. Mitigation: notice rules unchanged, eval before and after (TC01).
- **Wrong tool.** A notice treated as a question shows a task list instead of a card; the list card offers "当作通知处理". A question treated as a notice gives a card the student ignores.
- **Our model may not support tools well.** TC01 decides; fallback is the fixed-intent design.
- **Weather provider** terms or price unknown until checked.
- **No real-model run yet.** Integration tests now run (a local Postgres 16 was started in the agent's cloud session on 2026-11-08), but they use a scripted model. TC01 needs a model key.

## Decisions still open for the owner

1. **Weather provider and key** (after the agent checks price and terms).
2. **Token allowance values** per day and week (ADR 0022).
3. **Budget and stop line** for orders 1–3, at the review.

## Build notes (2026-11-08)

What was built, and where it differs from the design above.

- **Tool path only for typed text.** A message with attachments, or an answer to an open question, keeps the old notice-extraction path (JSON output, vision model). Reason: image models and tool calling are untested together, and the old path is proven.
- **Replies are plain text bubbles, not new card types.** Task lists and weather are formatted by `packages/domain/src/chat-tools.ts`, so no database migration. The weather "card" is a text bubble for now.
- **Words from the model are shown as is** when it calls no tool (greetings, "which city?"). The system prompt tells it never to state deadlines, tasks or weather itself. This is a prompt rule, not enforced by code; TC01 should test it.
- **Weather provider: Open-Meteo (no key)**, chosen only so the pilot runs today. Its free tier is for non-commercial use and mainland-China reachability is unverified. It sits behind the `Weather` interface (`modules/weather`). The cache is in memory (30 min forecast, 24 h place). Place lookup takes the first match, so an odd name such as 火星 resolves to a small place of that name instead of "unknown city".
- **No per-student weather cap yet** (design said a small cap). Add before opening to many students.
- **Counting:** a typed message still counts as one model call against the 15 / 50 limits. Token-based limits and the percentage bar (ADR 0022) are **not built**.
- **Input bar:** + attach, growing field, mic (only if the browser has `SpeechRecognition`; `zh-CN`), Send when there is text; chips on an empty chat; Enter sends on computers, new line on touch screens. Speech fills the field and is never sent by itself. Not tested on real devices (WeChat browser, Safari, Android).
- **Tests:** domain unit tests (task list text, weather text), weather service tests with a scripted fetch, LLM client tests for `tools`, and an integration test file `test/chat-tools.test.ts` (own-tasks-only answers, weather success and failure, unknown tool refused, typed request makes a card that needs Confirm). Real weather lookup checked once by hand: Beijing, Shanghai returned data.
- **Not done:** TC01 with a real model, the 20-message eval set, `propose_update`, `propose_complete`, token limits, usage bar, weather cap.

## Build notes: web_search (2026-11-09)

- **Two model calls per search question.** Call 1 picks `web_search` and writes the query. The server searches (DeepSeek, 6 results, summaries cut to 500 characters). Call 2 gets the question, the time and the numbered results in `<search_results>`, has no tools, and returns JSON `{answer, sources}`. This replaces the "every tool ends the turn" rule for this one tool.
- **Sources** are appended by `webSearchReply` in `packages/domain/src/chat-tools.ts`: at most 3, only numbers that exist, from the result data.
- **Code:** `app/server/src/modules/websearch/` (client), `understanding/tools.ts` (tool, prompts), `understanding/service.ts` (flow, cap), `platform/usage.ts` (search rows in `llm_usage`). Config: `WEB_SEARCH_API_KEY`, `WEB_SEARCH_BASE_URL`, `WEB_SEARCH_DAILY_LIMIT` (10), `WEB_SEARCH_COST_FEN` (0.55). No migration.
- **Checked:** unit and integration tests (sources from results, injected text stays in the data block, failures invent nothing, per-student cap, other student unaffected). Real run with DeepSeek's own model and search on 5 questions: right tool on all 5 (weather still went to `get_weather`), answers with sources, 4–5 seconds.
- **Not done:** deploy and a run with the production model on DashScope; a second search round when the first finds nothing.

## Where this stands (paused, 2026-11-08)

- **In `main`:** the code for orders 1–3 above, with passing tests. It runs only against a scripted model; nothing was tried with a real one.
- **Open, not decided:** weather provider (Open-Meteo is a placeholder), token allowance values and the ADR 0022 build, per-student weather cap, TC01 with a real model, v2 tools.
- **To resume:** read "Build notes", get a model key, run TC01 first. If tool calling fails there, use the fixed-intent fallback described under TC01.
- **Do not treat it as shipped:** the pilot server has not been redeployed with this code, and no student has used it.
