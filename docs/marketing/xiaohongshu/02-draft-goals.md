# Post 02 · draft · Personal Agent: CET-6 countdown with goals

**Status: posted 2026-11-12 18:53** (title 「距六级30天，AI助理帮我排好每一天」). Numbers at the end of this file.

~~Status: draft for the owner's review (2026-11-12). Not posted.~~ Promise only what works on the live site.

## Angle

**Revised 2026-11-12 (owner): CET-6 countdown, and the product is a Personal Agent (私人 AI 助理), never "小工具".** Goals and Calendar are what the agent can do *today*, presented as its current abilities, not as the product. Why CET-6, not civil-service exams: the CET-6 written exam is on **2026-12-12, exactly 30 days from 11-12**, so "one month, 425 → 500" matches the real deadline; the national civil-service written exam is on 11-29 (17 days), when candidates are already in their final sprint. Civil-service exams are kept as a candidate for post 03 (interviews, provincial exams). Dates checked 2026-11-12: [CET (新东方)](https://www.xdf.cn/294/202610/15422960.html), [国考 (深圳本地宝)](https://sz.bendibao.com/news/20261013/1014640.htm).

**Update the day count on the day of posting** (11-13 → 29 天, 11-14 → 28 天). Post this week; every day lost weakens the hook.

## Before posting (blockers)

1. **B19 hours:** weekend hours are unreliable (owner keeps it as is), so the example has **no weekend amount** ("工作日每天 2 小时，周末休息"). Images are done (below); no live-site run needed.
2. **Editing a confirmed plan is not built** (drop and recreate; changes before confirming work by replying). The post must not promise editing afterwards.
3. **No reminders.** Say so plainly.
4. Sign-up code for the pinned comment: a new code labelled "xhs post 2" counts sign-ups separately (one host command); reusing "xhs post 1" also works, but then the two posts cannot be told apart.

## Images (ready, 2026-11-12)

**Six images, 1080×1440, in [`02-images/`](02-images/)** (`01.png` … `06.png`), made by the agent at the owner's request ("you do the screenshots; a new account is too much hassle"):

1. Cover: "距六级还有 30 天", "我的 AI 助理把它排成了每一天", month calendar with weekday dots and empty weekends.
2. 一句话说目标: the chat (goal → its two questions → the answer → start of the plan).
3. 拆成每天具体做的事: the plan card, confirmed.
4. 排进日历: Monday's day view, 19:00–21:00 blocks.
5. 做完点一下: goal progress "本周 2 / 4" and the two ticked items.
6. 它现在还能做什么 + 怎么用 (site and code "在评论区置顶", so no code is printed in the image).

**How they were made (be honest about this):** real app screens from a local copy of the current `main` (the same code as the live site), a fresh demo account, real clicks (send, 确认, tick). **The model's two replies were scripted**: the DeepSeek key in this container is rejected, so a local stand-in returned a fixed question and a fixed `propose_goal` plan in the real format; everything after that (plan card, tasks, calendar, progress) is the app's own work. The real model may word its question differently and choose other items. Source screens, the stand-in (`mock-llm.mjs`) and the layout script (`compose.cjs`) are in `02-images/screens/`. **The cover says 30 days: post on 11-12/13**, or change the number in `compose.cjs` and run it again.

## Text (draft)

Title: 距六级30天，AI助理帮我排好每一天

```text
离六级只剩 30 天，计划写了三版，每天该干嘛还是一团乱 😵

我在做一个大学生的私人 AI 助理（Personal Agent），这次给它加了「目标」：
🎯 跟它说一句：「12 月 12 号六级，想从 425 提到 500，工作日每天 2 小时，周末休息」
🎯 它先问清你的弱项，再拆成每天的事：听力、阅读、真题、作文……
🎯 你点确认，它就排进日历和待办，按你给的时间来，不占周末
🎯 每做完一项点一下 ✅，在「目标」里看到进度：做了几次、还差多少

它现在还能：
· 把群通知、截图变成待办，DDL 不再漏
· 「明天下午 2 点和导师 coffee chat」直接进日历
· 联网查资料，写调研报告

先说清楚：
· 它帮你拆计划、记进度，分数还得靠你自己刷 💪
· 网页版，手机浏览器打开就能用，不用下载
· 暂时不会推送提醒，每天点开看一眼今天的任务
· 免费；这批开 100 个名额
· 只处理你主动发给它的内容；想删号说一声，账号和数据一起删

接下来想让它能在微信里收消息、到点提醒你、帮你跟进。你最希望一个私人助理帮你做什么？

🔗 注册方法在最后一张图，网址和注册码也在评论区置顶
💬 你的六级 / 期末目标是什么？评论区告诉我，我挑几个让它拆给你看

#PersonalAgent #私人AI助理 #AIAgent #AI助理 #六级 #英语六级 #四六级备考 #大学生 #学习计划 #大学生必备
```

## Pinned comment (draft)

```text
网址：<site>
注册码：<code>（前 100 位）
群聊在笔记下方，有问题直接问我
```

## Numbers

| Read at | Views | Likes | Saves | Comments | Shares | Other |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-11-13 | 20 | 0 | 0 | 1 | 0 | owner screenshot; post 01 had 28 views and 4 likes at a similar age |
