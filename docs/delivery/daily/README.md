# Daily files

> Language: English, plain wording.

One file per working day, `YYYY-MM-DD.md`. Each file holds three things that belong together:

1. **Plan**: not here any more. Since 2026-11-12 (owner decision) the day's plan lives only on the owner's Feishu daily page; files up to 2026-11-13 still have one.
2. **Timeline**: what actually happened, in time order. Append only. Written in plain words for the owner. Under it, a generated table of the day's commits.
3. **Review**: planned vs actual, what moved, what surprised us.

## Where each kind of information lives

| Information | Lives in | Changes how |
| --- | --- | --- |
| Direction, task status (N, S), carried-over items | [implementation-plan.md](../implementation-plan.md) | Edited when status changes |
| This day's plan | Owner's Feishu daily page | Owner's |
| This day's timeline, review | `daily/YYYY-MM-DD.md` | Timeline append-only; closed after the Review |
| One-paragraph digest per day, with a link | [status-log.md](../status-log.md) | Appended once per day |
| Why a route was chosen | `../../decisions/` (ADR) | New ADR supersedes the old |

## Day boundary and time zone

Asia/Shanghai, day runs 04:00 to 04:00, so work after midnight belongs to the evening it started. Change the zone with `DAILY_LOG_TZ`.

## The generated commit table

```bash
pnpm log:day                    # print today's commits
pnpm log:day 2026-11-04 --write # write them into that day's file (creates the file from _template.md if missing)
```

It reads git only (all local and remote branches, merge commits left out). It cannot see chat discussions, rejected options or decisions that were not committed. Those go into the Timeline by hand, at the moment they happen.

## Rules for the agent

The rules live in [AGENTS.md](../../../AGENTS.md#daily-file); this is only a pointer.

## Not enabled

A nightly scheduled task that writes the commit table and a Review draft without a session was proposed but not turned on. It would write to the repository unattended, so it needs the owner's explicit yes.
