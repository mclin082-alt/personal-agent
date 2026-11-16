import { formatShanghai, hasNoEnd } from '@pa/domain';

// Student-facing reply texts (product text, Chinese).

/**
 * One item as the reply text lists it (N17; WeChat and the model's view of the conversation).
 * Event: `日程「健身」11月17日 周二 10:00–11:00`, or `… 全天`. Task: `待办「交报告」截止 …`; a
 * date without a time shows 23:59 and 「可改」. The word 截止 is never used for an event.
 */
export function itemLine(t: {
  title: string;
  startAt: string | null;
  dueAt: string | null;
  allDay: boolean;
}): string {
  if (t.startAt && t.dueAt) {
    const start = formatShanghai(new Date(t.startAt));
    if (t.allDay) return `日程「${t.title}」${start.slice(0, -6)} 全天`;
    const end = hasNoEnd(t) ? '' : `–${formatShanghai(new Date(t.dueAt)).slice(-5)}`;
    return `日程「${t.title}」${start}${end}`;
  }
  if (!t.dueAt) return `待办「${t.title}」`;
  return `待办「${t.title}」截止 ${formatShanghai(new Date(t.dueAt))}${t.allDay ? '（可改）' : ''}`;
}

export const GOAL_UNUSABLE_REPLY = '我没能把这个目标拆成具体安排。可以告诉我每周哪几天、几点方便做吗？';
export const NOT_TASK_REPLY = '这条消息里没有找到需要处理的事务。如有需要，可以手动添加任务。';
export const FAILED_REPLY = '我没能理解这条消息。请补充细节再发一次，或手动添加任务。';
export const UNAVAILABLE_REPLY = '自动识别暂时不可用。消息已保存，你可以手动添加任务，稍后再重新识别。';
export const BUDGET_REPLY = '自动识别本月额度已满，暂停使用。消息已保存，你可以手动添加任务。';

export function limitReply(limit: 'daily' | 'weekly', max: number, resetsAt: Date): string {
  const what = limit === 'daily' ? `今天的自动识别次数（${max} 条）` : `本周的自动识别次数（${max} 条）`;
  // The last sentence points to reset cards (ADR 0030): the group is where the owner hands them out.
  return `${what}已用完，${formatShanghai(resetsAt)} 恢复。消息已保存，你可以手动添加任务，或恢复后重新识别。想马上继续用，可以在小红书群里领一张重置卡。`;
}

export function skippedPagesNote(skipped: number): string {
  return `（扫描版 PDF 还有 ${skipped} 页没有读取：每条消息最多识别 4 张图片或扫描页。）`;
}

/** Agent runs (ADR 0028): the run hit one of its caps before it could answer. */
export const AGENT_STOPPED_REPLY = '这件事的步骤比较多，我先停在这里。可以拆成几条再发给我。';
