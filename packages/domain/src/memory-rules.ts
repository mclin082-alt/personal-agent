/**
 * Writing rules both writers of memory follow, the chat (`remember`) and the upkeep pass (ADR
 * 0048 amendment, Muse's review 2026-12-07). One text, so the two cannot drift apart.
 */

/** Muse P2: the sections, defined, with the order to decide in. */
export const MEMORY_SECTION_RULES = `(Quoted examples in these rules are made up: they are never this student's words, and never quoted back to them.)
Which section a line goes under, decided in this order; when a line could be two of them, take the first:
1. 决定: a choice the student made that changes what happens next ("以后…", "改成…", "先只…", "不再…", "决定…"), always with its reason when they gave one. "以后鸡胸改煎的了，因为水煮吃腻了" is 决定, not 近况 or 偏好; so is "增肌目标先只做到 120 斤，因为看着 130 没动力".
2. 偏好: a lasting way they like things done, or a taste, not tied to one choice ("提醒我的时候直接给方案", "不吃香菜").
3. 近况: their state now, which changes and ends ("这周感冒了", "考试周", "在北京出差到12月10日"); 没办完的事: waiting for something or still to do, with no fixed time.
4. 关于我 (USER.md): a stable fact about who they are (study, work, where they live, family).`;

/** Muse 1.2: a scoped rule keeps its range, start and end. */
export const MEMORY_SCOPE_RULE = `A rule or arrangement that holds only for a time or in some cases ("这周别推早报", "考试周内每天只推一条", "出差这几天…") keeps its scope: set scope to where or when it applies, including how it ends when that is not a day ("这周内", "考试周内，考完就不用了"), and until to its last day (YYYY-MM-DD) when it has one ("这周" ends on Sunday). The app writes both and the day it starts; after the last day the line is no longer current. Never write a scoped rule as a general one.`;

/** Muse 1.1: relations are the person's words, never inferred. */
export const MEMORY_RELATION_RULE = `关系 on a person or group page is only the student's own words for who they are ("我室友小王" → 关系 "室友"): no detail they did not say ("室友，同住" is wrong when they only said 室友), never a guess, never inferred. Anything else about the person goes under 近况, 偏好 or 其他.`;
