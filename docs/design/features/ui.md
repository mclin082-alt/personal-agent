# UI layout

> Language: English.

中文摘要：底部四个图标标签：对话、待办、灵感、资料库；右上角齿轮是设置。只显示已经做好的东西，没有「即将推出」。界面文字全部中文；手机、平板、电脑各有布局。

**Status:** on the host. The Chat badge change (chat round 2) is not on the host yet.

## Proposed change (2026-11-16): the calendar is the page, tasks hang below it

**Accepted by the owner 2026-11-16; not built** (task N17). It goes with the proposed change in [items](items.md) and [ADR 0039](../../decisions/0039-write-first-and-show-the-day.md). **Pictures of all six screens: [calendar-mockups](calendar-mockups/README.md)** (the target look; live canvas https://claude.ai/artifact/971AppgNRHGgqytEZ64Jnu, private to the owner). Apple's forms: [research](../../research/apple-calendar/README.md).

**The tab keeps its name, 待办** (owner, 2026-11-16: no new names; the first draft renamed it 日历). What changes is the inside: today the calendar is a toggle inside Tasks and opens on the month. Proposed:

```
 phone                                   iPad / computer
 ┌───────────────────────────────┐      ┌────┬──────────────────────────┬──────────┐
 │ 11月 2026          日 月    + │      │对话│ 11月 2026    日 周 月  + │ 待办     │
 │ 一  二  三  四  五  六  日     │      │待办│ 一 二 三 四 五 六 日      │ 已过期   │
 │ ⑯  17  18  19  20  21  22    │      │灵感│ ┌──┐                     │ ○ …      │
 │ 全天  四级报名                 │      │资料│ │  │ ┌──┐                │ 今天     │
 │ 08 ┌ 高等数学 ───────────┐    │      │ 库 │ └──┘ │  │                │ ○ …      │
 │ 09 └────────────────────┘    │      │    │      └──┘                │ 接下来   │
 │ 10 ┌ 大学英语 ───────────┐    │      │    │                          │ ○ …      │
 │ 12 ○ 取快递                   │      │    │  week grid               │ (a form  │
 ├── 待办  过期 1 · 今天 1 ──────┤      │    │                          │ opens    │
 │ ○ 填助学金申请表   昨天 18:00  │      │    │                          │ here)    │
 │ ○ 交实验报告       周五 23:59  │      └────┴──────────────────────────┴──────────┘
 ├───────────────────────────────┤
 │ 对话    待办    灵感    资料库  │
 └───────────────────────────────┘
```

| Question | Answer |
| --- | --- |
| Which views | **日 · 周 · 月** on iPad and computer; **日 · 月** on a phone (seven columns are too narrow; the week strip covers the week). No year view: nothing a student does needs it |
| What opens first | **Phone: 日, on today**, scrolled to now, with the week strip on top. **iPad and computer: 周** |
| Month | The grid with dots; the picked day's items listed under it; tapping the day again opens 日 |
| Where tasks are | Twice, on purpose. At their time in the calendar, as a one-line pill with a circle (as Apple does). And in the 待办 panel under the calendar: 已过期 (red), 今天, 接下来 |
| The 待办 panel | Phone: docked at the bottom, about a third of the screen; tap its handle to fold it to one line (「待办 · 过期 1 · 今天 1」) or open it to full height. Wide screens: a column on the right |
| Adding | **+**, or tap an empty slot: a one-hour block appears there and the form opens. Phone: a full-screen sheet. Wide: in the right column, the calendar stays visible |
| The form | A switch 日程 / 待办 on top. 日程: 标题 · 开始 · 结束 · 全天 · 重复 · 地点 · 提醒 · 第二次提醒 · 备注. 待办: 标题 · 备注 · 截止日期 · 时间 (a switch; off = date only, due 23:59) · 重复 · 提醒 · 第二次提醒 · 地点 |
| 目标 (goals) | A row at the top of the open 待办 panel, leading to the goals list |

**Build list** (added to the list in [items](items.md))

| Step | Files |
| --- | --- |
| Calendar as the page of the 待办 tab; view switch (日 / 月 on a phone, 日 / 周 / 月 wide); opens on 日 (phone) or 周 (wide) | `app/web/src/App.tsx`, `Icons.tsx`, `pages/CalendarPage.tsx`, `styles.css` |
| Week strip, all-day strip, now line; a week grid from the same day column | `app/web/src/pages/DayView.tsx`, new `WeekView.tsx` |
| 待办 panel under (phone) or beside (wide) the calendar, foldable; goals row | `app/web/src/pages/TasksPage.tsx` → panel, `TaskRow.tsx` |
| Form as a sheet (phone) or right column (wide), with the 日程 / 待办 switch and the time switch | `app/web/src/pages/TaskForm.tsx` |
| Screen check at phone, iPad and computer widths | owner test simulation + screenshots |

## What the student sees

```
 ┌────────────────────────────── ⚙ ┐
 │                                  │
 │   page                           │
 │                                  │
 ├──────────────────────────────────┤
 │  对话    待办    灵感    资料库    │   icon tabs
 └──────────────────────────────────┘
```

| Tab | What it holds |
| --- | --- |
| 对话 Chat | The one conversation and its cards ([chat](chat.md)). Badge: cards waiting, hidden while on Chat |
| 待办 Tasks | 目标 section on top ([goals](goals.md)); overdue, today, upcoming; calendar toggle with the day timeline ([items](items.md)) |
| 灵感 Ideas | Example prompts that work today; tapping one opens Chat with the text filled in |
| 资料库 Libraries | Documents ([libraries](libraries.md)) |

**Settings (⚙):** 记忆 ([memory](../agent/memory.md)) · 提醒 ([notifications](notifications.md)) · Connectors: WeChat for listed students, Luckin for listed students · 帮助 (contact line) · 账号 (sign out).

## Rules

- **Nothing unbuilt is shown**: no "Coming soon", no placeholder cards (owner, 2026-11-12).
- **Labels are Chinese** (B18 step 1). Each icon has an `aria-label`.
- **The header stays fixed** at the top while the chat scrolls.
- Visual: white background, rounded cards, light blue gradient, our own inline SVG icons.
- Phone first; a wider layout for tablet and computer.
- Example text from Ideas or Goals is cleared once used.

## Where the code is

| Part | File |
| --- | --- |
| Tabs, header, badge, settings toggle | `app/web/src/App.tsx`, `Icons.tsx` |
| Pages | `app/web/src/pages/` |
| Styles | `app/web/src/styles.css` |

## Open questions

- Do students recognise the icons without help? Not checked with students.
- Not built: a timetable in Memory shown in the calendar; a task detail page with history; an activity log.
