# ADR 0044 · The app's layout follows Muse's

> Language: English.

中文摘要：界面照 Muse 抄（owner：「全抄 muse 的，它怎样我们怎样」）。暗色；助理有了脸和名字（自己画的头像，名字先叫「助理」，等 IDENTITY 文件）；宽屏是左侧图标竖栏（头像在顶、菜单在底），手机是底栏；标签变成 对话 · 搜索 · 待办 · 灵感 · 目标 · 资料库。聊天顶上是头像，点开右边栏：定时任务（主动回看、接下来的提醒）和「今天」它做了什么。灵感用 Muse 的版式（「我可以……」，分组，··· 里不感兴趣）；目标回到单独一页（正在跟 + 状态行，新建目标按分类）；资料库分「文档」卡片墙和「系统文件」表（名称、类型、最后修改、大小），「我的记忆」从设置搬到这里，就是 MEMORY.md。没有的东西不抄（Spaces、图片、视频、播客、多对话、盾牌和指纹两栏）。只改前端，没有改服务器和提示词。**状态：已接受（12-03），已做完，没上服务器。** 内部对齐（IDENTITY、SOUL、AGENTS、PROACTIVE_PREFERENCES、日志）是下一步。

Date: 2026-12-03. Status: **Accepted** 2026-12-03 (owner: 「全抄muse 的 它怎样我们怎样 写代码」, after 「先对齐UI 在对齐内部细节」). Built 2026-12-03; not on the host yet. Changes the layout in [ui](../design/features/ui.md) (four tabs and a gear), B05 (goals folded into Tasks) and the place of memory in [memory](../design/agent/memory.md) (Settings → 记忆).

## Context

- The owner compared the app with Muse's iPad screens (chat with the profile panel, Ideas, Goals, Documents, System files) and found ours reads as "a task app": no face, no name, memory hidden in Settings, nothing that shows the assistant is at work when nobody types.
- Muse's own breakdown (shown to the owner on 2026-12-03) says files as state matter more in China: a black-box memory does not pass the trust bar. The System files view, with last-modified times, is the visible half of that.
- Most of what Muse's screens show we already have as data: the memory document (ADR 0043), proactive looks and their decision log (ADR 0041), reminders, documents, goals. They were spread over Settings and several pages.

## Decision

1. **Look:** Muse's dark palette for everyone (no light theme); user messages in a blue bubble.
2. **Face and name:** our own avatar (a blue orb with eyes; not Muse's character) at the top of the rail, over the chat, and in the profile panel. Name 「助理」 until the IDENTITY file exists.
3. **Navigation:** iPad and computer (700px and wider): an icon rail on the left edge, the avatar on top, the menu (Settings) at the bottom. Phone: the bottom bar with the same six tabs, the menu top left. Tabs in Muse's order: 对话 · 搜索 · 待办 · 灵感 · 目标 · 资料库. 待办 (the calendar) has no Muse counterpart and stays: it is our base.
4. **Chat:** the avatar and name sit at the top centre; tapping either opens the profile panel (docked on the right from 1200px, over the page below that): 「N 个定时任务」 (the proactive looks of a listed person, the next three reminders) and 「今天」 (proactive looks and their outcome with the gate's reason, items written from chat, documents written, the memory change), each with its time.
5. **Ideas:** Muse's rows: a dot, a title in the assistant's voice, one line, ··· with 试试 and 不感兴趣 (hidden on this device). Written by us, each one a thing that works today; generated from memory is a later step.
6. **Goals:** its own tab again: 正在跟 with a green dot; per goal a check box (达成, after a confirm) and one status line (this week's count, the next step, the end date); tapping the title shows the plan as before; 新建目标 as a list of categories that opens chat with a starter.
7. **Search:** one box over items, documents, goals and the lines of MEMORY.md, in the page. Not the conversation.
8. **Library:** a side list (search, 文件 → 文档, 系统文件 at the bottom). 文档: a wall of cards, a preview on top, name and 「文本 · N 分钟前」 below, 新建文档 top right. 系统文件: a table (名称 · 类型 · 最后修改 · 大小) of the files that exist: `MEMORY.md` (the memory document, edited here as before, with the same version check) and `memory/coffee.md` once there is a paid order. Settings no longer has 记忆.
9. **Not copied, because we have nothing behind them** (owner, 2026-11-12: nothing unbuilt is shown): Spaces, images, videos, podcasts, the 「Chats」 list and new chat (one conversation today), the panel's two other tabs (their content was not in the screenshots), Invite.

## Alternatives

- **Keep the light theme, follow the system.** Closer to what we had; the owner asked for Muse as it is.
- **Copy Muse's character and name.** Not ours to use; the face and the name come from the IDENTITY file next.
- **Show Muse's whole folder tree** (agents, assets, config, dreams, hooks…) with empty folders. Looks closer, but it is a facade, and it breaks the no-placeholder rule. Folders appear as their files are built.

## Evidence

- Screens at 390, 1180 and 1440 wide on the seeded demo account (local, 2026-12-03): chat, panel, search with a hit, calendar, ideas, goals, documents, system files, MEMORY.md open. No console errors, no sideways scroll.

## Consequences

- Only the web app changes; no server, prompt or migration. The chat replays do not need to run again for this change.
- The panel and the system files make the memory and the proactive loop visible to the person, so a wrong memory line or a pointless look is seen sooner.
- Search runs in the page over everything it loads; fine at today's sizes, not when a person has thousands of items.
- The screen-check script now walks the new tabs; its old step into goals through the 待办 panel is gone.

## Validation / Revisit

- The owner checks it on the iPad next to Muse's screens.
- Next (inside): the system files Muse has and we do not, in this order: IDENTITY (name, face), SOUL (voice; replaces the fixed opening of the prompt), AGENTS (lessons from corrections), PROACTIVE_PREFERENCES (today the free-text line in 主动找你); then the daily log as a `memory/` folder; then the conversation list (several chats).
