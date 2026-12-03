# ADR 0044 · The app's layout follows Muse's

> Language: English.

中文摘要：界面照 Muse 抄（owner：「全抄 muse 的，它怎样我们怎样」）。外观可选浅色 / 深色 / 跟随系统和强调色（Muse 设置里的外观），默认跟随系统；助理有了脸和名字（自己画的头像，名字先叫「助理」，等 IDENTITY 文件）；宽屏是左侧图标竖栏（头像在顶、菜单在底），手机是底栏；标签变成 对话 · 搜索 · 动态 · 灵感 · 目标 · 待办 · 资料库。动态（Muse 的 Feed）放它主动发给你的东西和它写的文档，♡ 和讨论；设置照 Muse 改成弹窗：左边分类（通用、消息渠道、设备与提醒、权限、数据、帮助与支持、法律信息），右边内容，退出登录在底部。聊天顶上是头像，点开右边栏：定时任务（主动回看、接下来的提醒）和「今天」它做了什么。灵感用 Muse 的版式（「我可以……」，分组，··· 里不感兴趣）；目标回到单独一页（正在跟 + 状态行，新建目标按分类）；资料库左边分「文件」（文档卡片墙）和「媒体」（图片：聊天里发过的图片，新加了列表接口），底部是「系统文件」表（名称、类型、最后修改、大小），「我的记忆」从设置搬到这里，就是 MEMORY.md。没有的东西不抄（Spaces、视频、语音/播客、多对话、浏览器、钱包、安全存储、盾牌和指纹两栏）。服务器只加了一个只读接口 GET /api/attachments，提示词没改。**状态：已接受（12-03），已做完，没上服务器。** 内部对齐（IDENTITY、SOUL、AGENTS、PROACTIVE_PREFERENCES、日志）是下一步。

Date: 2026-12-03. Status: **Accepted** 2026-12-03 (owner: 「全抄muse 的 它怎样我们怎样 写代码」, after 「先对齐UI 在对齐内部细节」). Built 2026-12-03; not on the host yet. Changes the layout in [ui](../design/features/ui.md) (four tabs and a gear), B05 (goals folded into Tasks) and the place of memory in [memory](../design/agent/memory.md) (Settings → 记忆).

## Context

- The owner compared the app with Muse's iPad screens (chat with the profile panel, Ideas, Goals, Documents, System files) and found ours reads as "a task app": no face, no name, memory hidden in Settings, nothing that shows the assistant is at work when nobody types.
- Muse's own breakdown (shown to the owner on 2026-12-03) says files as state matter more in China: a black-box memory does not pass the trust bar. The System files view, with last-modified times, is the visible half of that.
- Most of what Muse's screens show we already have as data: the memory document (ADR 0043), proactive looks and their decision log (ADR 0041), reminders, documents, goals. They were spread over Settings and several pages.

## Decision

1. **Look:** Muse's palettes: dark (near-black, dark grey cards) and light; Settings → 通用 → 外观 picks 浅色 / 深色 / 跟随系统 (default) and one of seven accent colours, kept on the device. The person's messages are in the accent colour.
2. **Face and name:** our own avatar (a blue orb with eyes; not Muse's character) at the top of the rail, over the chat, and in the profile panel. Name 「助理」 until the IDENTITY file exists.
3. **Navigation:** iPad and computer (700px and wider): an icon rail on the left edge, the avatar on top, the menu (Settings) at the bottom. Phone: the bottom bar with the same seven tabs, the menu top left. Tabs in Muse's order: 对话 · 搜索 · 动态 · 灵感 · 目标, then 待办 · 资料库. 待办 (the calendar) has no Muse counterpart and stays: it is our base, not a stand-in for Feed.
4. **Chat:** the avatar and name sit at the top centre; tapping either opens the profile panel (docked on the right from 1200px, over the page below that): 「N 个定时任务」 (the proactive looks of a listed person, the next three reminders) and 「今天」 (proactive looks and their outcome with the gate's reason, items written from chat, documents written, the memory change), each with its time.
5. **Ideas:** Muse's rows: a dot, a title in the assistant's voice, one line, ··· with 试试 and 不感兴趣 (hidden on this device). Written by us, each one a thing that works today; generated from memory is a later step.
6. **Goals:** its own tab again: 正在跟 with a green dot; per goal a check box (达成, after a confirm) and one status line (this week's count, the next step, the end date); tapping the title shows the plan as before; 新建目标 as a list of categories that opens chat with a starter.
7. **动态 (Feed):** what it brought without being asked, newest first: messages the proactive loop sent (♡ is the same 「有用」 as in chat) and documents it wrote (a preview card that opens the reader); 讨论 opens Chat with 「关于「…」：」. Muse also posts news for the person's interests: that needs a background search job and comes with the inside work.
8. **Settings:** Muse's window: a list on the left (通用: account, usage today and this week with a bar, appearance; 消息渠道: WeChat; 设备与提醒: reminders and this device; 权限: what needs a confirm, and the proactive settings for a listed person; 数据: where memory is, how to export or delete; 帮助与支持; 法律信息: the data notice), 退出登录 at the bottom, the section on the right. A full page with the list first on a phone. Muse's Browser, Wallet and Secure store: we have none.
9. **Search:** one box over items, documents, goals and the lines of MEMORY.md, in the page. Not the conversation.
10. **Library:** a side list (search; 文件 → 文档; 媒体 → 图片; 系统文件 at the bottom). 图片: every picture sent in chat, newest first, tapped to view whole, from `GET /api/attachments` (the student's own files only, newest first, at most 200; the bytes still come from `GET /api/attachments/:id`). 文档: a wall of cards, a preview on top, name and 「文本 · N 分钟前」 below, 新建文档 top right. 系统文件: a table (名称 · 类型 · 最后修改 · 大小) of the files that exist: `MEMORY.md` (the memory document, edited here as before, with the same version check) and `memory/coffee.md` once there is a paid order. Settings no longer has 记忆.
11. **Not copied, because we have nothing behind them** (owner, 2026-11-12: nothing unbuilt is shown): Spaces, videos, voice and podcasts (speech turns into text in the browser and is not stored), the 「Chats」 list and new chat (one conversation today), the panel's two other tabs (their content was not in the screenshots), Invite.

## Alternatives

- **The calendar in Feed's place** (the first build of this ADR). Wrong: Feed is what it brings unasked, the calendar is ours; both stay.
- **Copy Muse's character and name.** Not ours to use; the face and the name come from the IDENTITY file next.
- **Show Muse's whole folder tree** (agents, assets, config, dreams, hooks…) with empty folders. Looks closer, but it is a facade, and it breaks the no-placeholder rule. Folders appear as their files are built.

## Evidence

- Screens at 390, 1180 and 1440 wide on the seeded demo account (local, 2026-12-03): chat, panel, search with a hit, calendar, ideas, goals, documents, system files, MEMORY.md open; then feed (a sent proactive message and a document), images (one uploaded), settings in light and dark. No console errors, no sideways scroll.
- `pnpm check` passes. `replay:chat` (real model) could not run on 2026-12-03: the model account refused every call (DashScope "Arrearage"). No prompt or model-call change in this ADR.
- `GET /api/attachments`: covered by the upload test (the owner sees their file, another student an empty list) and by the isolation test (401 without a session).

## Consequences

- The web app, plus one read-only server route; no prompt or migration change.
- The panel and the system files make the memory and the proactive loop visible to the person, so a wrong memory line or a pointless look is seen sooner.
- Search runs in the page over everything it loads; fine at today's sizes, not when a person has thousands of items.
- The screen-check script now walks the new tabs; its old step into goals through the 待办 panel is gone.

## Validation / Revisit

- The owner checks it on the iPad next to Muse's screens.
- Next (inside), started in [ADR 0045](0045-assistant-own-files.md): the system files Muse has and we do not, in this order: IDENTITY (name, face), SOUL (voice; replaces the fixed opening of the prompt), AGENTS (lessons from corrections), PROACTIVE_PREFERENCES (today the free-text line in 主动找你); then the daily log as a `memory/` folder; then the conversation list (several chats).
