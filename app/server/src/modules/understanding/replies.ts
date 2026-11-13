import { alertWord, formatShanghai, type ProposalView, type TaskType } from '@pa/domain';

/** Student-facing reply texts (product text, Chinese). */
const TYPE_LABEL: Record<TaskType, string> = {
  submit: '提交',
  attend: '参加',
  collect: '领取',
  other: '事项',
};

/** `11月10日 周二 14:00–14:30` for an appointment, else the deadline. */
function when(f: { dueAt: string | null; startAt: string | null }): string {
  if (!f.dueAt) return '截止时间未知';
  if (!f.startAt) return `截止 ${formatShanghai(new Date(f.dueAt))}`;
  return `时间 ${formatShanghai(new Date(f.startAt))}–${formatShanghai(new Date(f.dueAt)).slice(-5)}`;
}

export function proposalReply(p: ProposalView): string {
  const f = p.fields;
  const parts = [`${TYPE_LABEL[f.type]}「${f.title}」`];
  parts.push(when(f));
  if (f.location) parts.push(`地点 ${f.location}`);
  if (f.requirements) parts.push(`要求：${f.requirements}`);
  // When to notify is an ordinary field: shown so the student sees it before confirming.
  if (f.alertMinutes !== undefined && (f.dueAt || f.startAt))
    parts.push(`提醒：${alertWord(f.alertMinutes)}`);
  const summary = parts.join('，');
  if (p.status === 'duplicate') return `这个任务已经在列表里了：${summary}。`;
  const lead = p.targetTaskId ? '这看起来是对已有任务的更新：' : '我理解为：';
  const ask =
    p.needsInfo && p.question ? `${p.question}（可以直接回复，或修改后确认）` : '确认后加入任务列表。';
  return `${lead}${summary}。${ask}`;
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
