# UI layout

> Language: English.

中文摘要：底部四个图标标签：对话、待办、灵感、资料库；右上角齿轮是设置。只显示已经做好的东西，没有「即将推出」。界面文字全部中文；手机、平板、电脑各有布局。

**Status:** on the host. The Chat badge change (chat round 2) is not on the host yet.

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
