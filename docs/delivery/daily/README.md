# Daily files

> Language: English, plain wording.

One file per working day, `YYYY-MM-DD.md`. Each file holds three things that belong together:

1. **Plan**: not here any more. Since 2026-11-12 (owner decision) the day's plan lives only on the owner's Feishu daily page; files up to 2026-11-13 still have one.
2. **Timeline**: what actually happened, in time order. Append only. Written in plain words for the owner. Under it, a generated table of the day's commits.
3. **Review**: what was done by topic, whether it was right, tomorrow, rules and open questions (see below).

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

## End-of-day review

The owner asks "今天干了啥" most days, and liked the layout used on 2026-12-09. Use it every time, in chat and in the Review:

1. **What was done, by topic.** The first sentence says where the time went. Then topics, the one that took most time first; under each, a few short lines: what was done, what was decided, what the owner corrected. Leave out how it was done. Sources: the day's Timeline, git, and anything the owner pastes from Muse or other chats. Personal items (body, training, study) stay out of the repo.
2. **Was it right.** Measured against the month card and the three week lines at the top of the week's Daily page in Feishu (`feishu.py plan`; there are no week pages from 12-14), not a feeling: the numbers against the targets, time spent on what those lines rule out, and what was right.
3. **Tomorrow.** The same layout: topics, one line per task, with names (which companies, which page), so nothing is left to decide in the morning.
4. **Rules and open questions.** Working rules that came up, with their status (decided, or Claude's suggestion) and where they belong; questions for the owner.

Where it goes: in chat, in Chinese. The full Review goes in the week's Feishu Daily page (调度室), in Chinese, under the day's heading: a 补充 block (what was done, by topic, Muse's side included), then Review; the next day's Plan goes on top of the page in the same layout. Working rules go into the month card next to the line they belong to. The repo file's Review is the short English version, without personal items.

## Rules for the agent

The rules live in [AGENTS.md](../../../AGENTS.md#daily-file); this is only a pointer.

## Not enabled

A nightly scheduled task that writes the commit table and a Review draft without a session was proposed but not turned on. It would write to the repository unattended, so it needs the owner's explicit yes.
