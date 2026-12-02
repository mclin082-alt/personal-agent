# ADR 0041 · A proactive loop built around judgment; the model may write three memory files

> Language: English.

中文摘要：做一个主动循环：学生没开口时，助手每天早、晚（可选中午）和「聊完 20 分钟后」回看一次，判断现在有没有一件值得打扰的事；值得才发，带着做好的成品；不值得就不出声。立项的问题是「判断」，不是「提醒」。为此记忆改路线：模型可以通过 `remember` 往三份文件（近况、没办完的事、偏好）里加一行或划掉一行，学生看得到、删得掉。**状态：已接受（12-02），已做完，还没上服务器。需要你做的：** 上服务器后把自己的 user id 填进 `PROACTIVE_USER_IDS`，用一周，每条主动消息点「有用 / 没用」。

Date: 2026-12-02. Status: **Accepted** 2026-12-02 (owner: "应该可以做了…你可以写代码了"). Built 2026-12-02; not on the host yet. It replaces the rule "the model never writes memory" in [memory](../design/agent/memory.md) and closes that page's proposed change of 2026-11-16. Design: [proactive](../design/agent/proactive.md). Sources: Muse's own description of its heartbeat, proactivity and memory loop and its mechanism checklist for China (owner's uploads, 2026-12-02; the parts it could only infer are marked there).

## Context

- The owner's first target for the PA layer is a loop that runs: state, loop, hands. The question is what the loop is for.
- "Remember, then remind at the right time" is a part, not the problem. Reminders already go out before every item, and that layer is being taken by WeChat (decision log, 2026-12-01). A loop judged by "was it on time" competes there.
- The problem is **judgment**: with nobody asking, is there one thing worth the student's attention now, and can it arrive finished? Remembering is fuel, sensing gives the moment, judging is the core and the hardest part to copy.
- Muse's loop, from its own files: the heartbeat is an empty checklist; the real loop is the morning, afternoon and evening looks plus a look after a conversation goes quiet; a private copy prepares and hands back one result or nothing; delivery has two gates (settings first, then "check it against the present": no message when the reason is gone, a second message must change what they understand, decide or get). There is no counter, no quiet hours and no dedup module in its engine.
- Our memory rule until now: the model reads memory and never writes it.

## Decision

1. **The loop is judged by its decisions.** Success: most looks end in "nothing sent", and what is sent is worth opening (tapped, marked 有用). Not: on time, or how many messages.
2. **Triggers v1:** three looks a day (早 07:40, 中 12:40, 晚 20:40; default 早 and 晚) and one look 20 minutes after the student's last message. Outside events (watches) are v2, with travel as the first case: the engine first, travel as its first test.
3. **Judgment v1:** a prepare call (one finished result, or nothing) and a separate gate call (default skip; Muse's two rules word for word in spirit), both JSON, no tools. Not the agent runtime yet: it has never run with a real model and v1 preparing needs no tools.
4. **Hard gates in code**, stricter than Muse's: on the list, off, paused, quiet hours 22:00–07:30, at most 3 sent a day, monthly budget. The cap is a breaker; judgment is the mechanism.
5. **Every look leaves one decision row** (send, skip with a reason code, blocked, failed), visible to the student in Settings.
6. **Memory changes route, for judgment only:** a `remember` chat tool may add one line to 近况, 没办完的事 or 偏好 and drop one line by number. Saved at once, said in the reply, visible and deletable in Settings. 近况 expires after 14 days. Files written from evidence (coffee) stay server-only. Full memory is v2.
7. **Who:** only students in `PROACTIVE_USER_IDS`, the owner first.

## Alternatives

- **Build it as reminders with better timing.** Easy to measure, but measures the wrong thing and competes with calendars and WeChat.
- **One call that prepares and decides.** Cheaper, but a model asked to produce something tends to send it; a second, skeptical reader is the cheapest version of Muse's gate.
- **Prepare on the agent runtime now.** The right home once preparing needs search or other tools; today it adds an untested path for no gain.
- **No quiet hours or cap, as Muse.** Purer, but one bad night message is enough for a Chinese student to turn it off. Revisit with data.
- **Ask before saving memory (a card).** Safer, but the owner's rule is "said once, it holds next time", and a card nobody taps saves nothing.

## Consequences

- The model now writes memory. A wrong line can mislead later judgment; the reply line and Settings are how the student catches it, and every missed or wrong save becomes a chat regression case.
- Background model calls cost money without a message; they are metered against the monthly budget. At three looks and three after-conversation looks a day, at most about 12 calls per student per day.
- The decision log is the main evaluation data for v2 (sensing, research, a nightly reflection).
