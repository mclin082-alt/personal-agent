# Post 03 · draft · Saw the notice, forgot the deadline

**Status (2026-11-16 night): fourth version of the text, waiting for the owner's yes. Not posted.** The third version (approved 2026-11-14) described confirm cards, which the calendar release of 2026-11-16 removed. The trial is on the host since 2026-11-16 19:54. Still open before posting: two short device checks (blockers 1 and 6) and where the site address goes.

中文摘要：第 3 帖的文字按 11-16 上线的版本改成了第 4 版（不再有「点确认」，改成直接写进日历、可撤销；收提醒要先注册），等你点头。「不注册先试 3 条」已经在服务器上。发帖前还差：在一台 iPhone 上确认能收到提醒；确认从主屏幕打开后是否还要重新登录；决定网址放置顶评论还是群公告。图片已按你的要求做好第一版（6 张，在 03-images/），等你看。

## Next agent: what to do

The owner will send you this file's link. Do these in order; ask the owner only where it says so.

1. **Sync and read:** this file, the [post README](README.md) (wording rules, cadence), and the [trial record](../../delivery/guest-trial.md).
2. **The gate is passed (2026-11-16):** the trial and the calendar release are on the host and the owner's 6-step check passed on iPad ([N17 record](../../delivery/n17-calendar.md)). Ask the owner only for a yes on the fourth version of the text.
3. **Check the blockers below** with the owner, one line each. Blocker 1 (iPhone notifications) can be closed by the same phone check.
4. **Images:** made by the agent on 2026-11-16 at the owner's request, in `03-images/`; they wait for the owner's yes. To change a line, edit `03-images/screens/compose.cjs` and run it.
5. **On the day of posting:** keep the text exactly as posted in this file (edit the text block if the owner changed it), rename the file to `03-YYYY-MM-DD-forgot-deadline.md`, fix the row in the README table, and add one daily Timeline line. No links in the body. **Where the site goes is an open question** (README says no links in comments; posts 01 and 03 use the pinned comment): ask the owner before posting.
6. **After posting:** read the numbers with the owner (views, likes, saves, comments, and from `pnpm admin stats`: 「试用：开始 → 用完试用 → 注册」 on the post's day and the day after); add them to the Numbers table with the time read. Compare with post 01 at the same age; feed the result to the bet judgement on 2026-11-19 (Feishu bet page, 01 Strategy).
7. **Feishu:** update the post 03 line on the Messaging page (05 Growth) with the date and numbers.

## Angle

**One story: you saw the notice, and still missed the deadline, because nothing reminded you at the time.** It tests the forgetting hook a second time ([hypothesis](https://jcn6q1v5652h.feishu.cn/wiki/A9lywh3xniDWdrkphcGcMa9pnhc)) with a different opening from post 01.

- **New since post 01:** the phone notification before the deadline. Post 01 had to say 「暂时不会推送提醒」.
- **Wording** follows the 2026-11-14 rule ([README](README.md#wording-owner-decision-2026-11-14)): the product is 「AI 助理（Personal Agent）」, with no group in its name. The scene (综测表, 班群) is a student's. `#大学生` stays as a tag, because a tag decides who is shown the post and does not name the product.
- **The story is written as 「你」**, a situation readers know, and not as something that happened to the owner.

## Before posting (blockers)

1. **Open. Notifications are tested only on the owner's iPad (2026-11-13 and 2026-11-16), never on an iPhone.** The text now says 「iPhone / iPad」. Check one iPhone first (step 5 of the [N17 device check](../../delivery/n17-calendar.md) takes 3 minutes), or change the line to 「iPad 上测过，iPhone 还没测」.
2. **B21 is open:** a task added by hand missed its notification once. The post only promises notices that are pasted.
3. **Android gets no notifications.** The text says so.
4. **Closed 2026-11-16. No sign-up code (owner, 2026-11-14):** the reader opens the site, taps 「开始试用」 and tries 3 messages without an account ([ADR 0038](../../decisions/0038-guest-trial-before-sign-up.md)). On the host since 2026-11-16 19:54; the new-user step passed on the owner's iPad. Sign-ups from this post are counted by date.
5. **Profile:** no 大学生 or 私人 in the name or bio.
6. **Open. Notifications need an account, and it is not known whether the home-screen app shares Safari's login.** A reader who tries 3 messages in Safari and then adds the site to the home screen may meet the first page again. Check once on a device: sign up in Safari, add to the home screen, open from there: logged in or not? If not, page 6 should tell iPhone readers to add to the home screen first and start from there. (Asked in the guest-trial owner test of 2026-11-14, step 6; never answered.)
7. **Known, accepted for this post (B26):** on a locked screen iOS shows only 「通知」 until the phone is unlocked, and the owner found it easy to miss. The post promises a notification, which is true. Whether a notification is strong enough is judged with the bet on 2026-11-19; this post's numbers feed that.

## Text (draft, fourth version, 2026-11-16)

Title: 不是没看到通知，是到点没想起来

Other titles: 「通知看到了，转头就忘了交」, 「群通知看了就忘？AI助理到点提醒你」

```text
通知明明看到了，还在群里回了个「收到」。
想着晚点再弄，结果过了截止时间才想起来 😵
综测表、报名表、作业、取件码……不是没看到，是到点没人提醒。

我在做一个 AI 助理（Personal Agent），现在它能做这件事：
📌 把通知或截图丢给它，它拆出「做什么、几点截止」，直接写进日历
📌 写了什么，回复里按天摆给你看；写错了点开改，或者一键撤销
📌 快到时间，手机弹一条通知提醒你，点开就是这件事
📌 想早点知道，跟它说一句：「这个提前一天提醒我」

通知里没写清时间的，它会先问你，不会瞎猜。

先说清楚现在的样子：
· 网页版，不用下载，也不用先注册：打开点「开始试用」就能试 3 条，想继续用再注册，试过的内容都还在
· 要收到提醒（iPhone / iPad，iOS 16.4 以上）：Safari 打开 → 添加到主屏幕 → 从主屏幕打开 → 注册 → 开启提醒，这几步做完才收得到
· 安卓暂时收不到提醒，只能自己点开看
· 在微信里直接转发还在测试，现在需要复制粘贴
· 免费
· 只处理你主动发给它的内容；想删号说一声，账号和数据一起删

🔗 怎么开始在最后一张图，网址在评论区置顶
💬 你上一次忘掉的是什么事？评论区说说，我看看它能不能帮你记住

#AI助理 #PersonalAgent #DDL #群通知 #提醒事项 #效率工具 #时间管理 #大学生 #大学生活
```

**What changed from the third version** (approved 2026-11-14; the full old text is in git history), each because the product on the host changed on 2026-11-16:

| Third version | Fourth version | Why |
| --- | --- | --- |
| 「你点一下确认，它就替你记下了」 | 「直接写进日历」, 「回复里按天摆给你看；写错了点开改，或者一键撤销」 | Confirm cards are gone; items are saved at once and can be undone ([ADR 0039](../../decisions/0039-write-first-and-show-the-day.md)) |
| 「做什么、几点截止、有什么要求」 | 「做什么、几点截止」 | Shorter; the reply shows the title and the time |
| 「拿不准的时间它会先问你」 | 「通知里没写清时间的，它会先问你」 | What it does now: a missing start or deadline is asked and nothing is saved |
| 「iPhone，iOS 16.4 以上」, no sign-up in the steps | 「iPhone / iPad」, 「注册」 before 「开启提醒」 | iPad is what was tested; notifications need an account |
| 「安卓…只能点开看待办」 | 「安卓…只能自己点开看」 | The 待办 tab is now a calendar |

## Pinned comment (draft)

```text
网址：<site>
不用注册码，打开点「开始试用」就能先试 3 条
想收到提醒：iPhone / iPad 用 Safari 打开 → 添加到主屏幕 → 从主屏幕打开 → 注册 → 开启提醒
群聊在笔记下方，有问题直接问我
```

## Images, page by page (first version made 2026-11-16, waiting for the owner's yes)

**Made by the agent at the owner's request (2026-11-16 night, "作图吧，用 iPhone 模拟"); before that the owner planned to make them.** Six files in [`03-images/`](03-images/): [01](03-images/01.png), [02](03-images/02.png), [03](03-images/03.png), [04](03-images/04.png), [05](03-images/05.png), [06](03-images/06.png).

**How they were made (be honest about this):**

- **App screens are real:** a local copy of `main` (the same code as the host), a fresh demo account with made-up classes, the **real model** (`deepseek-v4.1-flash-1017`), shot at iPhone 15 Pro size. The notice was pasted, the reply 「已添加 1 项」, the form, 「这个提前一天提醒我」 and its reply, and Settings → 提醒 are what the app showed. The two extra phrases on page 5 were sent to the real model and worked.
- **Drawn, not screenshots:** the phone frame and status bar, the lock screen and the notification banner (pages 1 and 4), and the group chat (page 2). The notification text follows the server's format, but no real notification was received in this session (no iPhone here). A real lock screen shows only 「通知」 until the phone is unlocked (B26).
- Not an iPhone: the date and time fields in the form (page 4) are Chrome's, an iPhone shows its own pickers.
- Sources and scripts are in [`03-images/screens/`](03-images/screens/): `shoot-*.cjs` take the screens, `compose.cjs` lays out the pages (`node compose.cjs` writes them again after a text change).

Six pages, 1080×1440, same look as post 01 (cream background, black headline, yellow highlight). Screens are real app screens with made-up sample tasks. **Pages 3 to 6 changed on 2026-11-16 with the calendar release;** how the screens look now: [chat reply](../../delivery/n17/5-phone-chat.webp), [待办 tab](../../delivery/n17/1-phone-day.webp).

| # | Job of the page | Headline | Small line | What is shown |
| --- | --- | --- | --- | --- |
| 1 | **Cover:** make the reader stop | 不是没看到通知，**是到点没想起来** | Badge: 「Personal Agent · AI 助理」. Under the headline: 「群通知丢给它，到点提醒你」 | An iPhone lock screen with one notification: 「综合测评自评表 · 今天 下午 6:00 截止 · 还有 1 小时」 |
| 2 | **The pain:** the reader recognises themselves. No product on this page | 这种事，**你也有过吧** | 「不是不重要，是没人在那个时间提醒你」 | A class-group notice bubble, the reply 「收到」, then three steps on a line: 周三 看到通知 → 周五 18:00 截止 → 周五 21:00 才想起来 |
| 3 | **Step 1:** hand it over | 把通知**丢给它** | 「文字、截图都行，直接写进日历。写错了点开改，或一键撤销」 | The notice bubble sent in chat, then the reply: 「已添加 1 项」, the small day view with the item marked 「新」, and 「撤销这 1 项」. No card and no 「确认」 button any more |
| 4 | **Step 2:** the new thing | 到点，**它提醒你** | 「默认提前 10 分钟，点开就是这件事」 | Left: the notification (unlocked, so the text shows). Right: the item it opens in the 待办 tab, with its 「提醒」 row |
| 5 | **Step 3:** it listens | 想早点知道，**说一句就行** | 「也可以在设置里改默认时间」 | Chat: 「这个提前一天提醒我」 and the reply 「提醒：提前 10 分钟 → 提前 1 天」; below, Settings → 提醒 → 「新事项默认」 |
| 6 | **How to start** (last page, so no private message is needed) | 怎么开始用 | Footer: 「一个人做的 AI 助理，在认真改」 and 「进群 👉 笔记下方群聊」 | ① 「网址在评论区置顶」 手机浏览器打开，点「开始试用」，**不用注册，先试 3 条** ② 「想继续用再注册」 手机号或邮箱 + 密码，试过的内容都还在 ③ 「要收到提醒（iPhone / iPad）」 Safari → 分享 → 添加到主屏幕 → 从主屏幕打开 → 注册 → 开启提醒 (order of ② and ③ depends on blocker 6). Box: 免费 · 安卓暂时收不到提醒 · 只处理你主动发给它的内容 · 想删号说一声，账号和数据一起删 |

As made, two small differences from the table: page 4 puts the notification above the phone instead of beside it, and page 5 adds two more phrases (「这个不用提醒了」, 「以后默认提前 20 分钟提醒」). The sample notice is worded so that the item's title is short (「交综合测评自评表」).

## Numbers

| Read at | Views | Likes | Saves | Comments | Shares | Other |
| --- | --- | --- | --- | --- | --- | --- |
