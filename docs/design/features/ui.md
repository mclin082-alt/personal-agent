# UI layout

> Language: English.

中文摘要：版式照 Muse（ADR 0044）：浅色 / 深色 / 跟随系统；平板和电脑是左侧图标竖栏（助理头像在顶、菜单在底），手机是底栏；七个标签：对话、搜索、动态、灵感、目标、待办、资料库。设置是 Muse 那样的弹窗。聊天顶上是助理头像，点开右边栏看定时任务和「今天」它做了什么。资料库分「文件」（文档）、「媒体」（图片）和「系统文件」，「我的记忆」就是系统文件里的 MEMORY.md；助理的名字、说话方式和做事规矩是 IDENTITY.md、SOUL.md、AGENTS.md（ADR 0045）。「待办」页就是日历（日 / 周 / 月），任务挂在日历下面（手机）或右边（平板、电脑）。只显示已经做好的东西，没有「即将推出」。界面文字全部中文。

**Status:** Muse's layout (ADR 0044): built 2026-12-03, not on the host yet. Before it: on the host, except the calendar-first 待办 tab (N17, built 2026-11-16, not on the host yet; [ADR 0039](../../decisions/0039-write-first-and-show-the-day.md)). Target screens: [calendar-mockups](calendar-mockups/README.md); Apple's forms: [research](../../research/apple-calendar/README.md).

Calendar redesign draft: [Calendar redesign](https://claude.ai/artifact/971AppgNRHGgqytEZ64Jnu) (claude.ai artifact, owner-only).

## What the student sees

```
 phone                                  iPad / computer (700px and wider)
 ┌ ☰ ───────── face ──────────────┐     ┌──────┬──────────────────────────────┐
 │              助理               │     │ face │            face              │
 │   page                          │     │ 对话 │             助理              │
 │                                 │     │ 搜索 │   page                       │
 ├─────────────────────────────────┤     │ 动态 │                              │
 │ 对话 搜索 动态 灵感 目标 待办 资料库│     │ 灵感 │                              │
 └─────────────────────────────────┘     │ 目标 │                              │
                                         │ 待办 │                              │
                                         │资料库│                              │
                                         │  ☰  │                              │
                                         └──────┴──────────────────────────────┘
```

Muse's palettes, light or dark: 浅色 / 深色 / 跟随系统 (default) and an accent colour in Settings → 通用 → 外观. The assistant has a face (our own drawing) and the name 「助理」 until it has an IDENTITY file.

| Tab | What it holds |
| --- | --- |
| 对话 Chat | The one conversation ([chat](chat.md)). The face and name at the top open the profile panel (below). No badge |
| 搜索 Search | One box over items, documents, goals and the lines of MEMORY.md; tapping a hit opens it. Not the conversation |
| 动态 Feed | What it brought unasked, newest first: proactive messages it sent (♡ = 「有用」) and documents it wrote; 讨论 opens Chat about it |
| 待办 Tasks | The calendar is the page; tasks hang below or beside it (below) ([items](items.md)) |
| 灵感 Ideas | Muse's rows: a dot, a title in the assistant's voice (「我可以……」), one line, ··· with 试试 and 不感兴趣. Grouped (出行, 日程, 健康与习惯). Each is a thing that works today; tapping opens Chat with the text filled in |
| 目标 Goals | 正在跟 (green dot): per goal a check box (达成) and one status line; 新建目标 by category ([goals](goals.md)) |
| 资料库 Library | A side list (search, 文件 → 文档, 媒体 → 图片, 系统文件 at the bottom). 图片: pictures sent in chat. 文档: a card wall ([libraries](libraries.md)). 系统文件: a table 名称 · 类型 · 最后修改 · 大小 of the assistant's files: `AGENTS.md`, `IDENTITY.md`, `SOUL.md` (its own files, 「默认」 until changed, [ADR 0045](../../decisions/0045-assistant-own-files.md)), `MEMORY.md` (the memory document, [memory](../agent/memory.md)), `PROACTIVE_PREFERENCES.md` (listed students), `memory/coffee.md` after a paid order, and `memory/YYYY-MM-DD.md`, the trail of every memory change that day with where it came from ([ADR 0046](../../decisions/0046-memory-trail-and-upkeep.md), read only, deletable); all but coffee and the trail edited here. The name shown on the rail, over the chat, in the panel and in the feed is IDENTITY.md's |

**The profile panel** (Muse's right panel): the face, the name, 在线; 「N 个定时任务」: the proactive looks of a listed person (早上 / 中午 / 晚上回看 with the time, 聊完回看) and the next three items with a reminder; 「今天」: today's proactive looks with what came of them and the reason, items written from chat, documents written, a memory change, each with its time. Docked on the right from 1200px; over the page below that.

## The 待办 tab: the calendar is the page

The tab keeps its name (owner, 2026-11-16: no new names).

```
 phone                                   iPad / computer
 ┌───────────────────────────────┐      ┌────┬──────────────────────────┬──────────┐
 │ 11月 2026    ‹ ›   日 月    + │      │对话│ 11月 2026 ‹ › 日 周 月 + │ 待办     │
 │ 一  二  三  四  五  六  日     │      │待办│ 一 二 三 四 五 六 日      │ 已过期   │
 │ ⑯  17  18  19  20  21  22    │      │灵感│ ┌──┐                     │ ○ …      │
 │ 全天  四级报名                 │      │资料│ │  │ ┌──┐                │ 今天     │
 │ 08 ┌ 高等数学 ───────────┐    │      │ 库 │ └──┘ │  │                │ ○ …      │
 │ 12 ○ 取快递                   │      │    │  week grid               │ 接下来   │
 ├── 待办  过期 1 · 今天 1 ──────┤      │    │                          │ (the form│
 │ ○ 填助学金申请表   昨天 18:00  │      │    │                          │ opens    │
 │ ○ 交实验报告       周五 23:59  │      │    │                          │ here)    │
 ├───────────────────────────────┤      └────┴──────────────────────────┴──────────┘
 │ 对话    待办    灵感    资料库  │
 └───────────────────────────────┘
```

| Question | Answer |
| --- | --- |
| Views | **日 · 周 · 月** on iPad and computer (700px and wider); **日 · 月** on a phone (seven columns are too narrow; the week strip covers the week). No year view |
| What opens first | **Phone: 日, on today**, scrolled to now, with the week strip on top. **iPad and computer: 周** |
| Moving | ‹ › step a day, a week or a month; 「今天」 shows when away from today |
| Week | Titles wrap to two lines; the second line is the place. Overlapping items sit side by side |
| Month | The grid with one dot per item (at most 3; red = overdue); the picked day's items listed under it; tapping the day again opens 日. On a phone the 待办 panel folds to one line in 月 and opens again in 日 |
| Where tasks are | Twice, on purpose: at their time in the calendar, as a one-line pill with a circle; and in the 待办 panel: 已过期 (red), 今天, 接下来 |
| The 待办 panel | Phone: docked at the bottom; its handle cycles open (45% of the height) → full → one line (「待办 · 过期 1 · 今天 1」). Wide: a column on the right (300px; 340px from 960px) |
| 目标 (goals) | A row at the top of the panel, leading to the goals list ([goals](goals.md)) |
| Adding | **+**, or tap an empty slot: a one-hour block appears there and the form opens. Phone: a full-screen sheet. Wide: in the right column; the calendar stays visible |
| The form | A switch 日程 / 待办 on top. 日程: 标题 · 开始 · 结束 · 全天 · 重复 · 地点 · 提醒 · 第二次提醒 · 备注. 待办: 标题 · 备注 · 截止日期 · 时间 (a switch; off = date only, due 23:59) · 重复 · 提醒 · 第二次提醒 · 地点. 「删除」 only on an existing item. Dates and times use the device's own pickers |

**Version and update (2026-11-16):** when the host has a newer version than the open page, a blue bar 「有新版本 · 更新」 sits at the top; 更新 reloads into the new version. Settings shows the version at the bottom. How it works: [deployment](../platform/deployment.md).

**Settings (☰, top left on a phone, bottom of the rail on a wide screen):** Muse's window, a list on the left and the section on the right (on a phone, the list first): 通用 (account, usage today and this week, appearance) · 消息渠道 (WeChat for listed students) · 设备与提醒 ([notifications](notifications.md)) · 权限 (what needs a confirm; 主动找你 for listed students) · 数据 · 帮助与支持 · 法律信息 (the data notice) · 退出登录. Memory is in 资料库 → 系统文件.

## Rules

- **Nothing unbuilt is shown**: no "Coming soon", no placeholder cards (owner, 2026-11-12).
- **Labels are Chinese** (B18 step 1). Each icon has an `aria-label`.
- **The header stays fixed** at the top while the chat scrolls.
- Visual: Muse's look (dark: near-black page, dark grey cards; or light), the accent colour for the person's messages and primary buttons, our own inline SVG icons and avatar.
- Not shown, because nothing is behind them: Muse's Spaces, videos, voice and podcasts, the chat list and new chat, Invite, Browser, Wallet, Secure store.
- Phone first; a wider layout for tablet and computer.
- Example text from Ideas or Goals is cleared once used.

## Where the code is

| Part | File |
| --- | --- |
| Rail, tabs, header, settings toggle, avatar | `app/web/src/App.tsx`, `Icons.tsx` |
| Profile panel | `app/web/src/pages/AgentPanel.tsx` |
| Search, Feed, Ideas, Goals | `app/web/src/pages/SearchPage.tsx`, `FeedPage.tsx`, `SamplePages.tsx`, `GoalsSection.tsx` |
| Settings window, appearance | `app/web/src/pages/SettingsPage.tsx`, `app/web/src/theme.ts` |
| Library, system files | `app/web/src/pages/LibrariesPage.tsx`, `SystemFiles.tsx` |
| 待办 tab: shell and panel, calendar views, form | `app/web/src/pages/TasksPage.tsx`, `CalendarPage.tsx`, `DayView.tsx`, `WeekView.tsx`, `calendar-utils.ts`, `TaskForm.tsx`, `TaskRow.tsx` |
| Screen check at four widths | `scripts/screen-check/n17-shoot.cjs` |
| Pages | `app/web/src/pages/` |
| Styles | `app/web/src/styles.css` |

## Open questions

- Do students recognise the icons without help? Not checked with students.
- Not built: a timetable in Memory shown in the calendar; a task detail page with history; an activity log.
- Not built (N17, owner 2026-11-16): the 「原通知」 row at the bottom of the form for an item made from a notice; days of the neighbouring months in the month grid; our own date and time picker (the device's is used, so the format follows the device).
- A phone has no week view: check with students whether the week strip is enough.
