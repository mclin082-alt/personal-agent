# Memory

> Language: English.

中文摘要：记忆是每人一份「我的记忆」文档（ADR 0043）：学生在「资料库 → 系统文件 → MEMORY.md」里看到全文（ADR 0044，之前在设置里），可以直接改、保存、清空；模型通过 `remember` 往里加一行（归到 近况 / 没办完的事 / 偏好 / 关于我 小标题下，带日期），或按原文改 / 删一行，不能整份重写，每次改动在回复里说一句。所有学生都有。助理自己的文件（ADR 0045）：IDENTITY.md（名字，默认「助理」，界面跟着变）、SOUL.md（说话方式和分寸，有默认）、AGENTS.md（人纠正它做事方式时记下的规矩），也在系统文件里，人能改，模型用 `remember` 的 `file` 参数改一行；PROACTIVE_PREFERENCES.md 是「主动找你」那行话的另一个入口。每次改动都记进流水（ADR 0046），按天显示成 memory/日期.md，带出处（你的原话或整理的理由）；名单里的人，对话安静 20 分钟后后台整理一次（最多每小时一次），补漏记、划掉过时的、合并重复的。另有「咖啡」文件，真实付款后由服务器写。同一份文档有三个读者：每条聊天（整份带上）、读路径（开口时补背景，事项背景只给 `PROACTIVE_USER_IDS`）、主动循环（不开口时）。Muse 的写入规矩和「不吓到人」的取用规矩写在提示词里。

**Status:** The memory document: built 2026-12-03, not on the host yet ([ADR 0043](../../decisions/0043-memory-one-document.md), [delivery](../../delivery/memory-one-document.md)); it replaces 关于我 (on the host since 2026-11-13) and the three judgment files of ADR 0041 (on the host since 2026-12-03). Coffee on the host since 2026-11-09. The read path: on the host since 2026-12-03 ([delivery](../../delivery/read-path-v1.md)).

## What the student sees

资料库 → 系统文件 lists it as `MEMORY.md` with its size and when it last changed (ADR 0044); opening it shows the whole document in one text box (up to 6,000 characters): edit, save, clear. A save made after the assistant changed the document is refused and the newer text is shown. In chat, every change the assistant makes is said in its reply: 「记下了：…」「已更新：…（替换了：…）」「划掉了：…」. The coffee file is listed as `memory/coffee.md`, read and delete only.

## How it works

- **Files:** table `memories`, one row per student and file, row-level security.

| File | Written by | Given to the model |
| --- | --- | --- |
| `memory` 我的记忆 | The student in Settings, and the model through `remember` | With every chat message (one-call chat and agent runtime), and to every proactive look |
| `identity` IDENTITY.md | The person in System files; the model through `remember` (`file: identity`) only when named or asked for a new name | With every chat message and proactive look, as the assistant's own files; the web app shows the name |
| `soul` SOUL.md | The same; the model only when asked to talk differently | Same |
| `agents` AGENTS.md | The same; the model when the person corrects how it works (a lesson, dated, with its scope) | Same |
| `coffee` 咖啡 | The server, after a paid Luckin order (evidence) | Only when `order_luckin` is offered |

- **The document** is plain text. The model files lines under headings (`## 近况`, `## 没办完的事`, `## 偏好`, `## 关于我`, or one already there; made when missing), each line `- 事实（12月3日）`. `remember` takes `add`, `section` and `replace`: add a line; or replace or remove the one line that `replace` (part of its text, copied from the document) fits. No match, or more than one, changes nothing and the reply says so. The same fact again only gets the new date. Nothing else in the document changes, so a bad call can spoil one line at most. Over 6,000 characters, adds are refused until something is removed.
- **No expiry in code.** Lines carry their dates; the prompt tells the model to remove a dated 近况 line that is plainly over when it notices one.
- **Rules in the prompt** (from Muse's system prompt, ADR 0043): write before answering, once per fact; memory is not a transcript or a log; when things change, update the old line where it is; never passwords, codes, ID numbers or other people's private matters. Using it: no surprises, only what the message needs.

- **The assistant's own files** ([ADR 0045](../../decisions/0045-assistant-own-files.md)): IDENTITY, SOUL and AGENTS are not stored until the person (or the model) changes them; until then their default is shown and used (`MEMORY_DEFAULTS`; AGENTS starts empty). Saving one empty brings the default back. They go last in every chat prompt and into every proactive look as `<your_own_files>`, introduced as style that never overrides the rules. IDENTITY and SOUL lines carry no date. PROACTIVE_PREFERENCES.md is `proactive_settings.preferences` shown as a file, listed only for people on the proactive list.
- **The trail** ([ADR 0046](../../decisions/0046-memory-trail-and-upkeep.md)): table `memory_log`, one row per change to MEMORY.md or an own file, written in the change's transaction: `remember` from chat (with the person's words, at most 120 characters), the person's save (「你改了」), the upkeep pass (with its reason) and one row per pass. System files shows it as `memory/YYYY-MM-DD.md`, the last 30 days, read only, deletable per day.
- **The upkeep pass** (ADR 0046, `app/server/src/modules/upkeep/`): for `PROACTIVE_USER_IDS`; checked every 10 minutes; runs when the person said something since the last pass, the conversation has been quiet 20 minutes and the last pass is over an hour old. One metered call (`UPKEEP_SYSTEM_PROMPT`) with the conversation since the last pass (24 hours, 40 turns at most), MEMORY.md, AGENTS.md and today's trail; at most 5 one-line changes to MEMORY.md or AGENTS.md, through `remember`'s door. Never IDENTITY or SOUL. No chat message.
- **Which files go into a prompt is a fixed rule** (`ALWAYS_MEMORIES`, `TOOL_MEMORIES`), not a search.
- **One document, three readers.** Every chat message carries it; the read path uses it to fill in questions without context; the proactive loop reads it when the student says nothing ([proactive](proactive.md)).

### Read path

The student often asks without context: 「导员回了吗」「今晚还去吗」「考试带啥」. For students in `PROACTIVE_USER_IDS`, every typed message (one-call chat and agent runtime) carries:

| Context | Where | New? |
| --- | --- | --- |
| The memory document | System prompt, as data | No (every student) |
| Every other open item, read-only | `<background_items>` in the message, one line each (kind, title, time, place, requirements) | Yes |
| Items this conversation wrote, numbered for edits | `<items_in_conversation>` | No |
| Recent conversation, 6 turns within 2 hours | `<recent_conversation>` | No |

- **No search: the whole state goes in.** A document of at most 6,000 characters and a few dozen items are small; a search at this size only adds a way to miss.
- **Which items:** still ahead (soonest first), then those whose time passed in the last 7 days (latest first), then those without a time; a repeating item once, at its next occurrence (same title); at most 30; items already numbered in the conversation are not repeated (`backgroundItems`).
- **Answer rule** (`BACKGROUND_RULES`): find what the message is about in the background, answer in words as one combined reply that starts with half a sentence naming it (「按你在等导员回奖学金材料来看：…」); do not ask which thing they mean; ask one short question only when two things fit equally and a wrong guess would do the wrong thing; if nothing fits, answer as usual and never invent a background. Titles and times are copied exactly; this is the one case where the model may mention items in words; listing items still goes through `find_my_tasks`. The background is context, not a request: no tool call for it unless the message asks.
- **Read only.** It changes no item and sends nothing unasked.
- **Done when** the student does not need a second sentence. Evidence: `pnpm -F @pa/server replay:background` (real model, simulated student), then the owner's own use.
- Model writes are read-modify-write under a row lock; a student's save carries the version it loaded. Two writers cannot lose an update.

## Rules and limits

- **The model writes only the memory document, one line at a time, through `remember`,** for every student. Files from evidence (coffee) are server-only. Every save is said in the reply.
- Memory text in a prompt is marked as data.
- Deleting the account deletes all memory ([security](../platform/security.md)).
- No dreaming (a nightly synthesis of who this person is), people pages, confidence per line or memory search yet: after ADR 0046.

## Where the code is

| Part | File |
| --- | --- |
| File names and titles; the document's size, `remember` (`applyRemember`, `rememberReply`) | `packages/domain/src/memory.ts` |
| Service, repository, routes | `app/server/src/modules/memory/` |
| Which files go into a prompt; `remember` and its rules (`REMEMBER_PROMPT_ADDITION`, `MEMORY_USE_RULES`) | `app/server/src/modules/understanding/service.ts`, `tools.ts` |
| Migration from the four files | `app/server/db/migrations/0020_memory_one_document.sql` |
| Read path: which items, their line; answer rules | `packages/domain/src/background.ts`; `BACKGROUND_RULES` in `app/server/src/modules/understanding/tools.ts` |
| System files (the editor) | `app/web/src/pages/SystemFiles.tsx` |
| The trail and the upkeep reply | `packages/domain/src/memory-log.ts`; table in `app/server/db/migrations/0021_memory_log.sql` |
| The upkeep pass and its prompt | `app/server/src/modules/upkeep/` |

## Open questions

- Proposed ([ADR 0048](../../decisions/0048-search-past-conversation-for-own-words.md)): a read-only `search_conversation` tool and the rule "asked for the person's own words, search the past conversation first" (Muse's note, section 7.4); decisions carry their date and reason.
- The next steps of ADR 0043, in order: daily log, background upkeep, dreaming, people and groups, search.
- Read path v2, chosen by what acceptance shows: goals, long projects and people in memory; a longer conversation window (today instead of 2 hours).
