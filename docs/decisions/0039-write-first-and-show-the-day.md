# ADR 0039 · New items are written at once and shown on the day; the student corrects there

> Language: English.

中文摘要：提议把「先出卡片、点确认才生效」改成「直接写进日历，在对话里把当天的日历给学生看，写错了在日历上手改或让助手改，一键撤销整批」。同时把手动添加做得和 Apple 日历一样顺手，并补上全天、重复、第二次提醒三个字段。**需要你做的：** 回答文末 4 个问题并说「同意」，同意之前不动代码。

Date: 2026-11-16. Status: **Proposed** (owner's direction 2026-11-16; not accepted, not built). If accepted it supersedes [ADR 0036](0036-alert-as-a-field-and-one-write-tool.md) decision 4 ("new items still need the student's confirm") and the rule "a card is confirmed before it becomes an item" in [items](../design/features/items.md). Related: [chat](../design/features/chat.md) · [research: reminder channels](../research/reminder-channels-2026-11.md).

## Context

- **Our strength is many items from one input.** One notice or one sentence can hold 5 or 6 things. Confirming 5 cards one by one hides that strength.
- **Owner's direction (2026-11-16):** the calendar is the one record. The agent only fills in the fields; the student and the agent both edit the same item. Showing the written day is how a person checks: you see where everything landed.
- **Competitors' users ask for the same thing from the other side:** a 理旦 user wants a button to add an item without AI (Feishu table "Feedback & Competitors", 2026-11-16).
- A confirm card that nobody taps is a reminder that never fires. Today an unconfirmed card is never notified.

## Decision (proposed)

1. **A new item with its required time is written at once** as a normal item. No confirm card.
2. **The reply shows the day itself**: a live view of each day that got new items, drawn from the saved data, new items marked. It is our own calendar view, not a picture.
3. **The student corrects on that view**: tap an item to open the form, or tell the assistant. One 「撤销」 under the reply removes everything that message added.
4. **A missing required time is still asked**, and nothing is written for that item until it is answered. A guessed time is a silent wrong reminder.
5. **Adding by hand is a first-class path**: tap an empty slot or +, choose 日程 or 待办, fill the fields. No model call.
6. **Fields follow Apple Calendar where a notice or a notification can use them.** Added: all-day, repeat on any item, a second alert. Left out: invitees, travel time, attachments, URL.
7. **One record.** Items written by the assistant and by hand are the same rows; the last edit wins; an edit by the assistant is listed old → new, as today.

## Alternatives

- **Keep cards (today, with chat round 2's several cards per message).** Safest: nothing is saved without a tap. But 5 items need 5 taps, and an untapped card never reminds.
- **An editable box in chat, with replaced versions greyed out (as ChatGPT does for writing).** Good for text; for dated items it is a second place that shows them, beside the calendar. The owner prefers one place.
- **One card for the whole batch, one confirm.** One tap instead of five, but still a step before the calendar, and the student cannot see how the day looks.

## Consequences

- **The model's output now creates items without a tap.** Until now the model could only propose. The server still checks every field, the state machine is unchanged, and the model still cannot mark anything done or cancelled. The record of each item says it came from a chat message, so it can be undone and audited.
- **A wrong time can remind wrongly** before the student looks. The guards are decision 4, the day view in the reply, and undo. Watch for it in the pilot; every wrong write becomes a chat regression case.
- **Part of chat round 2 is replaced before it reached the host**: several cards per message, and editing a waiting card. Goal plans keep their card (a plan is a proposal, not an item).
- The Chat tab badge "cards waiting" loses its meaning for items.

## Open questions for the owner

1. Write-first for every new item, or only when a message has 2 or more (a single item keeps its card)? Proposed: **every item**, one rule.
2. Fields: is the add list (all-day, repeat, second alert) and the leave-out list right?
3. How long does 「撤销」 stay? Proposed: it stays on the message; it removes only items not edited or ticked since.
4. Repeat on any item: proposed to reuse how goal items repeat (each occurrence is its own item), with an end date required.
