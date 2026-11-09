# Acceptance 2026-11-09 · Web search, Goals and calendar, Luckin on the pilot host

> Language: English. 中文摘要：**Web search（N15）和 Goals & calendar（N14）在香港服务器上用手机真实验收通过；瑞幸（N13）已部署，但测试时门店都打烊了，还没下真实订单。** 你要做的：白天下一单瑞幸；补测 Goals 的「修改」。

**Result:** N15 web search **passed**. N14 Goals and calendar **passed** (one step not tested: changing a proposed plan). N13 Luckin **not yet accepted**: deployed and connected, but all nearby stores were closed at test time.

## Environment

| Item | Value |
| --- | --- |
| Host | Hong Kong pilot VM, https://47-86-29-96.sslip.io ([S7a](../../stage1-s7a.md)) |
| Code | `main` at `ac84705`, uploaded as an archive (private repository) |
| Before deploy | `pnpm check` on `main`: 213 tests pass with a real local PostgreSQL (cloud session) |
| Deploy | Owner ran the steps in Alibaba Cloud Workbench, 2026-11-09 21:30 to 21:50; backup taken first (database dump and uploads archive in `/root/backups`); migrations 0004 to 0006 applied |
| Tester | Owner, Android phone, browser, 21:56 to 22:14 Asia/Shanghai |
| Model | Real model and real DeepSeek search; real Luckin MCP with the owner's token |

## Results

| # | Feature | Input | Expected | Actual | Result | Screenshot |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Web search | 今年12月的英语六级考试是哪天？ | Correct date, numbered sources | 12 December 15:00 to 17:25, three sources (xdf.cn, a university notice, eol.cn) | Pass | [01](01-search-cet6-date.jpg) |
| 2 | Web search | 今天有什么科技新闻？ | Today's news, sources | News dated 2026-11-09 with sources dated the same day | Pass | [02](02-search-tech-news.jpg) |
| 3 | Web search | 明天北京天气怎么样？ | Weather tool, no search | "晴，0~11°C", source Open-Meteo, no search sources | Pass | [03](03-search-weather-not-searched.jpg) |
| 4 | Goals | 我想这学期六级考到500分，帮我定个目标 | A follow-up question, then a plan to confirm | Asked a follow-up (owner's report; that screen was not sent), then 4 repeating tasks until 12 December; confirmed | Pass | [04](04-goal-proposal-confirmed.jpg) |
| 5 | Goals | Open the Goals tab | Goal under Tracking with the next step | "本周 0 / 11", next step 背六级单词 10 Nov 07:30 | Pass | [05](05-goals-tracking-0-of-11.jpg) |
| 6 | Calendar | Open Calendar | Goal tasks at their times, marked repeating | 21:00 to 21:40 block and the 10 Nov list with repeat marks | Pass | [06](06-calendar-goal-tasks.jpg) |
| 7 | Goals | Tick two tasks | Tracking moves | "本周 2 / 11", last done and next step updated | Pass | [07](07-goals-tracking-2-of-11.jpg), [11](11-tasks-ticked.jpg) |
| 8 | Appointment | 明天下午2点到2点半 coffee chat | Card with 10 Nov 14:00 to 14:30 | Card as expected; confirmed | Pass | [08](08-appointment-card.jpg), [09](09-appointment-confirmed.jpg) |
| 9 | Appointment | Open Calendar | A block 14:00 to 14:30 | Block drawn; its text is clipped (backlog B08) | Pass, with a UI defect | [10](10-calendar-appointment-block.jpg) |
| 10 | Goals | Change a proposed plan ("修改") | The plan changes before confirming | **Not tested** | Open | — |
| 11 | Luckin | 来杯冰美式 at 22:04 | Preview card | "附近没有找到正在营业的瑞幸门店" | Not accepted: the Luckin call worked; the owner confirmed in the Luckin app that nearby stores close at 21:00 to 21:30. The reply wording is wrong (backlog B09) | [12](12-luckin-no-open-store.jpg) |
| 12 | Luckin | Order, pay, then "老样子" | Real order, status read back, coffee memory | **Not tested** (stores closed) | Open | — |

## Found during acceptance

All of them went into the backlog in the [implementation plan](../../implementation-plan.md#backlog-from-feedback): Luckin store choice by list (B01), About me memory (B02), timetable (B03), fixed chat header (B04), Goals inside Tasks (B05), Ideas as real prompts (B06), editing calendar items by hand (B07), clipped short blocks (B08), no-store wording (B09).

## Also recorded

- `deploy/backup.sh` failed on its first real run (uploads copy, permission denied); fixed the same evening. A restore has not been tested.
- Evidence: the screenshots in this folder, resized; nothing in them identifies another person.
