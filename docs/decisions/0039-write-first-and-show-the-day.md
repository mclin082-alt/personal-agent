# ADR 0039 · New items are written at once and shown on the day; the student corrects there

> Language: English.

中文摘要：提议把「先出卡片、点确认才生效」改成「直接写进日历，在对话里把当天的日历给学生看，写错了在日历上手改或让助手改，一键撤销整批」。同时把手动添加做得和 Apple 日历一样顺手，并补上全天、重复、第二次提醒三个字段。第二稿（11-16 下午）加入：助手和手动走同一个入口、时间重叠不拦截、不做 Today 那种「先预览再提交」。**状态：已接受（11-16），已做完（11-16，N17），还没上服务器。需要你做的：** 做完后在手机上验收一次；文末「Answers」里的任何一条都可以再改。

Date: 2026-11-16. Status: **Accepted** 2026-11-16 (owner judged the six mock-up screens and said to build). Built 2026-11-16 (task N17, [record](../delivery/n17-calendar.md)); not on the host yet. It supersedes [ADR 0036](0036-alert-as-a-field-and-one-write-tool.md) decision 4 ("new items still need the student's confirm") and the rule "a card is confirmed before it becomes an item" in [items](../design/features/items.md). Related: [chat](../design/features/chat.md) · [research: reminder channels](../research/reminder-channels-2026-11.md).

## Context

- **Our strength is many items from one input.** One notice or one sentence can hold 5 or 6 things. Confirming 5 cards one by one hides that strength.
- **Owner's direction (2026-11-16):** the calendar is the one record. The agent only fills in the fields; the student and the agent both edit the same item. Showing the written day is how a person checks: you see where everything landed.
- **Competitors' users ask for the same thing from the other side:** a 理旦 user wants a button to add an item without AI (Feishu table "Feedback & Competitors", 2026-11-16).
- A confirm card that nobody taps is a reminder that never fires. Today an unconfirmed card is never notified.

## Decision

1. **A new item with its required time is written at once** as a normal item. No confirm card.
2. **The reply shows the day itself**: a live view of each day that got new items, drawn from the saved data, new items marked. It is our own calendar view, not a picture.
3. **The student corrects on that view**: tap an item to open the form, or tell the assistant. One 「撤销」 under the reply removes everything that message added.
4. **A missing required time is still asked**, and nothing is written for that item until it is answered. A guessed time is a silent wrong reminder.
5. **Adding by hand is a first-class path**: tap an empty slot or +, choose 日程 or 待办, fill the fields. No model call.
6. **Fields follow Apple Calendar where a notice or a notification can use them.** Added: all-day, repeat on any item, a second alert. Left out: invitees, travel time, attachments, URL.
7. **One record.** Items written by the assistant and by hand are the same rows; the last edit wins; an edit by the assistant is listed old → new, as today.
8. **One door** (second draft). The form and the assistant's tool call the same server function with the same field rules. The assistant has no store, draft or card of its own; it is a second pair of hands on the same form. The history row says which hand: the form, or a chat message.
9. **An overlap never blocks a write.** Both items are saved, drawn side by side, and named in one line of the reply. Today blocks by default; the owner's test write failed on it ([research](../research/today/2026-11-16-calendar-write/README.md)).
10. **No preview step.** Today previews every write and commits with a fingerprint, because it writes into the user's real Apple Calendar and has no undo there. We own the store: the write is cheap to undo, so the saved day is the preview. If we later write into Apple Calendar ourselves, this is decided again for that path.
11. **The record follows Apple's two objects** (event, reminder) and keeps the zone and the repeat rule, so a later export to Apple Calendar (bet step 2) is a mapping, not a redesign. The export itself is not part of this decision.

## Alternatives

- **Keep cards (today, with chat round 2's several cards per message).** Safest: nothing is saved without a tap. But 5 items need 5 taps, and an untapped card never reminds.
- **An editable box in chat, with replaced versions greyed out (as ChatGPT does for writing).** Good for text; for dated items it is a second place that shows them, beside the calendar. The owner prefers one place.
- **One card for the whole batch, one confirm.** One tap instead of five, but still a step before the calendar, and the student cannot see how the day looks.

- **Preview, then commit with a fingerprint (Today).** Right when the write lands somewhere we cannot undo. For our own store it is the confirm card again under another name.
- **Write straight into the student's Apple Calendar instead of our own.** The student already looks there and Apple's alerts are reliable. But from a web page it is one-way at best, Today needs the user's Mac switched on to do it, and our reminders and "did you finish" need our own record anyway.

## Consequences

- **The model's output now creates items without a tap.** Until now the model could only propose. The server still checks every field, the state machine is unchanged, and the model still cannot mark anything done or cancelled. The record of each item says it came from a chat message, so it can be undone and audited.
- **A wrong time can remind wrongly** before the student looks. The guards are decision 4, the day view in the reply, and undo. Watch for it in the pilot; every wrong write becomes a chat regression case.
- **Part of chat round 2 is replaced before it reached the host**: several cards per message, and editing a waiting card. Goal plans keep their card (a plan is a proposal, not an item).
- The Chat tab badge "cards waiting" loses its meaning for items.

## Answers (2026-11-16)

The screens: [calendar-mockups](../design/features/calendar-mockups/README.md).

The owner judged the design from the six mock-up screens and said to build. The proposals below were not objected to and stand; each is open to change.

1. **Write-first for every new item**, one rule.
2. **Fields:** add all-day, repeat, a second alert. Leave out invitees, travel time, attachments, URL and every grouping field (calendar, list, tags, subtasks, flag, priority). "Urgent" waits for an alarm or a phone call.
3. **「撤销」 stays on the message**; it removes only items not edited or ticked since.
4. **Repeat:** each occurrence is its own item, an end date is required, the rule is kept beside them.
5. **The assistant cannot delete or cancel** in this change; the student deletes in the form.
6. **An edit in chat** (owner): the changed item is struck through in the earlier reply; the new reply shows only what changed. Unchanged items stay.
7. **Tab name stays 待办** (owner: no new names). The calendar is the page; tasks hang below it. Views: 日 · 周 · 月, no year. A phone opens on 日 and has no 周 (agent's answer: seven columns are too narrow); iPad and computer open on 周.
