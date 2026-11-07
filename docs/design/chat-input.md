# Chat input: typing and voice

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

**中文摘要：** 打字的消息先判断意图（通知、修改、完成、提问、其他），所有改数据的操作仍要你点确认卡。语音的原理是把声音转成文字，再走和打字一样的流程。第一版建议不自己做语音识别，先用手机输入法自带的语音输入，同时用一个小实验看浏览器识别在国内能不能用。**你要做的：**看文末「Decisions for the owner」里的 5 个决定。

Status: **Proposed design, no code** (2026-11-08). Follows the gap found by the owner in [ui-muse-style](ui-muse-style.md#gaps-this-design-does-not-fix). The owner chose "typed text gets an intent step" on 2026-11-08. Owner answers 2026-11-08 are recorded under "Owner answers" at the end; some change this design and are not yet folded in. Budget and stop line: the 2026-11-08 review. Build status will live in [implementation-plan.md](../delivery/implementation-plan.md).

## Summary

- **One input bar:** + (attach) on the left, a text field that grows, a microphone on the right that turns into Send when there is text.
- **Every message gets an intent first:** notice, change, complete, question or other. One model call returns the intent and its content, the same call we make today.
- **The model still never acts.** Notice, change and complete each end in a **card the student confirms**. Questions are answered by **our own database query**, not by the model's words.
- **Voice is speech to text, then the same path as typing.** The text appears in the box for editing; it is never sent automatically.
- **Voice v1: no code of our own.** Phone keyboards already have a voice key (iOS, Sogou, iFlytek, WeChat keyboard). We make the text path good and run a small experiment before building a microphone button.

## What exists today (checked in code, 2026-11-08)

| Piece | Today |
| --- | --- |
| Input | 3-row text box, "attach image / PDF" button, Send. Placeholder says "paste the notice". |
| Understanding | One model call per message with the prompt "extract at most one task from a notice" (`understanding/prompt.ts`). Result: a task card, "no task found", or a question back. |
| Updates | Already exist, but only by matching: if the extracted task has the same type, title and date as an open task, the card becomes an update card (`tasks/service.ts`, `dedupeKey`). The student cannot say "change X". |
| Answers to our questions | Work: a reply to an open question is read together with the earlier notice. |
| Limits | 15 messages a day, 50 a week per student ([ADR 0014](../decisions/0014-model-usage-limits.md)). |
| Voice | None. |

So typing already reaches the model, but only as "a notice". "这周有什么要交的？" today gets "no task found".

## How it works (the principle)

```
 student types / speaks / attaches
            │
            ▼
   message saved (as today)
            │
            ▼
   ONE model call → { intent, content }      ← the model only classifies and extracts
            │
   ┌────────┼──────────┬────────────┬──────────────┐
 notice   change     complete     question        other
   │        │           │            │               │
 task card  update card  done card   our DB query     short reply +
 (today)   (old → new)  (tick?)     formats answer   what I can do
   │        │           │
   └── student taps Confirm ── then the task changes (state machine, as today)
```

Three rules make this safe:

1. **The model proposes; the student confirms.** Any change to data goes through a card, the same as today. A wrong intent costs one tap on "Ignore", never a lost task.
2. **Facts come from our database.** For a question, the model only says which question it is (for example "due this week"). The server runs that query on the student's own tasks and writes the answer from a template. The model cannot invent a deadline.
3. **Pasted text is data.** A notice that says "mark all tasks done" is still a notice. The intent comes from the student's own words; rule 1 makes a mistake harmless anyway.

## Intents

| Intent | Example (product text) | Result | v1? |
| --- | --- | --- | --- |
| `notice` | a pasted notice, or "明天下午三点前交实验报告" | Task card, as today. Typed commands that add a task are the same as a notice: both describe a task. | yes |
| `question` | "这周有什么要交的？", "今天有什么事" | Answer bubble with task rows (tap to open) | yes |
| `other` | "你好", "你能做什么" | Short reply and 3 suggestion chips | yes |
| `change` | "班会改到周五晚上七点" | Update card: task, old value → new value | v2 |
| `complete` | "作业交了" | Done card: "Mark 「高数作业」 as done?" | v2 |

**Why `change` and `complete` wait for v2:** they need the model to point at one of the student's tasks. That means sending the open task list (titles and deadlines) with every message: more tokens, and a new kind of mistake (the wrong task). v1 proves the intent step with the safe, read-only intents first. The owner may move them into v1 (decision 2).

### Questions v1 can answer

Fixed list, so answers are exact. The model picks one; anything else gets "I can answer these: ..." with chips.

| Query | Example |
| --- | --- |
| `today` | 今天有什么事 |
| `this_week` | 这周有什么要交的 |
| `overdue` | 有没有过期的 |
| `next` | 下一个截止是什么 |
| `search` + keyword | 高数作业什么时候交 |

### Pointing at a task (v2)

The prompt gets the open tasks as a numbered list (`1. 高数作业 · 11-12 23:59`). The model returns the number. The server maps the number back to the task id; the database row-level security ([ADR 0015](../decisions/0015-database-row-level-security.md)) still checks ownership. If two tasks fit, the card asks "which one?" with both.

## Model output (one call)

Extend today's extraction JSON instead of adding a second call, so the cost per message stays the same for notices:

```
{
  "intent": "notice" | "question" | "change" | "complete" | "other",
  ...today's task fields (used by notice, and by change in v2),
  "query": { "kind": "today" | "this_week" | "overdue" | "next" | "search", "keyword": string | null } | null,
  "task_ref": number | null        // v2: index into the open-task list
}
```

Validated by a zod schema in `packages/domain`, like `extractionSchema` today. An answer that fails validation is retried once, then "I didn't understand" (as today).

## The input bar

```
 ┌───────────────────────────────────────────────┐
 │ (+)  发消息或粘贴通知…                    (🎤) │   empty: microphone
 │ (+)  这周有什么要交的                     (➤) │   text: Send
 └───────────────────────────────────────────────┘
          sits above the tab bar, grows to 6 lines, then scrolls
```

- **+** opens image / PDF, as the button does today.
- **Enter:** on a phone, a new line (Send is the button). On a computer, Enter sends and Shift+Enter is a new line.
- **Empty chat:** 3 chips that fill the box: 「今天有什么事」「粘贴一条通知」「你能做什么」.
- **Microphone in v1:** see Voice. If we build no microphone button, the right side shows Send (greyed until there is text).

## Voice

### The principle

Voice is two steps: **speech → text**, then **text → the same pipeline as typing**. Only step one is new. It can happen in three places:

| Where speech becomes text | How | Cost | Works in China? | Privacy | Our work |
| --- | --- | --- | --- | --- | --- |
| **A. The phone keyboard** | The student taps the keyboard's own voice key | Free | Yes: Chinese keyboards (Sogou, iFlytek, WeChat keyboard, iOS) all have it | Handled by the keyboard vendor, as in every other app | **None** |
| **B. The browser** | Web Speech API behind our mic button | Free | **Not checked.** Chrome sends audio to Google, which is blocked in mainland China; Safari on iPhone uses Apple's service; the WeChat in-app browser may not offer it at all | Audio goes to the browser vendor | Small (about 0.5 day) |
| **C. A speech service** | We record audio and send it to a cloud speech-to-text service (for example Alibaba Cloud, iFlytek, Tencent) | Per minute of audio | Yes | Audio is personal data and passes our server; must be deleted after transcription | Medium (1–2 days), plus a key and a vendor choice |

### Recommendation

1. **v1 = A.** Make typing good; voice comes from the keyboard. Zero cost, works today in China.
2. **Run experiment VI01 (below) before building B or C.** Build a mic button only if students ask for it or A turns out to be awkward.
3. **Whatever we build, the text lands in the box for editing** and is never sent by itself: speech errors in dates ("十四" vs "四十") would become wrong deadlines.

### Experiment VI01 (to be written in `docs/experiments/` once the owner agrees)

- **Hypothesis:** students already use the keyboard voice key, so an in-app mic button adds little in the web phase.
- **Test:** (1) open the web app in WeChat's browser, Safari (iPhone) and one Android browser in China; record whether the Web Speech API exists and returns Chinese text. (2) Ask 3 students how they would say a task to the app, and watch whether they reach for the keyboard voice key.
- **Success:** at least 2 of 3 students use the keyboard voice key without help → stay with A.
- **Stop:** 1 hour of device testing plus the 3 student sessions; no code.
- **Then:** if B works in the browsers students use, build B; if not and students want voice, consider C with a new ADR (cost, vendor, audio deletion).

## Cost and limits

- A notice costs the same as today: one call.
- A question also costs one call, and counts toward 15 a day ([ADR 0014](../decisions/0014-model-usage-limits.md)). Students may ask many small questions. **Decision 4:** count questions, or answer the 5 fixed questions without the model when the text matches a chip exactly (free, but only for chip taps).
- v2 adds the open task list to every prompt: about 30 tokens per task. With 20 open tasks, about 600 extra tokens per message.

## What changes in the code

| Area | Change |
| --- | --- |
| `packages/domain` | Intent schema; query kinds; pure function that turns a query result into answer text (unit-tested, no database) |
| `understanding/prompt.ts` | Prompt becomes "classify, then extract"; notice rules stay word for word |
| `understanding/service.ts` | Route by intent; `question` calls a tasks query; `other` uses fixed reply text |
| `tasks` | Read-only queries: today, this week, overdue, next, search by keyword (all `UserScope`, RLS as today) |
| `app/web` | New input bar, chips, answer bubble with task rows |
| Evaluation | Add typed questions and chit-chat to the eval set (`pnpm eval`), so a prompt change cannot break notice extraction unnoticed |
| v2 | Update card and done card; open-task list in the prompt; `task_ref` mapping |

## Proposed order and size (guesses; the review sets the budget)

| Order | Piece | Size |
| --- | --- | --- |
| 1 | Input bar and chips (front end only; still the notice flow) | 0.5 day |
| 2 | Intent step with `notice`, `question`, `other`; fixed queries; eval set | 1.5–2 days |
| 3 | VI01 experiment (no code) | 1 hour + 3 students |
| 4 | v2: `change` and `complete` | 1–1.5 days |
| 5 | Mic button (B or C), only if VI01 says so | 0.5 day (B) or 1–2 days + ADR (C) |

**Stop line suggestion:** order 1 and 2 done = "typing works". Everything after is a separate decision.

## Risks

- **Notice extraction gets worse.** The prompt does more. Mitigation: notice rules unchanged, eval set run before and after.
- **Wrong intent.** A question read as a notice gives a task card; the student taps Ignore. A notice read as a question loses the task card: the answer bubble always offers "Treat it as a notice".
- **Untested real-model behaviour.** The agent's cloud environment had no database on 2026-11-07, so integration tests could not run there. The eval needs a session with a database and a model key.

## Decisions for the owner

1. **Scope of v1:** notice + question + other (recommended), or also change and complete?
2. **Questions:** a fixed list of 5 (recommended, exact answers), or free questions answered by the model from the task list (more flexible, can be wrong)?
3. **Voice v1:** keyboard voice key only, plus VI01 (recommended), or build a browser mic button now?
4. **Limits:** do questions count toward the 15 a day?
5. **Budget and stop line** for orders 1–2, at the review.

## Owner answers (2026-11-08)

Recorded as given; the design above is **not yet rewritten** to match.

- **Typing: build it.** Scope details (decisions 1 and 2) not answered: the owner did not follow them. Default until asked again: the recommended v1 (notice, question, other; fixed questions).
- **Voice: browser built-in (option B), not keyboard-only.** Agent note: the Web Speech API is unverified in China (Chrome depends on Google). The mic button must appear only where the browser offers it; elsewhere a hint says "use your keyboard's voice key". The VI01 device check becomes part of the build, not a gate before it.
- **Limits: tokens instead of message counts.** Reason given: it is how the owner's own AI use is metered. This reverses a point of [ADR 0014](../decisions/0014-model-usage-limits.md), which chose message counts because students cannot reason about tokens. **Needs a new ADR.** Agent proposal for it: limit by tokens internally (we already meter them per call), show the student a percentage bar, not raw tokens.
- **Question raised: intent step vs tool calling.** General assistants mostly let the model choose among tools (function calling) instead of a separate intent classifier. If adopted, the intent list above becomes a tool list (create task card, search my tasks, later web search). Same safety rule: tools that change data only produce cards. Open; the owner decides after the explanation in chat.
- **New idea: web access** (real-time facts such as weather). Not part of this design. Under the [ADR 0019](../decisions/0019-outward-first-four-weeks.md) outside-signal rule it waits until a signal (a student asking for it) or an owner decision.
