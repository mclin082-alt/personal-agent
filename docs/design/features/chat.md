# Chat

> Language: English.

中文摘要：学生在一个聊天框里打字、说话或发图片，助手把通知变成卡片、回答问题、查任务、查天气、联网搜索。一件事只有一张卡，追问和修改都在这张卡上改；一条消息里有几件事就出几张卡。

**Status:** on the host. Chat round 2 (open cards, events with a start only, several cards per message, no badge on Chat) built 2026-11-14, passed the real-model regression set; **not on the host yet**.

## Proposed change (2026-11-16): new items are written at once, not put on cards

Not built; waiting for the owner's yes. The whole proposal is in [items](items.md) and [ADR 0039](../../decisions/0039-write-first-and-show-the-day.md). For this page it means: the item cards, several cards per message and the "cards waiting" badge go away; a reply that added items shows the day and one 「撤销」.

## What the student sees

**Input bar:** + (attach image or PDF) · a text field that grows to 6 lines · a microphone that becomes Send when there is text. On an empty chat, example chips fill the box. Enter sends on a computer and makes a new line on a phone.

**Voice:** the browser's own speech recognition (`zh-CN`) writes into the box; the student edits and sends. It is never sent by itself. Where the browser has no recognition, the microphone is hidden. We never receive audio.

**Replies:**

| The student says | They get |
| --- | --- |
| 明早十点去健身 | Card **日程** · 健身 · 明天 10:00 · 提前 10 分钟提醒 · [确认] [修改]. No question: an event needs only a start |
| 在公园附近的健身房，到十一点半 | **The same card** updates: 10:00–11:30 · 公园附近的健身房, with 「已更新：结束 11:30；地点」 |
| 截止是什么意思？ | An answer in words; the card stays as it was |
| 周五前交实验报告 | Card **待办** · 交实验报告 · 截止 周五 23:59 (time not given, marked 「可改」) |
| 明早十点去健身，周五前交实验报告 | **Two cards**, each confirmed on its own |
| 这个考试提前一天提醒我 | Applied at once: 「已修改「高数考试」：提醒：提前 10 分钟 → 提前 1 天。」 |
| 这周有什么要交的 | The list of the student's tasks |
| 明天北京会下雨吗 | Weather, from the weather service |
| 今年六级什么时候考 | An answer with up to 3 numbered sources |
| 帮我写一份六级备考计划 | A document card ([libraries](libraries.md)) |
| A screenshot or PDF of a notice | A card, as above |

## How it works

- Typed text goes to the model with the tool list, recent conversation and the cards still waiting ([loop](../agent/loop.md), [tools](../agent/tools.md), [prompts](../agent/prompts.md)). Images and PDFs go through notice extraction.
- **One thing, one card.** A follow-up changes the waiting card by its number; the server merges only the changed fields. A replaced card folds to one line 「已更新，见下方新卡片」.
- **The assistant asks only what the kind needs**: an event its start, a task its deadline. Nothing optional is asked.
- **Words match the kind**: an event shows 「时间 10:00–11:30」; a task 「截止 周五 23:59」. 「截止」 never appears on an event.
- A `match` that finds no confirmed task also looks among the waiting cards.

## Rules and limits

- Up to 3 tool calls and up to 5 cards per message.
- Uploads: JPEG, PNG, WebP; PDF up to 5 pages; up to 4 images per message. Other types are refused at upload ([ADR 0017](../../decisions/0017-s3-upload-file-types.md)).
- Each message counts against the usage limit ([models](../agent/models.md)).
- **Badge:** the Chat tab shows the number of cards waiting, but not while the Chat page is open.
- WeChat messages land in the same chat ([wechat](wechat.md)).

## Where the code is

| Part | File |
| --- | --- |
| Chat page, cards, badge | `app/web/src/pages/ChatPage.tsx`, `App.tsx` |
| Input bar, microphone | `app/web/src/pages/ChatComposer.tsx` |
| Message intake, uploads, conversation | `app/server/src/modules/inbox/` |
| Understanding, tools, card edits | `app/server/src/modules/understanding/` |
| Waiting cards (proposals) | `app/server/src/modules/tasks/` |

## Open questions

- Voice is not checked on real devices in China (WeChat browser, Safari, Android).
