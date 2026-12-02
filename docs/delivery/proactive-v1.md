# Proactive loop v1: build and checks (2026-12-02)

> Language: English.

中文摘要：主动循环 v1 和 `remember` 已写完。`pnpm check` 全部通过，真实模型的聊天回归 9/9 通过。另外用真实模型对模拟的学生跑了 5 个场景：记忆三类都记对了；早上发了一份做好的安排；同样的事晚上没有再发；中午「只有一节课」的提醒，准备阶段写了出来，被守门拦下；聊完 20 分钟、学生说「我想想」，判断不催。还没上服务器，也还没有真实用户用过。

Design: [proactive](../design/agent/proactive.md) · Decision: [ADR 0041](../decisions/0041-proactive-loop-judgment-first.md).

## State

| State | Done? |
| --- | --- |
| Design doc and ADR | Yes |
| Code on branch `claude/jolly-wozniak-y1zjou` | Yes |
| On origin/main | Yes, if the fast-forward push succeeds (see the daily file) |
| On the host | No: goes with the next release; then set `PROACTIVE_USER_IDS` |
| Used by a real student | No |

## Checks

- `pnpm check`: lint, types, module boundaries, docs check, 145 domain tests, 258 server tests (13 new for the loop and `remember`, two new RLS fixtures), host update script. All pass.
- `pnpm -F @pa/server replay:chat` (real model, deepseek-v4.1-flash-1017): 9 / 9 cases pass. Students in those cases are not on the list, so `remember` is not offered there.
- `pnpm -F @pa/server replay:proactive` (real model, simulated student and clock): 5 / 5, transcript below.
- Screen check (phone width, local api + web, sample rows seeded): the chat marker and 「有用 · 没用」, and Settings → 主动找你 with the decision log. The first shot squeezed the look-times row and broke the 「回看」 button onto two lines; both fixed and shot again. Screenshots: [chat](proactive-v1-chat.png), [settings](proactive-v1-settings.png).

Not tested: a real Web Push to a phone (the recorder in tests stands in), the worker's 5-minute schedule on the host, and an unasked message after a WeChat conversation (by design it goes to the app only).

## Real-model simulation (abridged)

```
学生 09:00 我这周感冒了，在宿舍休息，这几天别给我安排运动
  记下了（近况）：这周感冒了，在宿舍休息
  记下了（偏好）：感冒这几天别安排运动
学生 09:05 奖学金材料交给导员了，在等他回复
  记下了（没办完的事）：奖学金材料已交导员，在等回复
学生 09:10 以后提醒我的时候直接给方案，别只说别忘了
  记下了（偏好）：提醒时直接给方案，别只说"别忘了"

【中午，下午只有一节普通的课】→ skip (info_only)
  理由：思修课的时间和地点系统本来就会提醒，这条只是重复信息……
  (prepare had written a handoff; the gate held it back)

【早上，今晚实验报告截止 + 明早线代考试】→ send (useful_now)
  成品：今天实验报告+明天考试
  上午先写物理实验报告（手写），写完立刻拍照，连同数据表一起传学习通……
  明天出门带：学生证、2B铅笔，9:00 综合楼305。感冒还没好，今天别硬撑……

【晚上，同样的事】→ skip (nothing)
  理由：早上已给过今天的安排……现在没有新的、需要我今晚再插一句的事。

学生 15:00 下周三要考六级，我还一点没准备，每天大概能挤出一个小时
学生 15:02 先不用放日历，我想想
【聊完 20 分钟】→ skip (nothing)
  理由：学生说想再想想，20分钟前刚聊过，现在催反而打扰……
```

What this shows and does not: the two-call split earns its place (the noon case), the repeat check works when the earlier message is in `sent_recently`, and memory reaches the judgment (the cold shows up in the morning plan). One run per scenario, one simulated student: it is evidence the prompts are sane, not a measure of how often the loop is right. That measure is the decision log after a week of real use.
