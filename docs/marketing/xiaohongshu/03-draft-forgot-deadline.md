# Post 03 · draft · Saw the notice, forgot the deadline

**Status (2026-11-14 night): text approved by the owner ("草稿是不错的"), third version. Not posted. Waiting for the host update with the trial and the owner's phone check.**

中文摘要：第 3 帖的文字已定稿，等两件事：服务器更新上「不注册先试 3 条」并通过你的手机验收；图片由你来做（agent 不做）。发帖当天把这个链接发给 agent，它会按下面「Next agent: what to do」走。

## Next agent: what to do

The owner will send you this file's link. Do these in order; ask the owner only where it says so.

1. **Sync and read:** this file, the [post README](README.md) (wording rules, cadence), and the [trial record](../../delivery/guest-trial.md).
2. **Check the gate (ask the owner):** "Is the trial on the host and did the phone check in the trial record pass?" If not, the post waits; help with the update instead (`pnpm pack:host`, steps in [stage1-s7a](../../delivery/stage1-s7a.md)).
3. **Check the blockers below** with the owner, one line each. Blocker 1 (iPhone notifications) can be closed by the same phone check.
4. **Images:** the owner makes them (owner, 2026-11-14: the agent does not make the images). Give the owner the page brief below if asked. If the owner later asks you to make them, follow post 02's method (`02-images/screens/compose.cjs`).
5. **On the day of posting:** keep the text exactly as posted in this file (edit the text block if the owner changed it), rename the file to `03-YYYY-MM-DD-forgot-deadline.md`, fix the row in the README table, and add one daily Timeline line. No links in the body. **Where the site goes is an open question** (README says no links in comments; posts 01 and 03 use the pinned comment): ask the owner before posting.
6. **After posting:** read the numbers with the owner (views, likes, saves, comments, and from `pnpm admin stats`: 「试用：开始 → 用完试用 → 注册」 on the post's day and the day after); add them to the Numbers table with the time read. Compare with post 01 at the same age; feed the result to the bet judgement on 2026-11-19 (Feishu bet page, 01 Strategy).
7. **Feishu:** update the post 03 line on the Messaging page (05 Growth) with the date and numbers.

## Angle

**One story: you saw the notice, and still missed the deadline, because nothing reminded you at the time.** It tests the forgetting hook a second time ([hypothesis](https://jcn6q1v5652h.feishu.cn/wiki/A9lywh3xniDWdrkphcGcMa9pnhc)) with a different opening from post 01.

- **New since post 01:** the phone notification before the deadline. Post 01 had to say 「暂时不会推送提醒」.
- **Wording** follows the 2026-11-14 rule ([README](README.md#wording-owner-decision-2026-11-14)): the product is 「AI 助理（Personal Agent）」, with no group in its name. The scene (综测表, 班群) is a student's. `#大学生` stays as a tag, because a tag decides who is shown the post and does not name the product.
- **The story is written as 「你」**, a situation readers know, and not as something that happened to the owner.

## Before posting (blockers)

1. **Notifications are tested only on the owner's iPad, not on an iPhone.** The post promises iPhone. Check one iPhone first, or change the line to say what was tested.
2. **B21 is open:** a task added by hand missed its notification once. The post only promises notices that are pasted and confirmed.
3. **Android gets no notifications.** The text says so.
4. **No sign-up code this time (owner, 2026-11-14):** the reader opens the site, taps 「开始试用」 and tries 3 messages without an account ([ADR 0038](../../decisions/0038-guest-trial-before-sign-up.md)). **Built 2026-11-14; must be on the host and pass the owner's phone check first.** Sign-ups from this post are counted by date.
5. **Profile:** no 大学生 or 私人 in the name or bio.

## Text (draft)

Title: 不是没看到通知，是到点没想起来

Other titles: 「通知看到了，转头就忘了交」, 「群通知看了就忘？AI助理到点提醒你」

```text
通知明明看到了，还在群里回了个「收到」。
想着晚点再弄，结果过了截止时间才想起来 😵
综测表、报名表、作业、取件码……不是没看到，是到点没人提醒。

我在做一个 AI 助理（Personal Agent），现在它能做这件事：
📌 把通知或截图丢给它，它拆出「做什么、几点截止、有什么要求」
📌 你点一下确认，它就替你记下了
📌 快到时间，手机弹一条通知提醒你，点开就是这件事
📌 想早点知道，跟它说一句：「这个提前一天提醒我」

拿不准的时间它会先问你，不会瞎猜。

先说清楚现在的样子：
· 网页版，不用下载，也不用先注册：打开点「开始试用」就能试 3 条，想继续用再注册，试过的内容都还在
· 要收到提醒（iPhone，iOS 16.4 以上）：Safari 打开 → 添加到主屏幕 → 从主屏幕打开 → 开启提醒，这几步做完才收得到
· 安卓暂时收不到提醒，只能点开看待办
· 在微信里直接转发还在测试，现在需要复制粘贴
· 免费
· 只处理你主动发给它的内容；想删号说一声，账号和数据一起删

🔗 怎么开始在最后一张图，网址在评论区置顶
💬 你上一次忘掉的是什么事？评论区说说，我看看它能不能帮你记住

#AI助理 #PersonalAgent #DDL #群通知 #提醒事项 #效率工具 #时间管理 #大学生 #大学生活
```

## Pinned comment (draft)

```text
网址：<site>
不用注册码，打开点「开始试用」就能试 3 条
要收到提醒：iPhone 用 Safari 打开 → 添加到主屏幕 → 开启提醒
群聊在笔记下方，有问题直接问我
```

## Images, page by page (draft, not made)

**Owner, 2026-11-14: the agent does not make these images; the owner does.** The plan below is the brief.

Six pages, 1080×1440, same look as post 01 (cream background, black headline, yellow highlight). Screens are real app screens with made-up sample tasks.

| # | Job of the page | Headline | Small line | What is shown |
| --- | --- | --- | --- | --- |
| 1 | **Cover:** make the reader stop | 不是没看到通知，**是到点没想起来** | Badge: 「Personal Agent · AI 助理」. Under the headline: 「群通知丢给它，到点提醒你」 | An iPhone lock screen with one notification: 「综合测评自评表 · 今天 下午 6:00 截止 · 还有 1 小时」 |
| 2 | **The pain:** the reader recognises themselves. No product on this page | 这种事，**你也有过吧** | 「不是不重要，是没人在那个时间提醒你」 | A class-group notice bubble, the reply 「收到」, then three steps on a line: 周三 看到通知 → 周五 18:00 截止 → 周五 21:00 才想起来 |
| 3 | **Step 1:** hand it over | 把通知**丢给它** | 「文字、截图都行。拿不准的时间会先问你，不瞎猜」 | The notice bubble, an arrow, the card (类型, 事项, 截止, 要求) with the 「确认」 button |
| 4 | **Step 2:** the new thing | 到点，**它提醒你** | 「默认提前 10 分钟，点开就是这件事」 | Left: the lock-screen notification. Right: the task it opens, with its 「提醒」 row |
| 5 | **Step 3:** it listens | 想早点知道，**说一句就行** | 「也可以在设置里改默认时间」 | Chat: 「这个提前一天提醒我」 and the answer; below, the 「默认提前」 choices |
| 6 | **How to start** (last page, so no private message is needed) | 怎么开始用 | Footer: 「一个人做的 AI 助理，在认真改」 and 「进群 👉 笔记下方群聊」 | ① 「网址在评论区置顶」 手机浏览器打开，点「开始试用」，**不用注册，先试 3 条** ② 「想继续用再注册」 手机号或邮箱 + 密码，试过的内容都还在 ③ 「要收到提醒（iPhone）」 Safari → 分享 → 添加到主屏幕 → 从主屏幕打开 → 开启提醒. Box: 免费 · 安卓暂时收不到提醒 · 只处理你主动发给它的内容 · 想删号说一声，账号和数据一起删 |

Page 6 depends on the trial without sign-up; pages 1 to 5 can be made now.

## Numbers

| Read at | Views | Likes | Saves | Comments | Shares | Other |
| --- | --- | --- | --- | --- | --- | --- |
