# N17: guide for finishing the calendar redesign

> Language: English. Written 2026-11-16 for the next coding session (any model). Status: **Replaced → [n17-calendar](n17-calendar.md)** (owner said "build, as recommended" 2026-11-16; all seven answers as recommended; built the same evening).

中文摘要：N17 还剩约 40%。服务器已完成，全部检查通过，真实模型回归 9/9 通过，所以**剩下的只有三件事：修屏幕上的 15 处差异、把 4 份设计文档改成新设计、写记录并合并到 main**。这份文件把每一步写成了可以照做的清单。**需要你做的：** 回答第 2 节的 7 个问题（每个都有我的建议，同意就回「都按建议」），然后说「开始」。

Design: [ADR 0039](../decisions/0039-write-first-and-show-the-day.md) · [items](../design/features/items.md) · [UI layout](../design/features/ui.md) · target screens: [calendar-mockups](../design/features/calendar-mockups/README.md) · plan row: [implementation-plan](implementation-plan.md) N17.

## 1. Where things stand (checked 2026-11-16, 18:50)

| Check | Result |
| --- | --- |
| `pnpm check` (lint, types, boundaries, docs, tests, update script) | **Passes**: domain 123 tests, server 244 passed and 9 skipped, 29 update checks |
| Chat regression, real model (`replay:chat`) | **9 of 9 pass**, one run. The prompt needs no tuning now |
| Screens, real server and real model, 4 widths | **Run; 15 differences found** (section 4). The chat reply already matches mock-up 5 closely |
| Not looked at yet | Form of an existing item (with 「删除」), ticking a task, 「撤销」 tapped, the 目标 row, the three panel states, iPad landscape (1180) |

**Branch.** All work is on `claude/stoic-wozniak-z5ehsd` (the earlier branch `claude/awesome-hypatia-em9yj5` plus this guide and the screen script). Not on `origin/main`. `origin/main` has not moved since the build started.

## 2. Questions for the owner (answer before the build)

| # | Question | Recommendation |
| --- | --- | --- |
| 1 | A reminder set to 「准点」 never sends (so before N17). Fix in this release? | **Yes.** Small: one rule and one test (section 5) |
| 2 | Phone, month view: the 待办 panel covers the picked day's list. Mock-up 2 shows no panel there | **Fold the panel to its one line when 月 is chosen**; the student can still open it |
| 3 | The build has ‹ › (and 「今天」) in the calendar head; the mock-ups do not | **Keep them**: without them a phone cannot reach next week or next month |
| 4 | In a chat reply, two overlapping items are shown one under the other, not side by side as in mock-up 5 | **Accept for this release**; the line 「与『…』时间重叠」 is there |
| 5 | Date and time are picked with the phone's own pickers, so the format follows the phone and the pill has no weekday | **Accept**; our own picker is a separate, larger job |
| 6 | Mock-up 3 says an item made from a notice gets a row 「原通知」 at the bottom of the form. Not built | **Not in this release**; listed under Open questions in UI layout |
| 7 | Today's outward quota | (owner) |

## 3. Rules for the builder

- **Do not redesign.** Sections 4 to 8 are the whole job. Anything unclear or not listed: stop and ask the owner.
- **Do not touch the server** except section 5 (only if the owner says yes to question 1). No new migration.
- **Do not rewrite a web file.** Fix the listed difference with the smallest change; most are CSS in `app/web/src/styles.css` (the `cv-`, `fm-`, `ir-` rules at the end).
- **Leave as they are** (existing app style, not N17): the icon-only tab bar, the round settings button, the light-blue chat bubbles, the dots under the week strip.
- After every group of fixes run the screen script again and **look at the pictures**. A fix is done when the picture shows it, not when the code compiles.
- Do not update the host. Do not delete or weaken a regression case.

## 4. Step 1: screen fixes

**Setup** (worked today in the cloud session):

```bash
pg_ctlcluster 16 main start
su postgres -c "psql -c \"create role pa login superuser password 'pa'\" -c \"create database pa owner pa\""
cp .env.example .env   # then edit .env: COOKIE_SECURE=false, REGISTRATION_MODE=open,
                       # MODEL_EXTRA_BODY='{"enable_thinking":false}' (with the quotes),
                       # add MODEL_API_KEY=proxy-injected and NODE_USE_ENV_PROXY=1
pnpm install --frozen-lockfile && pnpm db:migrate
set -a; . ./.env; set +a
(cd app/server && npx tsx src/main-api.ts &) ; (cd app/server && npx tsx src/main-worker.ts &) ; (cd app/web && npx vite --port 5173 --strictPort &)
node scripts/screen-check/n17-shoot.cjs <outDir> seed chat   # first run; later runs: without "seed chat"
```

The script signs up a user, adds the mock-ups' sample week, sends the two chat messages of mock-up 5, and shoots every screen at 390, 820, 1180 and 1440 wide. Read `<outDir>/log.txt` first. Stop the three servers before `pnpm check` (the tests use the same database).

**The 15 differences**, most serious first. "Done when" is what the new picture must show.

| # | Width | What is wrong | Fix | Done when |
| --- | --- | --- | --- | --- |
| 1 | 1180, 1440 | The left menu lies on top of the calendar head and Monday's column | `styles.css` near line 1183: the menu is placed for a 1040px page; N17 made this page 1360px. Add `.page:has(.cv-shell.wide) .tabbar { left: max(24px, calc(50% - 656px)); }` inside the 960px block | Menu and calendar do not overlap at 1180 and 1440; mock-up 6 |
| 2 | 820 to 1440 | The form in the right column is cut off on the right (save button, time fields, switches) | The column is 300px. Make it `340px` (300px under 960), and let the form shrink: `min-width: 0` on `.fm`, `.fm-row`, `.fm-when` and its inputs; let `.fm-when` wrap | Whole form visible, ✓ button included, no sideways scroll |
| 3 | 390 | Month view: the day's list is under the 待办 panel; the last week row is cut | Question 2: when the view becomes 月 on a phone, set the panel to `folded` (`TasksPage.tsx` holds the panel state; `CalendarPage.tsx` holds the view; pass a callback) | Mock-up 2: grid, then the day's list, panel as one line |
| 4 | 390 | Chat: the last line of the newest reply (「点任意一项可以修改」) is hidden behind the message box | `ChatPage.tsx` / `styles.css`: scroll to the end after the items reply has drawn, and give the list bottom padding equal to the message box | Last reply fully visible above the box |
| 5 | 390 | Form: the labels 开始 / 结束 break into two lines | `.fm-row > span:first-child { white-space: nowrap; flex-shrink: 0; }`; smaller side padding on the date and time fields | One line per row, mock-up 3 |
| 6 | 390 | Calendar head breaks into two rows when 「今天」 shows | Smaller arrows (28px), smaller gaps; under 400px hide the year while 「今天」 shows | Head is one row in 日 and 月, on today and on another day |
| 7 | ≥960 | Empty band under the calendar | `.cv-shell` height subtracts the bottom tab bar (88px), which does not exist at this width. In the 960px block: `height: calc(100dvh - 72px - 24px)` | Grid reaches the bottom of the window |
| 8 | 820 | Week columns are narrow: titles cut to one or two characters, a cut time under them | In the week (`days.length > 1` in `DayView.tsx`): title wraps to two lines, no ellipsis; the second line shows the place only, never the time; hide it when the block is short | Mock-up 6: 「大学英语」 readable, place under it |
| 9 | 820 | Task pills in the week show 「取..」 | Smaller circle (14px) and padding in the week; title may take the full width | At least 3 characters of the title |
| 10 | all | Month: an overdue item draws two dots (one red, one blue) | `CalendarPage.tsx` `MonthView`: one dot per item, at most 3; the dot of an overdue item is red | The 15th shows one red dot |
| 11 | all | Edit reply repeats the date: 「开始：11月18日 14:00 → 11月18日 15:00」 | Where the change text is built (`packages/domain/src/write-items.ts`, near line 261): when both times are on the same day, write the date once: 「开始：11月18日 14:00 → 15:00」. Update the tests that quote the old text | Mock-up 5; `pnpm check` passes |
| 12 | 390 | Open panel shows only two tasks; the title 「接下来」 is cut | Check that the panel body scrolls; give the open state 45% of the height | Third task reachable by scrolling |
| 13 | all | Form: a new item's 提醒 shows 「按默认」 | If the student's default is already loaded on the client, show 「默认（提前 N 分钟）」; if it needs a new request, leave it | Optional |
| 14 | all | Month: days of the neighbouring months are blank (grey numbers in mock-up 2) | Skip | Not in this release |
| 15 | wide | 「今天」 shows only away from today (always shown in mock-up 6) | Skip | Not in this release |

**Then look at what nobody has looked at** (section 1, last row). The script shoots these: `form-event-existing`, `form-task-existing`, `panel-full`, `panel-folded`, `goals`, `slot-tap`, and everything at 1180. Add two steps to the script: tap a task's circle, tap 「撤销」. Compare with mock-ups 1, 3, 4 and 6. Fix only clear breakage (overlap, cut text, sideways scroll, a dead button); list anything else for the owner.

## 5. Step 1b: the 「准点」 reminder (only with a yes to question 1)

- **Cause.** `packages/domain/src/reminders.ts`, `dueReminder`: a slot is skipped once its anchor (start or deadline) has passed. With 0 minutes the alert time equals the anchor, so it is always skipped.
- **Fix.** A slot whose alert time equals its anchor is due from that time until 10 minutes after it. Other slots keep today's rule. Apply the same to the second alert.
- **Tests.** In `packages/domain/src/reminders.test.ts`: due at the anchor, due 5 minutes after, not due 11 minutes after, not sent twice. In `app/server/test/reminders.test.ts`: one case with the simulated clock. Read the notification text for 0 minutes; if it speaks of time left (「1 分钟后」), make it say 「现在」.

## 6. Step 2: checks before anything is called done

1. `pnpm check`: all of it.
2. The owner test as a simulation: `app/server/test/reminders.test.ts` ("owner's round-2 test"). Add an N17 run beside it: five items from one message are saved, a reminder fires for one, undo removes the rest, an all-day item reminds counted back from 09:00.
3. `REPLAY_MODEL_API_KEY=proxy-injected pnpm -F @pa/server replay:chat`: 9 of 9. If a case fails, run it twice more before touching the prompt (`understanding/tools.ts`); change the prompt only for a case that fails 2 of 3.
4. The final screen run, all four widths. Copy six pictures (the six mock-up screens as built) to `docs/delivery/n17/`.

## 7. Step 3: the four design documents

Rule (ADR 0037 §6): the body states the current design only, in the fixed outline, under about 150 lines; **delete the "Proposed change" section** once its content is in the body. Status line: "built 2026-11-16, not on the host".

| File | What to do |
| --- | --- |
| `docs/design/features/items.md` | Body from the four layers (record, fill, show, change). Two kinds table with all-day, repeat, second alert. Fields table with the new columns. States: the `card ──confirm──▶` arrow becomes "saved at once (form or chat)"; goal plans keep their card. Add the builder's readings: item numbers are shown to the model, not to the student · a form edit does not strike through an earlier reply, only a chat edit does · the form refuses a duplicate (same title and day), chat updates it · repeat only when creating, at most 100 occurrences · an all-day item's alert counts back from 09:00 |
| `docs/design/features/ui.md` | The 待办 row of the tabs table and the layout drawing from the proposal; the Chat badge for waiting cards is gone. Open questions: 「原通知」 row, neighbouring-month days, our own date picker |
| `docs/design/features/chat.md` | Replace the card flow for new items with: written at once, day views in the reply, 「撤销」, strike-through on edit, a missing time is asked. Cards remain for goal plans and for cards made before N17 |
| `docs/design/agent/tools.md` | The `write_items` row: writes, does not propose; edit by number, title keyword as fallback; cannot delete, cancel or mark done. `pnpm docs:check` must pass |

Do **not** touch `docs/design/agent/memory.md`: its proposed change is a different, unconfirmed design.

## 8. Step 4 and 5: records and merge

1. `implementation-plan.md`: N17 → "Built 2026-11-16, not on the host", with the evidence line; Now / Next / Later pointer.
2. New `docs/delivery/n17-calendar.md`, with a Chinese summary on top: the checks and their results, what could not be run, the six pictures, and **the owner's short device check** (about 8 steps: send a notice with 3 items → see the days → 「撤销」 → say an edit → see the strike-through → add by hand from an empty slot → switch to 待办 → set an alert and wait for it).
3. Daily file: Timeline lines as things happen, then `pnpm log:day 2026-11-16 --write`, the Review, one digest entry in `status-log.md`.
4. Feishu table "Feedback & Competitors": set `Status` only for rows this release really fixes, and only after the host is updated (so: not now).
5. Merge: `git fetch origin && git merge origin/main` if main moved, `pnpm check` again, then `git push origin HEAD:main` (fast-forward only). If it is not a fast-forward, stop and report. **Do not update the host**; N17 goes out with the next 2 to 3 day release.

## 9. When to stop and ask

- A picture and a rule disagree, or a fix would change what the student sees beyond the table in section 4.
- A regression case fails 2 of 3 runs with the real model.
- `pnpm check` fails in a file this guide did not ask to change.
- The merge is not a fast-forward.
