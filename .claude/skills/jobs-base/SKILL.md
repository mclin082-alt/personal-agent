---
name: jobs-base
description: 岗位表 — how to read and update the owner's table of job applications in Feishu. Use when the owner says a job was sent, answered, tested, interviewed, offered or closed, asks to add or judge a job, or asks where the applications stand. Not for interview preparation, resume writing, or a talk about direction.
---

# 岗位表: one row per job, from start to end

The one place where applications are tracked: https://jcn6q1v5652h.feishu.cn/wiki/RCwNwrHhCihfJTk1GDmcSP1KnJD?table=tblFL823rTbJ2Z1V&view=vewOW2k9SB (owner, 2026-12-22)

This repo is public: keep pay, names of people and personal details out of this file.

## Read

- `python3 .claude/skills/chendian/feishu.py jobs`: the open jobs, one short line each. Enough for "where do things stand".
- `feishu.py jobs <words>`: every field of the matching rows, ended ones included, with the record id. Use it for one job, never to load the table.
- Open means 状态 is not 结束, 我们不要 or 观察. The command filters on 状态 itself; do not count from a view, whose filter the owner may change.

## Update

- When the owner reports a change to a job, update that row (状态, 下一步, 下一步日期, and the date fields 投递日期, 简历送达日期, 笔试面试日期) without asking again, and say what changed. Anything else in the base needs a go.
- 状态 says whose turn it is. The owner acts: 想投, 准备笔试 / 面试. The other side acts: 等回复 (sent, or the resume is with them), 等结果 (test or interview done). Then 结束 (the other side ended it: refused, no reply, post gone), 我们不要 (we said no) or 观察. When a test or interview is done, move the row to 等结果.
- A job gets a row, with its link, once the owner decides to send; scan results stay in the scan doc.
- Every open row has a next step that starts with a verb and a date that is not past. Follow up once 3 days after sending; after 7 days without a reply, propose 结束 (结束原因: 没回音).
- The owner opens only the 进行中 view, so keep it right. 观察, 结束 and 我们不要 are meant to be hidden there; 结束 and 我们不要 both show in the 已结束 view.

## Judge

When a job is judged, write the verdict in 判断 (非常对 / 对 / 入门 / 不对) and the reasons in 分析: what is evaluated, the daily work, who sets the standard, weak points, what to ask. Do it for the ones we refuse too: good and bad cases are both kept (owner, 2026-12-23).

## Numbers

The week page's progress table holds only numbers, counted from the three date fields; 投递日期 is the first-contact date for jobs that came to the owner.
