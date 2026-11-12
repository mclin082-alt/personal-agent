# Web UI: Muse-style layout

> **Update 2026-11-12 (owner):** nothing unbuilt is shown any more. Removed: the Scheduled placeholder in Tasks, the proactive sample cards in Ideas, the Luckin and Notifications "Coming soon" rows, and the WeChat row for accounts it is not open to. The Goals tab became a section at the top of Tasks (B05). Goals and Ideas are kept apart: each goal category opens one complete example goal; Ideas lists only one-off things that work today. The text below is the earlier design and is kept as history where it disagrees.

> Language: English. See the language rule in [AGENTS.md](../../AGENTS.md).

Status: **Proposed design; build-order pieces 1 and 2 are coded (2026-11-07, not yet reviewed in a browser)** (owner and agent in discussion, 2026-11-07, see the [daily file](../delivery/daily/2026-11-07.md)). Exempted from the [ADR 0019](../decisions/0019-outward-first-four-weeks.md) freeze by the owner on 2026-11-07. **Budget and stop line are not set; the 2026-11-08 review sets them.** Build status will be tracked in [implementation-plan.md](../delivery/implementation-plan.md), not here.

## Summary

- **Four icon-only tabs: Chat, Tasks, Ideas, Libraries.** No avatar.
- **Tasks holds everything with a time**: Today section, To-do list, Calendar, and a Scheduled placeholder.
- **Settings holds Memory, Connectors, Notifications and Account.** Memory includes the course timetable.
- **The calendar shows the timetable from Memory.** One copy of the data; the calendar only reads it.
- What we cannot build yet is still visible: **sample cards** where a list would be empty (Ideas, Libraries), "Coming soon" rows where it is a setting.

## Why this shape

We studied two products: Meta's Muse (App Store screenshots) and [Today](https://today.ai/?international=1). We study their interaction, not copy names, art or text.

| Pattern | Muse | Today | Ours |
| --- | --- | --- | --- |
| Main entry | One long main chat, plus side chats | Chat with suggestion chips | **One chat**, no side chats |
| Results | Artifact cards (DOCX, tracker) in chat | Project and task cards | **Task cards** in chat |
| Work list | Goals tab (Tracking, Goals) | Today (morning brief) + Tasks | **Tasks tab** (Today is a filter, not new data) |
| Proactive offers | Ideas tab | Yes / no offers | **Ideas tab, sample cards** |
| Outputs store | Libraries tab (inferred: where artifacts live) | Memories cards | **Libraries tab, sample cards** |
| Connectors | Sub-page, reached from Settings (inferred from the back arrow) | Settings → Capabilities & connections | **Settings → Connectors** |
| Memory | Readable, editable memory files | Memories tab | **Settings → Memory** |
| Activity | Tap avatar → activity log | — | **Not now** (no data yet) |

"Inferred" means read from screenshots; Muse's design post does not describe Feed, Libraries or where Connectors live.

Decisions and their reasons:

- **No side chats.** Muse uses them for long projects. Our unit is one task; the **task detail page** keeps each topic (original notice, changes, completion evidence) apart, which is what Today does with tasks.
- **Today and Tasks merged.** Both are the same task data; "Today" is due-today + overdue + waiting for confirmation.
- **Three kinds of task, one built.** Goal (long-term plan): not built. **To-do: built.** Scheduled (a job the agent runs at a set time, such as a morning brief at 08:00): placeholder, because the web phase sends nothing to the student ([ADR 0016](../decisions/0016-web-phase-dashboard-without-reminders.md)); it needs WeChat or push first.
- **Icons, not words, in navigation.** Owner's reason: students read English widely and icons look better. Each icon carries an English `aria-label`. **Content stays Chinese** (notices, task titles, reminders are Chinese data). Unproven: check with 3 students whether they recognise the icons without help.
- **Samples instead of empty pages.** Owner's choice: a few placeholder cards show what the tab is for better than an empty page. Each sample is labelled as an example, so it never looks like real agent output.

## Layout

```
Tab bar (icons only, aria-label in English)
  Chat     paste or forward a notice → task card → confirm / edit / ignore
  Tasks    Today section, then [To-do | Scheduled (Coming soon)], calendar toggle top right
  Ideas    3–4 sample idea cards, labelled "Example"
  Libraries  2–3 sample artifact cards, labelled "Example"

Settings (gear, top right)
  Memory          About me (free text), Timetable
  Connectors       WeChat (Coming soon), Luckin (Coming soon)
  Notifications   Coming soon
  Account         name, sign out

Tap a task card → Task detail: original notice, history, completion evidence
```

Visual: white background, rounded cards, light blue gradient, bottom icon tab bar. Our own icon set (inline SVG); no Muse mascot.

Sample Ideas (Chinese product text, examples only):

- 「每天 8:00 给你发一份今日待办早报」 (morning brief; needs Scheduled)
- 「发现两个截止时间在同一天，要提前一天提醒你吗？」 (deadline clash)
- 「四六级报名下周开始，要帮你记下来吗？」 (campus calendar)

## Timetable: Memory stores it, Calendar shows it

**Idea:** the timetable is a long-term repeating fact, so it lives in Memory. The calendar does not copy it; it expands the weekly rule into the days it is showing.

### Data

A structured table, not free text, so the calendar can read it:

| Field | Example | Note |
| --- | --- | --- |
| `course` | 高等数学 | |
| `weekday` | 3 | 1 = Monday |
| `start_time`, `end_time` | 14:00, 15:40 | stored as clock times, Asia/Shanghai |
| `location` | 教三 201 | optional |
| `weeks` | 1–16, or odd / even | 单双周 (odd / even weeks) are common |

Plus one setting per user: `term_start_date` (the Monday of week 1), so "week 5" maps to a real date.

New table `timetable_entries`, user-scoped, **with its RLS policy in the same migration** (ADR 0015). Writes go through the `pa_app` role like other user data.

### How the calendar shows it

1. The calendar already asks `GET /api/calendar?month=YYYY-MM` for tasks.
2. The server also loads the user's timetable entries and **expands** them for that month: for each day, week number = (day − `term_start_date`) / 7 + 1; include an entry if its weekday matches and the week is in `weeks`.
3. The response carries two lists: `tasks` (as now) and `classes` (computed occurrences, not stored).
4. The month grid marks class days differently from task dots; the selected day lists classes above tasks.

Expansion is a pure function in `packages/domain`, so it is unit-tested without a database.

### How the student enters it

| Step | Way | When |
| --- | --- | --- |
| v1 | **Manual form** in Settings → Memory → Timetable: add a row per course | first build |
| v2 | **Paste or screenshot** the 教务系统 (school academic system) timetable in Chat → the understanding module extracts rows → a confirmation card, same as task proposals | later |

Hard parts to expect: schools number periods (第 3–4 节) with their own clock times, so v2 needs a per-school period table or a question to the student.

### What it unlocks later

The agent can read the timetable as memory: warn when a deadline falls during a class, or suggest free slots. Not in the first build.

## Gaps this design does not fix

- **Chat input is a paste box, not a chat bar (found by the owner, 2026-11-07; the biggest gap so far).** Muse's bar has **+ (attach), a text field and a microphone**. Ours is a 3-row box whose placeholder and empty-state text say "paste the notice", plus attach image / PDF. What is missing:
  - **Typing as a conversation.** The field accepts typed text, but the only flow built and tested is "notice in, task card out". A typed request such as "remind me to hand in the report on Friday", a question, or a reply to the agent's question is not designed. Open decision: does typed text go through the same notice-understanding step, or does it need its own intent step (command, question, notice)?
  - **Voice input (speaking).** None. Needs a decision between the browser's speech recognition (free, quality varies, may not work in China browsers) and a speech-to-text service (cost, privacy: audio is personal data), then the same understanding step on the transcript.
  - **Bar shape.** One-line field that grows, + button on the left, microphone on the right, fixed above the tab bar. Not built.

  This blocks the "one main chat" idea in the Summary: until typing and voice work, Chat is a form, not a conversation. It should be sized and ordered before the Task detail page and the timetable. Not yet in the build order below; the 2026-11-08 review decides. **Design: [chat-input.md](chat-input.md).**
- **No reminders reach the student** in the web phase (ADR 0016). Scheduled and morning brief wait for a channel.
- **Activity log** has no data, so no avatar for now.
- **Memory "About me"** is a placeholder until it is stored and used in prompts.

## Proposed build order (sizes are guesses; the 2026-11-08 review sets the budget)

| Order | Piece | Size |
| --- | --- | --- |
| 1 | Icon tab bar, Settings page with Coming-soon rows, sample Ideas and Libraries cards | small |
| 2 | Chat results as task cards; Tasks tab with Today section and calendar toggle | medium |
| 3 | Task detail page | medium |
| 4 | Timetable: table + RLS, manual form, expansion, calendar display | medium–large |
| 5 | Timetable from screenshot (v2) | later |
