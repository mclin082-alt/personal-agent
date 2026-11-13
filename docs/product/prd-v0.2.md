# PRD · v0.2 University Student Errand Assistant

> Language: English (translated 2026-11-03 from the Chinese original; content unchanged except where noted). See the language rule in [AGENTS.md](../../AGENTS.md).

Status: **Requirements baseline (direction accepted, details in draft)**. Date: 2026-11-03. Updated 2026-11-04: F13 usage limits added ([ADR 0014](../decisions/0014-model-usage-limits.md)); Web phase has no reminders, F07 / F08 deferred to the native App, F14 dashboard added ([ADR 0016](../decisions/0016-web-phase-dashboard-without-reminders.md)). Updated 2026-11-13: F07 back for home-screen iPhone / iPad students ([ADR 0035](../decisions/0035-web-push-notifications-for-home-screen-app.md)).
Replaces: [PRD v0.1 Luckin ordering](archive/prd-v0.1.md) as the current formal acceptance baseline; v0.1 is kept as history.
Basis: user discussion confirmed on 2026-11-03 (Q1–Q4, see [project map](../project-map.md#4-方向决定2026-11-03)); candidate tasks from [Task Catalog V0.2](archive/discovery/task-catalog-v0.2.md).
Related: [ADR 0009 architecture and foundation](../decisions/0009-shared-system-first.md) · [ADR 0010 WeChat channel](../decisions/0010-wechat-as-one-channel.md) · [ADR 0011 platform and reminders](../decisions/0011-web-first-and-phone-native-reminders.md) · [ADR 0016 Web dashboard, no reminders](../decisions/0016-web-phase-dashboard-without-reminders.md) · [RM01 experiment](../experiments/RM01-reminders-and-channels.md).

Long-term standard we grow toward: [Muse standard](muse-standard.md); long-term direction: [ADR 0018](../decisions/0018-cloud-resident-agent-no-gui.md).

Scope of this document: product scope, requirements and acceptance for v0.2. It does not specify system architecture (see design) or record experiments.

## One-line product

A Muse-style Personal Agent: a student hands it notices (text, screenshots, files); it understands them as tasks, reminds, follows up, and records whether each was completed, based on evidence. **Our App is the home base**; WeChat is one input channel. In the Web phase the App is a dashboard the student checks, and home-screen iPhone / iPad students also get Web Push notifications ([ADR 0035](../decisions/0035-web-push-notifications-for-home-screen-app.md)).

## Users

Chinese university students, starting with students who have a high errand load (class officers, club leaders, people running several projects, people juggling internships and applications). User needs are still hypotheses to be validated by the pilot.

## First-release task types

| ID | Type | Focus example | Completion criterion (from Task Catalog) |
| --- | --- | --- | --- |
| T01 | Submit | Routine course assignment submission | Correct, complete content submitted successfully before the required time |
| T02 | Attend | Routine classes (timetable, room, ad hoc changes) | Prepared and actually present at the correct time and place |
| T03 | Collect | Parcel pickup | The correct item collected within the needed time |

Pay, Book, Coordinate, Resolve, Travel and Purchase are out of scope for the first release.

## Product shape

```text
Input channels                            Our App (home base)
WeChat AI contact  ──┐                    • Unified conversation
Send inside App    ──┼──▶ One inbox ──▶   • Dashboard: overdue / today / upcoming
System share menu* ──┘   (same message,   • Task list and status
                          same task)      • Calendar
                                          • Reminders*
                                          • "Did you finish?" check and evidence
* Available in the native App phase
```

- Content forwarded from WeChat appears in the App **exactly the same** as content sent inside the App: same conversation, same task, same status.
- The system handles text and images automatically, with no human review (no concierge pilot).
- Platform order: **mobile Web is required** → **iPhone native App** after the pilot → Android native App decided after the pilot. See [ADR 0011](../decisions/0011-web-first-and-phone-native-reminders.md) and [ADR 0016](../decisions/0016-web-phase-dashboard-without-reminders.md).
- Web-phase notifications (ADR 0035, 2026-11-13): students who add the site to the home screen of an iPhone / iPad get Web Push notifications before their events and tasks; others use the dashboard. (Before 2026-11-13 the Web phase sent no reminders, ADR 0016.)

## Core flow

1. An invited student registers with an invite code and signs in to the Web App with a phone number or email plus password ([ADR 0013](../decisions/0013-pilot-invite-and-login.md)); the trusted server session determines a single internal `user_id`.
2. The student can optionally scan a QR code to connect their own WeChat AI contact.
3. The student sends a notice in WeChat or the App: text, screenshot or file.
4. The system recognizes (including from images): what to do, deadline, place, requirements, and a confidence level.
5. The system replies for confirmation: "I recognized: Advanced Math homework, due Friday 23:59. Correct?" The student confirms or edits; if confidence is insufficient it asks a follow-up question instead of guessing.
6. The task enters the App's dashboard, task list and calendar.
7. The student opens the dashboard to see what is overdue, due today and coming up (Web phase: no reminders are sent; native App phase: the system also reminds before the deadline, F07 / F08).
8. After the deadline the system asks "Did you finish?" in the dashboard and conversation, and records the status based on evidence.
9. The student can view, edit, postpone or cancel tasks in the App at any time (and, in the native App phase, control reminder frequency).

## Task states

Follows the Task Catalog lifecycle: Captured → Understood → Planned → In Progress → Follow-up → Completed / Cancelled / Failed. Completion evidence is one of **Verified Success**, **User-Confirmed Success**, **Unverified**.

If the student does not respond, the task is automatically moved to "Archived (Unverified)" after follow-up. This is not completion; it only means reminders stop (see F09; state machine in [Stage 1 architecture](../design/stage1-architecture.md#4-lifecycle-and-states)).

Hard constraints: creating a reminder ≠ completion; a class ending ≠ attended; a file being ready ≠ submitted; an SMS arriving ≠ picked up.

## Functional requirements and acceptance

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| F01 | Identity and data isolation | A trusted session maps to a stable `user_id`; every read or write of messages, tasks, reminders and connections checks ownership; another account cannot read them |
| F02 | In-App input | Mobile Web can send text, images (JPEG / PNG / WebP) and PDF (max 5 pages); other file types are rejected with a clear message (updated 2026-11-04, [ADR 0017](../decisions/0017-s3-upload-file-types.md)); conversation and tasks persist after refresh or re-login |
| F03 | WeChat input | The student connects by scanning a QR code themselves; forwarded text / images enter the **same** conversation and task flow; connection credentials never enter the model, logs or documents; can be disconnected |
| F04 | Automatic understanding | Extract task type, deadline, place, requirements and confidence from text and screenshots; do not invent missing information; ask when confidence is low |
| F05 | Student confirmation | A new task or change takes effect only after the student confirms; confirm / edit via WeChat reply or in the App |
| F06 | Tasks and calendar | The App has a task list and calendar view; supports edit, postpone, cancel; dedup: forwarding the same notice repeatedly does not create duplicate tasks |
| F07 | Notifications before events and tasks (in App; formerly "Reminders") | **Back in the Web phase for home-screen iPhone / iPad students ([ADR 0035](../decisions/0035-web-push-notifications-for-home-screen-app.md), 2026-11-13); acceptance RR-01 to RR-27 in the [notifications design](../design/notifications.md).** Remind before the start (events) or the deadline (tasks) per the student's settings, which the student can change by asking the assistant; no more reminders after a task is completed / cancelled. Android and desktop: none yet. (Earlier: deferred to the native App by ADR 0016.) |
| F08 | Reminders (phone built-in) | **Deferred to the native App phase (N07, ADR 0016); not part of Web-phase acceptance.** Each task can be added to the phone's built-in calendar with a reminder in one tap; our system stores the real task, the phone only holds a reminder copy |
| F09 | Completion check | Follow up after the deadline; status distinguishes Verified / User-Confirmed / Unverified; never claim completion just because a reminder was sent. The student is not required to tap "done": after the deadline the system asks "Did you finish?" only once; a reply like "done" is recorded as User-Confirmed; with no response, the task is auto-archived as Unverified after a few days (default 3), with no further reminders and no longer shown in to-dos (added 2026-11-03) |
| F10 | User control and deletion | Can delete messages, tasks, connections and account data; after disconnecting WeChat, send / receive on that channel stops |
| F11 | Privacy | Third-party information in screenshots, pickup codes and other sensitive content are minimized and not written to logs; data use is clearly disclosed |
| F12 | Invite-only pilot | Only invited students can register; pilot metrics can be computed (see below) |
| F13 | Usage limits (added 2026-11-04) | Model-processed messages are capped per student per day and per week, and total model spend is capped per month (initial values in [ADR 0014](../decisions/0014-model-usage-limits.md)); when a limit is hit, the message is saved and the student is told the limit and reset time; dashboard, calendar, task list and follow-up keep working (and, in the native App phase, reminders); usage is recorded per student without message text |
| F14 | Dashboard (added 2026-11-04, Web phase) | The App's home page shows the student's open tasks grouped as overdue, due today and upcoming, plus pending "Did you finish?" questions; it reflects confirmed changes immediately; archived and terminal tasks are not shown as to-dos; the Web App sends no reminders ([ADR 0016](../decisions/0016-web-phase-dashboard-without-reminders.md)) |

## Pilot and success metrics

10–30 invited students use the automated version for 2–4 weeks. Suggested metrics (to be calibrated with the team before the pilot):

- Share of students still forwarding notices in week 2.
- Extraction error rate (share of results the student edits or rejects).
- Number of recorded cases of "helped the student meet a deadline".
- How often students open the dashboard per week (Web phase has no reminders, so this shows whether checking becomes a habit; "share of reminders considered annoying" moves to the native App phase).
- "Would you miss it if we turned it off?"

## Out of scope (first release)

- Submitting homework, signing in, picking up parcels or paying on the student's behalf.
- Automatically reading WeChat groups, SMS or academic-affairs systems (only content the student actively sends is processed).
- Android native App and app-store listing (decided after the pilot based on results).
- Any reminders in the Web phase: in-App reminders, Web Push, phone-calendar files (F07, F08 move to the native App; [ADR 0016](../decisions/0016-web-phase-dashboard-without-reminders.md), which also lists native-App ideas such as writing to the phone's calendar and reminders and, on Android only, reading SMS for pickup codes).
- The 1,000-registrations / 20-concurrency capacity target and a per-user cloud computer (see ADR 0009).

## Open questions

1. Should a WeChat reply complete the confirmation directly, or only reply "received" and confirm in the App? Built default (2026-11-11): confirm in the App, see [ADR 0031](../decisions/0031-wechat-channel-per-student-connection.md); the owner has not decided.
2. ~~Login method~~: decided (2026-11-03): invite-only registration for the pilot, phone number or email + password, no verification codes in the first release; see [ADR 0013](../decisions/0013-pilot-invite-and-login.md).
3. Compliance before public launch: generative-AI app registration, App filing (备案), whether a company entity is needed (see [research](../research/china-app-filing-and-notifications.md)).
4. System architecture and how multiple WeChat connections are hosted: draft code architecture in [Stage 1 architecture](../design/stage1-architecture.md) and [ADR 0012](../decisions/0012-stage1-code-architecture.md) (Accepted); the WeChat connection mechanism will be validated with real accounts during the MVP.
