import {
  alertWord,
  buildProposalDraft,
  extractionSchema,
  matchItem,
  planEdit,
  stated,
  statedDefault,
  type TaskView,
  type WriteItem,
  type WriteItemsArgs,
} from '@pa/domain';
import type { UserScope } from '../../platform/scope.ts';
import type { Inbox } from '../inbox/index.ts';
import type { Reminders } from '../reminders/index.ts';
import type { Tasks } from '../tasks/index.ts';
import { proposalReply } from './replies.ts';

/**
 * The one write tool (ADR 0035 round 2, docs/design/notifications.md): creates or edits the
 * student's items, one or many; when to notify is an ordinary field of each item.
 *
 * - A new item becomes a card the student confirms (unchanged rule; one card per message).
 * - An edit the student asked for is applied at once, under their own scope, through the task
 *   service (dedup and state rules apply; no state field is accepted), and the reply lists
 *   every change old → new so a wrong one is seen at once.
 * - A new default changes new items only, like Apple Calendar.
 */
export interface WriteItemsDeps {
  readonly tasks: Pick<Tasks, 'list' | 'edit' | 'createProposal'>;
  readonly inbox: Pick<Inbox, 'reply'>;
  readonly reminders?: Pick<Reminders, 'setSettings' | 'hasDevice'> | null;
}

export interface WriteItemsResult {
  /** Something was shown to the student (a card or the reply). */
  readonly shown: boolean;
  /** A new item was asked for but the message held no task. */
  readonly notTask: boolean;
  /** A card for a new item was shown. */
  readonly card: boolean;
  /** For the agent: what happened, in English. */
  readonly summary: string;
}

const NO_DEVICE_NOTE = '这台设备还没开启提醒：在 设置 → 提醒 里打开。';
export const MORE_NEW_ITEMS_REPLY = '一条消息只能先建一项。其他事项请分开发给我。';

/** A new item as the extraction the task card is built from; missing scores count as unsure. */
function extractionOf(item: WriteItem) {
  const c = item.confidence ?? {};
  const has = (v: unknown) => (v ? 0.9 : 0);
  return extractionSchema.safeParse({
    is_task: true,
    answers_previous: false,
    type: item.type ?? null,
    title: item.title ?? null,
    due_at: item.due_at ?? null,
    start_at: item.start_at ?? null,
    location: item.location ?? null,
    requirements: item.requirements ?? null,
    confidence: {
      type: c.type ?? has(item.type),
      title: c.title ?? has(item.title),
      due_at: c.due_at ?? has(item.due_at),
      location: c.location ?? has(item.location),
    },
    question: item.question ?? null,
  });
}

function fieldsOfView(t: TaskView) {
  return {
    type: t.type,
    title: t.title,
    dueAt: t.dueAt,
    startAt: t.startAt,
    location: t.location,
    requirements: t.requirements,
    alertMinutes: t.alertMinutes,
  };
}

export async function applyWriteItems(
  d: WriteItemsDeps,
  scope: UserScope,
  args: WriteItemsArgs,
  ctx: { readonly messageId: string | null; readonly messageTime: Date; readonly cardShown: boolean },
): Promise<WriteItemsResult> {
  const lines: string[] = [];
  const notes: string[] = [];
  let changedTiming = false;
  let card = false;
  let notTask = false;

  // The default first, so a new item in the same message already gets it.
  const def = statedDefault(args);
  if (def !== undefined) {
    if (d.reminders) {
      await d.reminders.setSettings(scope, { defaultAlertMinutes: def });
      lines.push(`好，以后新事项默认${alertWord(def)}${def === null ? '' : '提醒'}。已有的事项不变。`);
      changedTiming = true;
    } else {
      lines.push('提醒功能还没开启，默认提醒时间没有改。');
    }
  }

  const edits = args.items.filter((i) => i.match);
  if (edits.length > 0) {
    // Only items still ahead or open can be edited; done and cancelled ones are left alone.
    const open = await d.tasks.list(scope, true);
    for (const item of edits) {
      const kw = item.match as string;
      const m = matchItem(kw, open);
      if (m.kind === 'none') {
        lines.push(`没有找到和「${kw}」有关的待办。`);
        continue;
      }
      if (m.kind === 'many') {
        const names = m.items
          .slice(0, 5)
          .map((t) => `「${t.title}」`)
          .join('、');
        lines.push(`有几项都和「${kw}」有关：${names}。是哪一项？`);
        continue;
      }
      const plan = planEdit(fieldsOfView(m.item), item);
      if (plan.kind === 'unchanged') {
        lines.push(`「${m.item.title}」已经是这样了，没有改。`);
        continue;
      }
      if (plan.kind === 'invalid') {
        lines.push(`「${m.item.title}」的时间不对（开始要早于结束），没有改。`);
        continue;
      }
      const r = await d.tasks.edit(scope, m.item.id, plan.fields);
      if (!r.ok) {
        lines.push(
          r.error === 'duplicate_task'
            ? `「${m.item.title}」改完会和另一项重复，没有改。`
            : `没能改「${m.item.title}」，请在任务里手动改。`,
        );
        continue;
      }
      lines.push(`已修改「${r.value.title}」：${plan.changes.join('；')}。`);
      if (plan.changes.some((c) => c.startsWith('提醒'))) changedTiming = true;
    }
  }

  const fresh = args.items.filter((i) => !i.match);
  const first = fresh[0];
  if (first) {
    if (ctx.cardShown || !ctx.messageId) {
      notes.push(MORE_NEW_ITEMS_REPLY);
    } else {
      const x = extractionOf(first);
      const draft = x.success ? buildProposalDraft(x.data, ctx.messageTime) : { kind: 'not_task' as const };
      if (draft.kind === 'not_task') {
        notTask = true;
      } else {
        const alert = stated(first);
        const proposal = await d.tasks.createProposal(scope, {
          messageId: ctx.messageId,
          draft: alert === undefined ? draft : { ...draft, fields: { ...draft.fields, alertMinutes: alert } },
          supersedes: null,
        });
        await d.inbox.reply(scope, proposalReply(proposal), proposal.id);
        card = true;
      }
      if (fresh.length > 1) notes.push(MORE_NEW_ITEMS_REPLY);
    }
  }

  if (changedTiming && d.reminders && !(await d.reminders.hasDevice(scope))) notes.push(NO_DEVICE_NOTE);
  const text = [...lines, ...notes].join('\n');
  if (text) await d.inbox.reply(scope, text, null);

  const summary = [
    card ? 'A card for the new item is shown to the student, who confirms or edits it there.' : '',
    lines.length ? 'The reply listing the changes is shown to the student.' : '',
    notTask ? 'The new item has no task in it.' : '',
    'Do not repeat what was shown.',
  ]
    .filter(Boolean)
    .join(' ');
  return { shown: card || text.length > 0, notTask, card, summary };
}
