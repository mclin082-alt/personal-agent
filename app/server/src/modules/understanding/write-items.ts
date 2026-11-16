import {
  alertWord,
  buildProposalDraft,
  extractionSchema,
  type ItemReport,
  isEdit,
  MAX_WRITE_ITEMS,
  matchItem,
  overlapLine,
  planEdit,
  stated,
  statedDefault,
  statedRepeat,
  type TaskFields,
  type TaskView,
  type WriteItem,
  type WriteItemsArgs,
} from '@pa/domain';
import type { UserScope } from '../../platform/scope.ts';
import type { Inbox } from '../inbox/index.ts';
import type { Reminders } from '../reminders/index.ts';
import { snapOf, type Tasks } from '../tasks/index.ts';
import { itemLine } from './replies.ts';

/**
 * The chat's one write tool (ADR 0039, docs/design/agent/tools.md). The assistant is a second
 * pair of hands on the form: it saves through the same door (`tasks.saveNew` / `saveEdit`), with
 * the same field rules, and the history row names the chat message.
 *
 * - A new item that has its required time (event: start; task: deadline) is saved at once.
 * - A missing or unsure required time gets one question; nothing is saved for that item.
 * - An edit the student asked for is applied at once and listed old → new.
 * - The reply carries an item report; the web draws the days from the saved rows.
 * - The model can never mark done, cancel or delete: there is no field for it.
 */
export interface WriteItemsDeps {
  readonly tasks: Pick<Tasks, 'list' | 'saveNew' | 'saveEdit'>;
  readonly inbox: Pick<Inbox, 'reply'>;
  readonly reminders?: Pick<Reminders, 'setSettings' | 'hasDevice'> | null;
}

export interface WriteItemsResult {
  /** Something was shown to the student. */
  readonly shown: boolean;
  /** A new item was asked for but the message held no task. */
  readonly notTask: boolean;
  /** Items were written (added or changed). */
  readonly written: boolean;
  /** For the agent: what happened, in English. */
  readonly summary: string;
}

/** An item the server listed for the model in this conversation, by its number (N17). */
export interface NumberedItem {
  readonly n: number;
  readonly task: TaskView;
}

const NO_DEVICE_NOTE = '这台设备还没开启提醒：在 设置 → 提醒 里打开。';

function fieldsOfView(t: TaskView) {
  return {
    type: t.type,
    title: t.title,
    dueAt: t.dueAt,
    startAt: t.startAt,
    location: t.location,
    requirements: t.requirements,
    alertMinutes: t.alertMinutes,
    alertMinutes2: t.alertMinutes2,
    allDay: t.allDay,
  };
}

/** A new item as the extraction the field rules are built from; missing scores count as unsure. */
function extractionOf(item: WriteItem) {
  const c = item.confidence ?? {};
  const has = (v: unknown) => (v ? 0.9 : 0);
  return extractionSchema.safeParse({
    is_task: true,
    answers_previous: false,
    kind: item.kind ?? null,
    type: item.type ?? null,
    title: item.title ?? null,
    due_at: item.due_at ?? null,
    start_at: item.start_at ?? null,
    location: item.location ?? null,
    requirements: item.requirements ?? null,
    confidence: {
      type: c.type ?? has(item.type),
      title: c.title ?? has(item.title),
      due_at: c.due_at ?? has(item.due_at ?? item.start_at),
      location: c.location ?? has(item.location),
    },
    question: item.question ?? null,
  });
}

type NewPlan =
  | { readonly kind: 'write'; readonly fields: TaskFields }
  | { readonly kind: 'ask'; readonly question: string }
  | { readonly kind: 'none' };

/**
 * The field rules for a new item from chat (one door, ADR 0039). Asked only for what the kind
 * needs: an event's start, a task's deadline (or the title, if there is none).
 */
export function planNew(item: WriteItem, at: Date): NewPlan {
  const x = extractionOf(item);
  if (!x.success) return { kind: 'none' };
  const draft = buildProposalDraft(x.data, at);
  if (draft.kind === 'not_task') return { kind: 'none' };
  const f = draft.fields;
  const event = (item.kind ?? (f.startAt ? 'event' : 'task')) === 'event';
  const named = item.title ? `「${item.title}」` : '';
  const timeUnsure = !f.dueAt || draft.confidence.due_at < 0.6;
  if (!item.title) return { kind: 'ask', question: draft.question ?? '这件事具体是什么？' };
  if (timeUnsure) {
    const q = draft.question && draft.question !== '这是要提交、参加还是领取？' ? draft.question : null;
    if (q && item.title && q.includes(item.title)) return { kind: 'ask', question: q };
    return { kind: 'ask', question: `${named}${q ?? (event ? '什么时候开始？' : '截止时间是什么时候？')}` };
  }
  const alert = stated(item);
  return {
    kind: 'write',
    fields: {
      ...f,
      // The type is no longer asked (it is not on the form): it follows the kind if unsaid.
      type: item.type ?? (event ? 'attend' : 'submit'),
      allDay: item.all_day ?? false,
      ...(alert !== undefined ? { alertMinutes: alert } : {}),
      ...(item.alert_minutes_2 != null ? { alertMinutes2: item.alert_minutes_2 } : {}),
    },
  };
}

export async function applyWriteItems(
  d: WriteItemsDeps,
  scope: UserScope,
  args: WriteItemsArgs,
  ctx: {
    /** The student's message; required to write new items (undo and history point at it). */
    readonly messageId: string | null;
    readonly messageTime: Date;
    /** Items listed for the model in this conversation, by number. */
    readonly items?: readonly NumberedItem[];
  },
): Promise<WriteItemsResult> {
  const lines: string[] = [];
  const notes: string[] = [];
  const report: ItemReport = { messageId: ctx.messageId ?? '', added: [], changed: [], notes: [] };
  let changedTiming = false;
  let notTask = false;

  // The default first, so a new item in the same message already gets it.
  const def = statedDefault(args);
  if (def !== undefined) {
    if (d.reminders) {
      await d.reminders.setSettings(scope, { defaultAlertMinutes: def });
      notes.push(`好，以后新事项默认${alertWord(def)}${def === null ? '' : '提醒'}。已有的事项不变。`);
      changedTiming = true;
    } else {
      notes.push('提醒功能还没开启，默认提醒时间没有改。');
    }
  }

  const source = ctx.messageId ? ({ kind: 'chat', messageId: ctx.messageId } as const) : null;
  const addedViews: TaskView[] = [];

  // Edits: by the number the server showed, else by a title keyword; two matches get a question.
  const edits = args.items.filter(isEdit);
  if (edits.length > 0) {
    const open = await d.tasks.list(scope, true);
    for (const item of edits) {
      let target: TaskView | null = null;
      if (item.item != null) {
        const listed = ctx.items?.find((x) => x.n === item.item)?.task;
        target = listed ? (open.find((t) => t.id === listed.id) ?? null) : null;
        if (!target && !item.match) {
          notes.push('那一项已经完成或删除了，没有改。');
          continue;
        }
      }
      if (!target) {
        const kw = item.match as string;
        const m = matchItem(kw, open);
        if (m.kind === 'none') {
          notes.push(`没有找到和「${kw}」有关的事项。`);
          continue;
        }
        if (m.kind === 'many') {
          const names = m.items
            .slice(0, 5)
            .map((t) => `「${t.title}」`)
            .join('、');
          notes.push(`有几项都和「${kw}」有关：${names}。是哪一项？`);
          continue;
        }
        target = m.item;
      }
      const plan = planEdit(fieldsOfView(target), item);
      if (plan.kind === 'unchanged') {
        notes.push(`「${target.title}」已经是这样了，没有改。`);
        continue;
      }
      if (plan.kind === 'invalid' || !source) {
        notes.push(`「${target.title}」的时间不对（结束要晚于开始），没有改。`);
        continue;
      }
      const r = await d.tasks.saveEdit(scope, target.id, plan.fields, source);
      if (!r.ok) {
        notes.push(
          r.error === 'duplicate_task'
            ? `「${target.title}」改完会和另一项重复，没有改。`
            : `没能改「${target.title}」，请在日历里点开它手动改。`,
        );
        continue;
      }
      if (r.value.changes.length === 0) continue;
      report.changed.push({
        id: r.value.task.id,
        before: snapOf(r.value.before),
        after: snapOf(r.value.task),
        changes: [...r.value.changes],
      });
      lines.push(`已修改「${r.value.task.title}」：${r.value.changes.join('；')}。`);
      if (r.value.changes.some((c) => c.includes('提醒'))) changedTiming = true;
    }
  }

  // New items: written at once when the required time is known (ADR 0039).
  const fresh = args.items.filter((i) => !isEdit(i)).slice(0, MAX_WRITE_ITEMS);
  let wanted = 0;
  for (const item of fresh) {
    const plan = planNew(item, ctx.messageTime);
    if (plan.kind === 'none') continue;
    wanted++;
    if (plan.kind === 'ask') {
      notes.push(plan.question);
      continue;
    }
    const repeat = statedRepeat(item);
    if (repeat === 'needs_until') {
      notes.push(`「${plan.fields.title}」要重复到哪天为止？`);
      continue;
    }
    if (!source) continue;
    const r = await d.tasks.saveNew(scope, {
      fields: plan.fields,
      repeat,
      source,
      onDuplicate: 'update',
    });
    if (!r.ok) {
      notes.push(
        r.error === 'duplicate_task'
          ? `「${plan.fields.title}」已经在日历里了。`
          : `「${plan.fields.title}」的时间不对，没有保存。`,
      );
      continue;
    }
    const v = r.value;
    if (v.kind === 'unchanged') {
      notes.push(`「${v.task.title}」已经在日历里了。`);
    } else if (v.kind === 'updated') {
      report.changed.push({
        id: v.task.id,
        before: snapOf(v.before),
        after: snapOf(v.task),
        changes: v.changes,
      });
      lines.push(`「${v.task.title}」已经在日历里，已更新：${v.changes.join('；')}。`);
    } else {
      v.tasks.forEach((t, i) => {
        addedViews.push(t);
        const overlaps = v.overlaps[i] ?? [];
        report.added.push({
          id: t.id,
          snap: snapOf(t),
          overlaps: overlaps.length ? [overlapLine(overlaps)] : [],
        });
      });
      changedTiming = true;
    }
  }
  if (wanted === 0 && fresh.length > 0 && report.changed.length === 0) notTask = true;

  // Text: the heading and every item, for WeChat and for the model's view of the conversation.
  const text: string[] = [];
  if (report.added.length > 0) {
    text.push(`已添加 ${report.added.length} 项：`);
    report.added.forEach((a, i) => {
      const t = addedViews[i];
      const alert = t ? `，提醒：${alertWord(t.alertMinutes)}` : '';
      text.push(`· ${itemLine(a.snap)}${alert}${a.overlaps.length ? `（${a.overlaps.join('；')}）` : ''}`);
    });
  }
  text.push(...lines);
  if (changedTiming && d.reminders && !(await d.reminders.hasDevice(scope))) notes.push(NO_DEVICE_NOTE);
  text.push(...notes);
  const written = report.added.length + report.changed.length > 0;
  const body = text.join('\n');
  if (body) {
    await d.inbox.reply(scope, body, null, null, written && ctx.messageId ? { ...report, notes } : null);
  }

  const summary = [
    report.added.length
      ? `${report.added.length} new item(s) were saved and shown to the student by day.`
      : '',
    report.changed.length ? `${report.changed.length} item(s) were changed; the changes are listed.` : '',
    notes.length ? 'A question or note was shown to the student.' : '',
    notTask ? 'The new item has no task in it.' : '',
    'Do not repeat what was shown.',
  ]
    .filter(Boolean)
    .join(' ');
  return { shown: body.length > 0, notTask, written, summary };
}
