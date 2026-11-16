# ADR 0036 · The notification time is an ordinary field; one chat write tool; asked-for edits apply at once

> Language: English.

中文摘要：提醒时间改成每个事项的普通字段（默认提前 10 分钟，活动和待办一样），对话里只有一个写工具 `write_items`（新建或修改，一条或多条）。新建仍要学生点确认；学生在对话里要求的修改直接生效，回复逐条列出“旧 → 新”。**需要你做的：** 如果你希望修改也要点确认，或待办要恢复“前一晚 21:00”提醒，说一声即可。

Date: 2026-11-13. Status: **Accepted**; decision 4 ("new items still need the student's confirm") is superseded by [ADR 0039](0039-write-first-and-show-the-day.md) (2026-11-16). Original status: Accepted (owner: "按我刚才说的修改设计"、"做好了晚上打包给我"; the two details marked "agent's answer" were decided by the agent to build the same evening and are open to change). Partly supersedes [ADR 0035](0035-web-push-notifications-for-home-screen-app.md) decisions 2 and 3, and rule 1 of the [chat-input design](../design/features/chat.md) ("tools that change data only make a card") for edits. Related: [design · notifications, round 2](../design/features/notifications.md) · [record](../delivery/notifications-r2.md).

## Context

- Owner review of round 1: the notification time was treated as special (rules per kind, a separate tool `set_reminder`), while it is just a parameter of the item, like its title. Changing any other field by chat had no tool at all.
- The owner wants one write path: from the input box many items at once, or one field of one item; either way it is a write.

## Decision

1. **Every item stores its own alert** (minutes before its start or deadline, or off). It is set when the item is written: what the input says, else the student's default.
2. **One default per student, 10 min**, for events and deadlines alike (agent's answer to the open question; the round-1 evening-before notification is dropped for new items). Changing the default changes new items only.
3. **One chat write tool `write_items`** creates or edits one or many items and can change the default. It replaces `propose_task` and `set_reminder`.
4. **New items still need the student's confirm** on a card (one per message).
5. **Edits the student asks for in their own message apply at once** (agent's answer; earlier recommendation was a card). The tool has no state field, so done and cancel stay with the student; the server checks ownership and ranges; the reply lists every change old → new.

## Alternatives

- **Edits through a confirm card.** One rule for every write, but the app holds one card per message, so several edits cannot be confirmed together without a new multi-item card. Kept as the fallback if a wrong edit is seen in the pilot.
- **Keep per-kind defaults (events 10 min, deadlines 2 h).** Closer to round 1, but it is the "special" behaviour the owner asked to remove.

## Consequences

- Migration 0015 gives existing items the value round 1 would have used, so nothing already planned changes timing.
- A wrong edit by the model is visible in the reply but not stopped beforehand. Watch for it in the pilot.
