# N17 · Calendar redesign: one record, two writers

> Language: English.

中文摘要：日历改版（N17）**做完了，还没上服务器**。对话里写的事项直接进日历、按天显示、可撤销；「待办」页就是日历（日 / 周 / 月）；手动添加和助手走同一个入口；补了全天、重复、第二次提醒；「准点」提醒以前从来不发，现在修好了。全部检查通过；真实模型回归跑了 4 次（9/9、7/9、8/9、9/9），偶尔会漏写或误问，没有一个用例连续失败，所以没改提示词。**需要你做的：** 下次更新服务器后，按最后一节在手机上做一次 8 步检查。

Date: 2026-11-16. Task: N17 in the [plan](implementation-plan.md). Decision: [ADR 0039](../decisions/0039-write-first-and-show-the-day.md). Design: [items](../design/features/items.md), [UI layout](../design/features/ui.md), [chat](../design/features/chat.md), [tools](../design/agent/tools.md). Target screens: [calendar-mockups](../design/features/calendar-mockups/README.md). How the finish was planned: [finish guide](n17-finish-guide.md).

## What was built

- **Write first.** Items from chat are saved at once through the same server function as the form; the reply shows each day touched, new items marked 「新」, overlaps named; 「撤销这 N 项」. A missing start or deadline is asked, nothing saved.
- **Edits.** Applied at once; the earlier reply strikes the item through with 「已改 ↓」; the new reply shows only the change, the date written once (「开始：11月18日 14:00 → 15:00」).
- **The 待办 tab is the calendar.** Phone: 日 (opens on today) and 月, tasks panel docked below (folds to one line in 月). iPad and computer: 日 / 周 / 月, opens on 周, tasks in a right column where the form also opens.
- **Adding by hand.** + or tap an empty slot; switch 日程 / 待办; new fields all-day, repeat (each occurrence its own item, at most 100), second alert.
- **「准点」 reminders now send** (owner decision 2026-11-16; broken since notifications round 2): sent at the time, up to 10 minutes late, text 「现在」.

## Checks

| Check | Result |
| --- | --- |
| `pnpm check` (lint, types, boundaries, docs, tests, update script) | **Pass**: domain 128 tests, server 245 passed and 9 skipped, 29 update checks |
| Owner test as a simulation (real server code and database, simulated clock, scripted model) | **Pass**: round-2 owner test, plus a new N17 run in `app/server/test/reminders.test.ts`: five items from one message saved, the 「准点」 one rings at 10:00 with 「现在」, 「撤销」 stops the other four |
| Chat regression set, scripted model (in `pnpm check`) | **Pass**, 9 cases |
| Chat regression set, real model (`replay:chat`, deepseek-v4.1-flash) | **4 runs: 9, 7, 8, 9 of 9.** No case failed twice. The three single failures: five items in one message, only the first saved; a message answered 「我没能理解这条消息」; 「周五前交实验报告」 answered with a needless question. The prompt was **not** changed (rule: only for a case failing 2 of 3) |
| Screen check, real server and model, 390 / 820 / 1180 / 1440 wide | **Pass** after fixes: no sideways scroll, no console errors, every step of `scripts/screen-check/n17-shoot.cjs` ran (add, edit, tick, 撤销, panel states, goals, month, week, slot tap) |

**Fixed in the screen check:** the computer's left menu lay on top of the calendar; the form in the right column was cut off (its grid took the children's width); the phone's month list was under the tasks panel; the last chat line was behind the message box; form labels broke into two lines; week titles cut to one character; two dots for one overdue item; empty band under the calendar on a computer.

**Could not be checked here:** a real iPhone or iPad (Web Push, home-screen app, the device's date pickers); the host. Left as they are, agreed with the owner: overlapping items stacked in a chat reply, not side by side; device date pickers; no 「原通知」 row; no neighbouring-month days in the month grid.

## Pictures (as built, sample data)

| # | Screen | Picture |
| --- | --- | --- |
| 1 | Phone, 待办 tab: today's day view, tasks below | [1-phone-day](n17/1-phone-day.webp) |
| 2 | Phone, month; panel folded | [2-phone-month](n17/2-phone-month.webp) |
| 3 | Add 日程 | [3-phone-add-event](n17/3-phone-add-event.webp) |
| 4 | Add 待办 (时间 off) | [4-phone-add-task](n17/4-phone-add-task.webp) |
| 5 | Chat: three written, one edited | [5-phone-chat](n17/5-phone-chat.webp) |
| 6 | Computer, week | [6-computer-week](n17/6-computer-week.webp) |
| 7 | iPad, week | [7-ipad-week](n17/7-ipad-week.webp) |
| 8 | iPad, tap a slot: the form in the right column | [8-ipad-slot-form](n17/8-ipad-slot-form.webp) |

## Risk to watch

The real model sometimes writes fewer items than the message holds (1 run in 4 for the five-item case). The reply then says 「已添加 1 项」, so the student can see it, but it is easy to miss. If it shows up with real students, the next step is a server check that compares the number of times and dates in the message with the items written, and asks.

## Release package of 2026-11-16 (also in it)

Owner's request at 19:30: package now, change the model, tidy Settings → 提醒, add a version number.

- **Model:** `deepseek-v4.1-flash-1017` (the old model's quota ran out). Regression set: 8, 7, 9 of 9 in three runs; `qwen3.8-max-0902` 8 and 8, slower. `update.sh` changes `MODEL_NAME` on the host if it still names the old model. Details: [models](../design/agent/models.md).
- **Root cause of "fewer items written":** the chat reply was capped at 800 tokens; five items need about 900, so the reply was cut and items lost (measured: 800 out of 800 in each failed run). Cap now 2,500. After the change the five-item case passed in every run.
- **Settings → 提醒:** three rows; devices folded; explanatory lines removed ([notifications](../design/features/notifications.md)).
- **Version:** each package has one (commit + date); the app shows 「有新版本 · 更新」 when the host has a newer one, and the version at the bottom of Settings ([deployment](../design/platform/deployment.md)). Checked on a production build: the bar appears when `version.json` differs, and 更新 reloads.
- **Checks:** `pnpm check` passes (domain 128, server 245, update script 29); screen check of Settings at 390 and 820 wide.
- **Earlier owner test lists are replaced** by the one below: the chat round-2 list tested cards, which no longer exist, and the guest-trial list is cut to what needs a real iPhone.

## Owner's device check (after this update, about 5 minutes)

1. **Version.** Close the home-screen app fully and open it again (this first time the old app cannot show the update bar). Settings → bottom: 「版本 2026-11-16 · …」.
2. **Write first.** In 对话 send 「明早十点健身，周五前交实验报告，周三下午两点开组会」. **Expect** 「已添加 3 项」 and three small days.
3. **Edit.** Send 「组会改到三点」. **Expect** 组会 struck through above, 「已修改 1 项 · 14:00 → 15:00」 below.
4. **Undo.** Tap 「撤销这 2 项」 under the first reply. **Expect** 健身 and 交实验报告 gone from 待办.
5. **Reminder on time.** In 待办 tap an empty hour, make a 日程 starting 3 minutes from now, 提醒 「准点」, save. **Expect** one notification at that minute, saying 「现在」.
6. **New user (iPhone, Safari private tab).** Open the site, 「开始试用」, send one notice. **Expect** it written into the calendar; then 注册 keeps it.

Send a screenshot of any step that is wrong.

**Result (2026-11-16):** deployed 19:54 (`646035e → c0ab977`); **all six steps passed** on the owner's iPad at 20:12. Feedback from the test, for a later round: B22 to B27 in the [plan](implementation-plan.md) backlog and the Feishu table.
