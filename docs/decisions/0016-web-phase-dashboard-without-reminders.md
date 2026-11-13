# ADR 0016 · Web phase is a dashboard without reminders; reminders move to the native App

> Language: English.

> **Partly superseded (2026-11-13) by [ADR 0035](0035-web-push-notifications-for-home-screen-app.md):** decision 1 ("the Web App sends no reminders") and decision 2 for F07. Home-screen iPhone / iPad students now get Web Push notifications.

Date: 2026-11-04. Status: **Accepted** (user decided 2026-11-04). Partly supersedes [ADR 0011](0011-web-first-and-phone-native-reminders.md): decision 3 (Web-phase reminders) and the Android decision rule in decision 1. ADR 0011's platform order, its reminder principle (decision 2) and its native-App reminder plan (decision 4) still stand.
Related: [PRD v0.2](../product/prd-v0.2.md) F07, F08, F14; [RM01](../experiments/RM01-reminders-and-channels.md); [ADR 0010](0010-wechat-as-one-channel.md); [research](../research/china-app-filing-and-notifications.md).

## Context

ADR 0011 planned two reminder channels for the Web phase: a per-task calendar file (ICS) for the phone's built-in calendar, and Web Push for the iPhone home-screen Web App. RM01 parts A, C and D were set up to test these on real phones before S4.

On 2026-11-04 the user decided not to run those tests:

- The tests cost real time (borrowing phones, checking each brand, iPhone and several Chinese Android makers), and the answers would only matter until the native App ships.
- A native App can deliver reminders reliably (system calendar / reminders, local notifications, vendor push), so that capability is not in doubt.
- The Web phase only needs to test the core question: does the system turn a forwarded notice into the right task, and do students keep sending notices?

The user also raised a shortcut: have the App write to the phone's own Calendar and Reminders so the phone does the reminding, and read the student's SMS (for example parcel pickup codes). In discussion we agreed a Web App cannot do either: the browser cannot write to the phone's calendar or reminders (only a user-imported ICS file) and cannot read SMS. The idea is worth keeping for the native App and is recorded below.

## Decision

1. **The Web App is a dashboard; it sends no reminders.** Students open it to see what is overdue, due today and coming up, and to answer follow-up questions. No in-App reminder scheduling, no Web Push, no ICS button in the Web phase.
2. **F07 (in-App reminders) and F08 (phone built-in calendar) move to the native App phase (N07).** They stay in the PRD, marked deferred, so their acceptance criteria are kept for that phase.
3. **New F14 (dashboard)** replaces them in the Web phase.
4. **Follow-up (F09) stays in the Web phase**, delivered in the dashboard and the conversation. WeChat still cannot send first, so on WeChat the question is attached to the next reply (unchanged from architecture §8).
5. **RM01 parts A, C, D are shelved, not run.** Part B is also not run as a separate test (see RM01 for the evidence and what is still unverified); S6 records the message types it actually receives.
6. **Android native App:** no longer decided from RM01 results; decided after the pilot together with the native-App plan.

## Native App phase: ideas to carry forward

Not decided and not verified; written here so N07 starts from them. The platform facts below are from general knowledge of iOS and Android, **not checked in this project**; verify them before N07 planning.

| Idea | iPhone native | Android native | Notes |
| --- | --- | --- | --- |
| Write each task as a reminder copy into the phone's Calendar | Yes, with calendar permission (EventKit; ADR 0011 asks for add-only access) | Yes, with calendar permission (CalendarProvider) | Already ADR 0011 decision 4 for iPhone. The phone rings even when our App is closed |
| Write to the phone's Reminders / Tasks app | Yes, with reminders permission (EventKit) | No standard system API; depends on the vendor's app | |
| Read SMS to find pickup codes and similar notices (T03 Collect) | **Not possible**: iOS does not let third-party apps read SMS | Technically possible with `READ_SMS`; a high-risk permission that app stores and privacy rules (PIPL) scrutinize closely | Android only, explicit opt-in, check app-store policy first. On iPhone the fallback is the student forwarding the SMS, or a user-built Shortcuts automation that forwards incoming messages (unverified) |

Any SMS feature changes PRD v0.2's "out of scope: automatically reading SMS" and needs its own PRD change, privacy review and ADR.

## Alternatives

- **Keep ADR 0011 and run RM01 A / C / D first:** gives Web-phase reminders, but costs device testing time for a stopgap.
- **Keep only a plain ICS download button, untested:** about an hour of work; offered and not chosen. Can be added later without a new decision if the pilot shows students miss deadlines because they forget to open the dashboard.
- **SMS reminders:** reliable, but costs money and needs template approval; not needed for the pilot.
- **WeChat mini program (adds events to the phone calendar with a tap):** not evaluated; would add a third client.

## Evidence

User decision on 2026-11-04. No experiment was run; RM01 A / C / D have no results. The capability limits of Web Apps (no calendar, reminders or SMS access) are from general platform knowledge, not tested here.

## Consequences

- Benefit: no device testing before S4; S4 shrinks to calendar view and dashboard; no `reminders` / `push_subscriptions` tables or Web Push code in Stage 1.
- Cost: reminders and follow-through are the product's core promise. Without reminders, students must remember to open the dashboard, and some will not. Pilot results will understate the product's value, and missed deadlines in the pilot cannot be blamed on the system's reminders alone. Treat this as a known limit of the Web phase when reading pilot metrics.
- The pilot metric "share of reminders considered annoying" cannot be measured in the Web phase; replaced by dashboard usage (PRD).
- New obligation: N07 must deliver F07 and F08 and re-check the platform facts above.

## Validation / Revisit

Revisit before the pilot ends if students say they miss deadlines because they forget to open the dashboard, or if week-2 retention is low and interviews point to missing reminders. The cheapest step back is the ICS download button (F08 without device guarantees).
