/**
 * Writing rules both writers of memory follow, the chat (`remember`) and the upkeep pass (ADR
 * 0048 amendment, Muse's review 2026-12-07). One text, so the two cannot drift apart.
 */

/**
 * Where a line goes and how it is written (ADR 0049, ADR 0050, after Muse's MEMORY.md): the
 * day's note or MEMORY.md, the three sections, one line per topic.
 */
export const MEMORY_SECTION_RULES = `(Quoted examples in these rules are made up: they are never this student's words, and never quoted back to them.)
First ask: will it still hold next week?
- No, only today or these days (what they did or ate today, how they feel today, a step of a task done, a passing mood, "刚交了实验报告", "今天头疼没去上课"): file daily, today's note. No section.
- Yes: MEMORY.md, or USER.md for who they are. A state with an end later than tomorrow ("这周感冒了", "在北京出差到12月10日") is a 事实 line with its scope and last day, not a note.
MEMORY.md has three sections; decide in this order, and when a line could be two of them, take the first:
1. 偏好: a lasting way they want things done, or a taste ("提醒我的时候直接给方案", "不吃香菜"), with its scope when it has one.
2. 承诺: something you, the assistant, agreed to keep doing for them, with its rhythm and its end ("每周日晚上提醒我选下周去哪玩，到期末为止"). Their own to-do is not a 承诺.
3. 事实: everything else that should still hold next time: what is going on in their life and the things in hand, decisions they made (always with their reason: "复试只报一所了，因为另一所不招调剂"), what is still pending or waited for.
关于我 (USER.md): a stable fact about who they are (study, work, where they live, family).
How a MEMORY.md line is written: one topic per line, opening with the topic: "考研复试：初试过线了，在等复试名单；只报一所，因为另一所不招调剂". Before adding, look for the topic's line: when there is one, set replace to it and add the whole merged line, so the topic stays one line that says where it stands now; add a new line only for a new topic. Say plainly how far a thing got (已订 / 已交 / 在等回复 / 还没定): a plan is not a done fact. Keep the reason with a decision. Long material is a pointer ("全文在资料库：复试准备"), not a copy. Never a transcript, a log or today's detail: that is the note.`;

/** Muse 1.2: a scoped rule keeps its range, start and end. */
export const MEMORY_SCOPE_RULE = `A rule or arrangement that holds only for a time or in some cases ("这周别推早报", "考试周内每天只推一条", "出差这几天…") keeps its scope: set scope to where or when it applies, including how it ends when that is not a day ("这周内", "考试周内，考完就不用了"), and until to its last day (YYYY-MM-DD) when it has one ("这周" ends on Sunday). The app writes both and the day it starts; after the last day the line is no longer current. Never write a scoped rule as a general one.`;

/** Muse 1.1: relations are the person's words, never inferred. */
export const MEMORY_RELATION_RULE = `关系 on a person or group page is only the student's own words for who they are ("我室友小王" → 关系 "室友"): no detail they did not say ("室友，同住" is wrong when they only said 室友), never a guess, never inferred. Anything else about the person goes under 近况, 偏好 or 其他 on their page.`;
