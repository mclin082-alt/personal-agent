# Chat

> Language: English.

中文摘要：学生在一个聊天框里打字、说话或发图片。助手把通知里的事**直接写进日历**，回复里按天显示写进去的结果，可以一键「撤销」；改时间也直接生效，旧的一项划掉，新回复只显示改了什么。缺开始时间或截止时间时先问，问清楚之前不保存。助手还能回答问题、查任务、查天气、联网搜索。

**Status:** on the host, except "write first" (N17, built 2026-11-16, real-model regression 9 of 9; **not on the host yet**; [ADR 0039](../../decisions/0039-write-first-and-show-the-day.md)). It replaces the item cards of chat round 2 (built 2026-11-14, never on the host). Screen: [mock-up 5](calendar-mockups/5-chat-written-and-edited.webp).

## What the student sees

**Input bar:** + (attach image or PDF) · a text field that grows to 6 lines · a microphone that becomes Send when there is text. On an empty chat, example chips fill the box. Enter sends on a computer and makes a new line on a phone.

**Voice:** the browser's own speech recognition (`zh-CN`) writes into the box; the student edits and sends. It is never sent by itself. Where the browser has no recognition, the microphone is hidden. We never receive audio.

**Replies:**

| The student says | They get |
| --- | --- |
| 明早十点健身，周五前交实验报告，周三下午两点开组会 | 「已添加 3 项」 and a small day view for each day touched: items already there in grey, the new ones in colour with 「新」; 交实验报告 at 23:59 marked 「可改」; 「与『大学英语』时间重叠」 under 开组会 if they overlap. Under it: 「点任意一项可以修改」 and 「撤销这 3 项」 |
| 组会改到三点 | 「已修改 1 项」 with only 组会 on its day: 「开始：11月18日 14:00 → 15:00」. In the earlier reply 组会 is struck through with 「已改 ↓」 |
| 明天开班会 | 「班会几点开始？」 Nothing is saved until the answer |
| 这个考试提前一天提醒我 | Applied at once, listed old → new: 「提醒：提前 10 分钟 → 提前 1 天」 |
| Tap an item in a reply | The item form ([items](items.md)) |
| Tap 「撤销这 3 项」 | The items this message added are removed, except those edited or ticked since |
| 这周有什么要交的 | The list of the student's tasks |
| 明天北京会下雨吗 | Weather, from the weather service |
| 今年六级什么时候考 | An answer with up to 3 numbered sources |
| 帮我写一份六级备考计划 | A document card ([libraries](libraries.md)) |
| A screenshot or PDF of a notice | Written and shown by day, as above |
| 帮我坚持每天背单词 | A goal plan card, confirmed by a tap ([goals](goals.md)) |

## How it works

- Typed text goes to the model with the tool list, recent conversation and the items this conversation wrote, numbered (`<items_in_conversation>`); for students in `PROACTIVE_USER_IDS` also every other open item as read-only background, so a question without context is answered from it ([memory, read path](../agent/memory.md#read-path)) ([loop](../agent/loop.md), [tools](../agent/tools.md), [prompts](../agent/prompts.md)). Images and PDFs go through notice extraction.
- **Write first.** `write_items` saves each item with its required time at once, through the same function as the form. The reply stores what it wrote (`messages.items`); the page draws the day views from the saved rows, not from the model's words.
- **The assistant asks only what the kind needs**: an event its start, a task its deadline. Nothing optional is asked.
- **An edit names the item by its number**; a title keyword is the fallback, and two matches get a question.
- **Words match the kind**: an event shows its time 「10:00 · 到 11:30」; a task its deadline. 「截止」 never appears on an event.
- **More than 3 days touched:** a list grouped by day instead of day views.

## Rules and limits

- Up to 3 tool calls per message; up to 10 items per `write_items` call.
- The assistant cannot mark done, cancel or delete; the student does that in the form or with 「撤销」.
- Confirm cards remain for goal plans and Luckin orders, and for item cards made before N17 (they can still be confirmed or rejected).
- Uploads: JPEG, PNG, WebP; PDF up to 5 pages; up to 4 images per message. Other types are refused at upload ([ADR 0017](../../decisions/0017-s3-upload-file-types.md)).
- Each message counts against the usage limit ([models](../agent/models.md)).
- **No badge** on the Chat tab: nothing waits for a tap any more.
- WeChat messages land in the same chat ([wechat](wechat.md)).

## Where the code is

| Part | File |
| --- | --- |
| Chat page, goal cards | `app/web/src/pages/ChatPage.tsx` |
| Reply that shows the saved days, 「撤销」 | `app/web/src/pages/ItemsReply.tsx` |
| Input bar, microphone | `app/web/src/pages/ChatComposer.tsx` |
| Message intake, uploads, conversation | `app/server/src/modules/inbox/` |
| Understanding, tools | `app/server/src/modules/understanding/` (`write-items.ts` for items) |
| Saving items, undo, reply read-back | `app/server/src/modules/tasks/service.ts` |

## Open questions

- Voice is not checked on real devices in China (WeChat browser, Safari, Android).
