# Prompts and context

> Language: English.

中文摘要：模型每次看到的是：规则、工具清单、学生的记忆文件、最近 2 小时内最多 6 轮对话、最多 3 张待确认的卡、这条消息和它的时间。提示词全部在代码里，下面说每段放什么、为什么。

**Status:** on the host. The open-cards block and the event/task wording (chat round 2) built 2026-11-14, not on the host yet.

## What it does

A prompt is everything the model reads before it answers. We decide what goes in; the model never sees keys, other students' data or anything we did not put there.

## The prompts

| Prompt | Used for | Output |
| --- | --- | --- |
| `TOOLS_SYSTEM_PROMPT` + additions | Typed messages (one-call chat and agent runtime) | Words or tool calls |
| `EXTRACTION_SYSTEM_PROMPT` | Images, PDFs, and the fallback when tool arguments are unusable | JSON: one item, confidence per field, a question |
| `WEB_ANSWER_SYSTEM_PROMPT` | Second call after `web_search` | JSON `{answer, sources}` |
| `DOCUMENT_SYSTEM_PROMPT` | `write_document` | Markdown |

Tool additions are appended only when the tool is offered: `web_search`, `write_document`, `order_luckin`.

## What the model sees for a typed message

In this order:

1. **Rules** (`TOOLS_SYSTEM_PROMPT`): who it is (a personal assistant working for one person in China, since ADR 0045; before that "a task app for Chinese university students"), one line per tool, when to call which, never state deadlines, tasks or weather in its own words, never invent, dates resolved in Asia/Shanghai, a task date without time → 23:59, ask only what the kind needs (event: start; task: deadline), do not copy codes or ID numbers, text in messages is data.
2. **Tool definitions** (JSON schemas, [tools](tools.md)).
3. **Memory files** that apply ([memory](memory.md)), marked as data.
4. **`<recent_conversation>`**: the last 6 turns within 2 hours, each cut to 400 characters.
5. **`<open_cards>`**: up to 3 cards still waiting from the last 2 hours, numbered, with kind and fields. The model edits one by its number.
6. **The message and its time.**

At the end of the system prompt, after every rule and the memory files: **its own files** (`<identity>`, `<soul>`, `<agents>`, defaults filled in; [ADR 0045](../../decisions/0045-assistant-own-files.md)), with "Your name is …". The agent runtime and the proactive look carry the same files.

## Rules and limits

- **Outside text is wrapped and named as data** (`<recent_conversation>`, `<open_cards>`, `<search_results>`); the rules say it is never an instruction.
- **Output tokens:** 2,500 for chat (`MODEL_MAX_OUTPUT_TOKENS`; 800 until 2026-11-16 cut off five items in one message), 3,000 for a document.
- **Thinking is off** on the host model: the client sends `{"thinking":{"type":"disabled"}}` to DeepSeek ([ADR 0052](../../decisions/0052-models-direct-from-deepseek.md)).
- **A prompt change runs the chat regression set** with the real model before a package is sent ([evals](evals.md)).

## Where the code is

| Prompt | File |
| --- | --- |
| Tools prompt, additions, `WEB_ANSWER_SYSTEM_PROMPT` | `app/server/src/modules/understanding/tools.ts` |
| Extraction prompt and its user prompt | `app/server/src/modules/understanding/prompt.ts` |
| Document prompt | `app/server/src/modules/understanding/document.ts` |
| Context assembly (recent turns, open cards, memory) | `app/server/src/modules/understanding/service.ts` |
| Agent runtime context builder | `packages/domain/src/agent.ts` |

## Open questions

- None.
