# Calendar redesign: the six screens

> Language: English. Status: **accepted by the owner 2026-11-16; built 2026-11-16, not on the host** (task N17). The built screens: [n17-calendar](../../../delivery/n17-calendar.md). The owner judged the design from these screens, so they are the target look; the rules are in [items](../items.md) and [UI layout](../ui.md). If a screen and a rule disagree, ask the owner.

Sample data only (invented courses and tasks). Live canvas, private to the owner: https://claude.ai/artifact/971AppgNRHGgqytEZ64Jnu

| # | Screen | Picture |
| --- | --- | --- |
| 1 | 待办 tab on a phone: opens on today's day view; tasks panel below | [1-day-view.webp](1-day-view.webp) |
| 2 | Month view on a phone; the picked day listed below | [2-month-view.webp](2-month-view.webp) |
| 3 | Add by hand: 日程 | [3-add-event.webp](3-add-event.webp) |
| 4 | Add by hand: 待办, with the 时间 switch | [4-add-task.webp](4-add-task.webp) |
| 5 | Chat: three items written and shown by day; one edited (old struck through, only the change shown) | [5-chat-written-and-edited.webp](5-chat-written-and-edited.webp) |
| 6 | iPad and computer: week view, tasks column on the right | [6-ipad-week-view.webp](6-ipad-week-view.webp) |

![1 day view](1-day-view.webp) ![5 chat](5-chat-written-and-edited.webp)

![6 iPad week view](6-ipad-week-view.webp)

## Sources

`source/*.dc.html` are the canvas files. To redraw the pictures after a change: `node source/shoot.js source .` from this folder (Playwright; `mini-dc.js` stands in for the canvas runtime, enough for these files only).
