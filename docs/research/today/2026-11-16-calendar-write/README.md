# Today: how it writes to Apple Calendar and Reminders (owner's test, 2026-11-16)

> Language: English. Source: the owner's own test of Today on 2026-11-16 and Today's own description of its tools in that chat. One test on one account; calendar ids, item ids and the device name are left out on purpose.

**Conclusion: Today does not keep its own calendar. It writes into the user's Apple Calendar and Reminders through the user's Mac, with a preview step before every write and a read-back after it. The write works, but it depends on the Mac being on, and a time overlap blocks the write by default.**

## What was seen

| Fact | What it does not prove |
| --- | --- |
| Writes go through EventKit on the user's Mac, not from the cloud to iCloud. Mac off, or Today not in front: nothing is written | How often this fails for real users (their group reports failures, see the Feishu table "Feedback & Competitors") |
| Two tools: `calendar.events.create` and `reminders.create`. They mirror Apple's two objects, event and reminder | |
| **Two steps for every write.** First call with `dryRun=true`: nothing saved, a fingerprint comes back. Second call: the same arguments plus that fingerprint. Changed arguments or an old fingerprint → preview again | Why they chose it; our reading: the write lands in the user's real calendar, where Today has no undo of its own |
| **Read-back.** After the write it lists the day again and compares title, times and calendar before saying "done"; the tool's own "committed" is not trusted | |
| **Overlap blocks by default.** `conflictPolicy=returnConflicts` returned "needs confirmation" and saved nothing, because a block 「工作」 13:30–18:00 was already there. It passed only after switching to `allow` and previewing again. All-day markers from read-only calendars (holidays, solar terms) also count as conflicts | |
| **The container is named by id, not by name.** Two lists were both called "Reminders"; the name was refused | |
| Read-only fields (id, status, sequence, organizer, attendees) are refused in a write | |

## Fields

| | Event | Reminder |
| --- | --- | --- |
| Required | title; start and end; time zone name; calendar | title only (list defaults) |
| Time forms | timed (local time with a numeric offset, e.g. `2026-11-17T15:00:00+08:00`; a bare `Z` or no offset is refused) · wall time + zone · all-day (dates; the end date is not included) | date and time with offset · date only · date + time + zone |
| Optional | place, notes, URL, availability, repeat (RRULE), up to 20 alerts (minutes before, a fixed time, or a place) | notes, URL, place, priority, remind-me time or alerts, start, repeat |

## What we take and what we leave

Used in [items](../../../design/features/items.md) and [ADR 0039](../../../decisions/0039-write-first-and-show-the-day.md).

| Today does | We |
| --- | --- |
| Mirror Apple's event and reminder | **Take**: our 日程 and 待办 follow the same two shapes |
| Read back before saying "done" | **Take**: the reply is drawn from the saved rows |
| Time always with zone; three time forms | **Take**: the server adds the zone; timed, all-day, date only |
| Name things by id | **Take**: an edit names the item by the number the server showed |
| Refuse read-only fields | **Have it**: state is never in the tool's arguments |
| Preview + fingerprint before every write | **Leave**: we own the store, so undo is cheap; a preview is the confirm card again |
| Block on overlap | **Leave**: write, show the overlap, say it in one line |
| Store in Apple Calendar on the user's device | **Not yet**: ours lives on our server (always on); Apple Calendar is a later export |
