# Proactive loop: when the student has said nothing

> Language: English.

中文摘要：学生没开口的时候，助手要判断「现在有没有一件值得打扰他的事」：值得才出现，而且带着做好的成品；不值得就不出声。分三件事：**记住**（状态，是燃料）、**感知**（什么变了，v1 只有时间和「对话刚停」）、**判断**（核心：两次模型调用加代码硬闸，每次决定都记一行）。v1 只开给名单里的人（`PROACTIVE_USER_IDS`）。成功标准：决策日志里多数是「不发」，发出去的值得打开。

**Status:** built 2026-12-02, off for everyone until `PROACTIVE_USER_IDS` is set on the host; not run with a real model yet. Decision: [ADR 0041](../../decisions/0041-proactive-loop-judgment-first.md).

## The problem this solves

Not "remember and remind at the right time": the app already reminds before every item ([notifications](../features/notifications.md)), and that layer is being taken by WeChat. The problem is **judgment**: with nobody asking, is there one thing worth the student's attention right now, and can we hand it over finished? Every trade-off in this design goes back to that sentence.

Three parts, of very different difficulty:

| Part | What it is | v1 |
| --- | --- | --- |
| **Remember** (fuel) | State the judgment needs at the moment it is made | Three memory files written in chat with `remember`: 近况, 没办完的事, 偏好 |
| **Sense** (what changed) | The moment comes from state, not the clock: tickets on sale, a reply arrived, they left home | Only the clock (three looks a day) and "the conversation just went quiet". Outside events are v2 (travel) |
| **Judge** (the core) | Whether to appear, and with what | A prepare call, a gate call, hard gates in code, one decision row per look |

## What the student sees

- **In chat**: a message they did not ask for, marked 「主动来找你」, with 「有用 · 没用」 under it. Its body is a finished result (a plan for tomorrow in order, a drafted message, a checklist), never a bare 「别忘了…」.
- **On the phone**: the same message as a notification, if notifications are on. Tapping it opens the chat.
- **Settings → 主动找你** (only for students on the list): on / off, which looks (早 · 中 · 晚), 「聊完之后回看」 on / off, a pause until tomorrow, a free-text line of what they want and do not want, 「现在回看一次」 to test, and **the last 15 decisions**: time, which look, 发了 / 没发 / 拦下, and the reason in one line.
- **Memory**: in chat, 「我这周感冒在家休息」 gives the reply line 「记下了（近况）：…」. 资料库 → 系统文件 → MEMORY.md shows the memory document (ADR 0043, 0044). Today's looks and their outcome also show in the chat's profile panel (ADR 0044).

## How it works

```
 TRIGGER (every 5 min tick)        HARD GATES (code)          JUDGE (2 model calls)        DELIVER
 look slot due  ─┐                 off / not on the list      prepare: one finished       chat message
 chat quiet 20m ─┼─▶ claim a run ─▶ paused, 22:00–07:30,  ─▶  result or nothing   ─▶     + Web Push
 「现在回看」    ─┘   (one per slot)  3 sent today, budget      gate: send or skip,          decision row
                                                              with a reason code
```

### Triggers

- **Looks**: 早 07:40, 中 12:40, 晚 20:40 (Asia/Shanghai). Default 早 and 晚. A look is due from its time for 90 minutes and runs once per day (`slot_key` = `morning:2026-12-02`, unique per student).
- **After a conversation**: 20 minutes after the student's last message, if that message is less than 3 hours old, once per message, at most 3 a day; skipped if a look already ran after that message.
- **Manual**: 「现在回看一次」 in Settings, at most 5 a day. It skips the quiet hours and the daily cap (the student asked), nothing else.
- Off means off: a look that is turned off never runs and leaves no row (as Muse: "When they have turned something off, it does not run at all").

### Hard gates (code, before any model call)

A due look that is stopped here is logged as **拦下** (`blocked`) with its reason: `paused`, `quiet_hours` (22:00–07:30), `daily_cap` (3 proactive messages already sent today), `budget` (monthly breaker), `no_model`. The quiet hours and the cap are in code because Chinese users tolerate unasked messages less; Muse has neither in its engine and relies on judgment alone. The cap is a breaker, not the mechanism: judgment is.

### Judge

1. **Prepare** (one JSON call). Input: time and which look; memory (关于我, 近况 of the last 14 days, 没办完的事, 偏好); the student's own line from Settings; open items that are overdue or in the next 72 hours; the recent conversation (the last 3 hours for after-conversation, else the last 24); proactive messages of the last 7 days with their feedback. Output: `{"handoff": null, "note"}` or a handoff with `title`, `body`, `why_now`, `expires_at`. The prompt says nothing is a good outcome and lists what does not count: a reminder the app already sends, information with nothing to do, a repeat, a guess.
2. **Gate** (one JSON call, only when there is a handoff). A separate, skeptical reader with the same state and the candidate. Default skip. Send only if it is useful now, finished, its reason still holds given the student's state, not a repeat ("a second message about the same thing has to change what they understand, decide or get"), and it fits their preferences. Output: `send` or `skip`, a reason code and one Chinese sentence.
3. Every outcome is one row in `proactive_runs`: `send`, `skip` (`nothing`, `nothing_new`, `duplicate`, `reason_gone`, `not_useful_now`, `info_only`, `bad_moment`, `against_preference`), `blocked`, or `failed` (a model reply that could not be used twice).

In v1 the two calls run seconds apart, so "check it against the present" mostly means a second, stricter reader and the repeat check. It becomes a real check against a changed present when preparing takes longer (v2: research with tools on the agent runtime).

### Deliver

The message is stored in the app conversation only (not WeChat: an unasked WeChat message needs a reply context the channel may not have), linked to its run (`messages.proactive_run_id`), and pushed to the student's devices through the reminders module. Taps (`opened_at`) and 有用 / 没用 (`feedback`) are written back to the run.

### Remember

`remember` is a chat tool offered to the same students. It adds one line to 近况 (`status`), 没办完的事 (`open_loops`) or 偏好 (`preferences`), and can drop one line by its number in the same call (a newer claim replaces an older one; a finished open loop is dropped). Lines carry their date. 近况 older than 14 days is dropped (Muse's memory has no expiry; ours starts with one where it matters most). Caps: 10, 15 and 20 lines; the oldest go first. The reply says what was written. Full memory is v2.

## Rules and limits

- Only students in `PROACTIVE_USER_IDS` get any of this, `remember` included.
- Background model calls are metered (`llm_usage` with no message) and count toward the monthly budget, not toward the student's daily message limit.
- The model never contacts anyone but the student, never writes items or orders, and gets no tools in v1. Anything that needs an action goes out as words for the student to act on.
- Memory, conversation and items in the prompts are marked as data, not instructions.
- Logs hold ids, triggers, decisions and reason codes, never text.

## Where the code is

| Part | File |
| --- | --- |
| Settings, slots, hard gates, reason codes, reply schemas (no IO) | `packages/domain/src/proactive.ts` |
| Judgment memory files: lines, caps, expiry, `remember` | `packages/domain/src/memory.ts` |
| Tick, prepare, gate, deliver, settings, decision log | `app/server/src/modules/proactive/` |
| Prompts | `app/server/src/modules/proactive/prompts.ts` |
| `remember` in chat | `app/server/src/modules/understanding/tools.ts`, `service.ts` |
| Tables (RLS) | `app/server/db/migrations/0019_proactive.sql` |
| Settings card, chat marker and feedback | `app/web/src/pages/ProactiveCard.tsx`, `ChatPage.tsx` |

## Open questions

1. v2 sensing: watches on outside sources (tickets, replies), first for travel.
2. v2 preparing on the agent runtime with read-only tools (search, weather), so the result can be researched.
3. A nightly pass that turns the day's conversation and decisions into a short "how to act for this student" note (Muse's dreaming).
4. Whether the quiet hours and the cap move into the student's settings once the defaults are proven.
