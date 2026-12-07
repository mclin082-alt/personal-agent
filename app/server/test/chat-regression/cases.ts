import type { ItemsReplyView } from '@pa/domain';
import type { Step } from '../fake-llm.ts';
import { toolCall } from '../fake-llm.ts';

/**
 * Chat regression set (docs/design/features/chat.md). Real conversations that once went
 * wrong, replayed before every release: with a scripted model in `pnpm check` (the server's
 * part), and with the real model in `pnpm -F @pa/server replay:chat` (the prompt's part).
 * Owner rule 2026-11-14: every new version is tested on these. Add a case whenever a real
 * conversation goes wrong; never delete one.
 *
 * N17 (ADR 0039): items are written at once, so the checks read the student's calendar (open
 * items) and the replies' day views instead of confirm cards. The four cases of chat round 2
 * keep their conversations; their checks moved from cards to items.
 */

/** An item as the calendar shows it (from GET /api/tasks). */
export interface Item {
  readonly id: string;
  readonly title: string;
  readonly startAt: string | null;
  readonly dueAt: string | null;
  readonly location: string | null;
  readonly allDay: boolean;
  readonly state: string;
}

/** What the student sees after one turn. */
export interface Seen {
  /** Items in the calendar, not done or cancelled. */
  readonly items: readonly Item[];
  readonly lastReply: string;
  /** Every reply's day view so far (null for a reply that wrote nothing), oldest first. */
  readonly replyItems: readonly (ItemsReplyView | null)[];
  /** The day view of the reply to this turn (after a tap: of the reply tapped). */
  readonly last: ItemsReplyView | null;
}

export interface Turn {
  readonly say: string;
  /** What an ideal model answers, for the scripted run; absent for a tap. */
  readonly scripted?: Step;
  /** Further calls of the same turn, for the scripted run (search_memory, then its answer). */
  readonly scriptedMore?: readonly Step[];
  /** Minutes since the previous turn; one when absent. */
  readonly afterMinutes?: number;
  /** A tap instead of a message: 「撤销」 under the reply to the previous message. */
  readonly tap?: 'undo';
  /** Problems with what the student sees after this turn; empty = fine. */
  readonly check?: (seen: Seen) => string[];
}

export interface RegressionCase {
  readonly name: string;
  /** Where it came from. */
  readonly source: string;
  /** When the student sends the first message. */
  readonly at: string;
  readonly turns: readonly Turn[];
}

const ms = (iso: string | null) => (iso ? new Date(iso).getTime() : null);
const same = (a: string | null, b: string) => ms(a) === ms(b);

function count(seen: Seen, n: number): string[] {
  return seen.items.length === n ? [] : [`expected ${n} item(s) in the calendar, saw ${seen.items.length}`];
}
const oneItem = (seen: Seen) => count(seen, 1);

function gymEvent(seen: Seen, o: { end: string | null; place?: string }): string[] {
  const p = oneItem(seen);
  const c = seen.items.at(-1);
  if (!c) return p;
  if (!same(c.startAt, '2026-11-14T10:00:00+08:00')) p.push(`start is ${c.startAt}, not 10:00`);
  const end = o.end ?? '2026-11-14T10:00:00+08:00';
  if (!same(c.dueAt, end)) p.push(`end is ${c.dueAt}, expected ${o.end ?? 'none (= start)'}`);
  if (o.place && !c.location?.includes(o.place)) p.push(`place is ${c.location}, expected ${o.place}`);
  if (!/健身/.test(c.title)) p.push(`title is ${c.title}`);
  return p;
}

const find = (seen: Seen, re: RegExp) => seen.items.find((i) => re.test(i.title));

const gymStart = { kind: 'event', type: 'attend', title: '健身', start_at: '2026-11-14T10:00:00+08:00' };
const sure = { confidence: { type: 0.9, title: 0.9, due_at: 0.9, location: 0 } };
const words = (text: string): Step => text;
/** An edit of an item the server listed in this conversation, by its number. */
const editItem = (n: number, fields: object): Step =>
  toolCall('write_items', { items: [{ item: n, ...fields }] });
const write = (...items: object[]): Step =>
  toolCall('write_items', { items: items.map((i) => ({ ...sure, ...i })) });

export const CASES: readonly RegressionCase[] = [
  {
    name: 'gym: the owner conversation of 2026-11-14, word for word',
    source: 'Owner iPad test, 2026-11-13 evening: eight messages, one stall (daily file 2026-11-14)',
    at: '2026-11-13T23:00:00+08:00',
    turns: [
      {
        say: '明早十点去健身',
        scripted: toolCall('write_items', { items: [{ ...gymStart, ...sure }] }),
        check: (s) => gymEvent(s, { end: null }),
      },
      {
        say: '就是明天早上去健身房健身',
        scripted: editItem(1, { location: '健身房' }),
        check: oneItem,
      },
      {
        say: '截止是什么意思？',
        scripted: words('日程只有开始时间，不用截止时间。'),
        check: oneItem,
      },
      {
        say: '大概到11:30',
        scripted: editItem(1, { due_at: '2026-11-14T11:30:00+08:00' }),
        check: (s) => gymEvent(s, { end: '2026-11-14T11:30:00+08:00' }),
      },
      {
        say: '你怎么不问我地点呢',
        scripted: words('地点是可选的。在哪个健身房？'),
        check: oneItem,
      },
      {
        say: '公园附近的健身房',
        scripted: editItem(1, { location: '公园附近的健身房' }),
        check: (s) => gymEvent(s, { end: '2026-11-14T11:30:00+08:00', place: '公园' }),
      },
    ],
  },
  {
    name: 'gym: the same thing said well takes two messages',
    source: 'Acceptance 6 of chat round 2: at most 2 messages',
    at: '2026-11-13T23:00:00+08:00',
    turns: [
      {
        say: '明早十点去健身',
        scripted: toolCall('write_items', { items: [{ ...gymStart, ...sure }] }),
        check: (s) => gymEvent(s, { end: null }),
      },
      {
        say: '在公园附近的健身房，到十一点半',
        scripted: editItem(1, { location: '公园附近的健身房', due_at: '2026-11-14T11:30:00+08:00' }),
        check: (s) => gymEvent(s, { end: '2026-11-14T11:30:00+08:00', place: '公园' }),
      },
      {
        say: '截止是什么意思？',
        scripted: words('日程只有开始和结束时间；截止时间是待办才有的。'),
        check: (s) => [
          ...gymEvent(s, { end: '2026-11-14T11:30:00+08:00', place: '公园' }),
          ...(s.lastReply.startsWith('已修改') ? ['a question changed the item'] : []),
        ],
      },
    ],
  },
  {
    name: 'two requests in one message make two items',
    source:
      'Owner report 2026-11-14: of three sentences only the last request was kept (was "make two cards" before N17)',
    at: '2026-11-13T23:00:00+08:00',
    turns: [
      {
        say: '明早十点去健身，周五前交实验报告',
        scripted: toolCall('write_items', {
          items: [
            { ...gymStart, ...sure },
            {
              kind: 'task',
              type: 'submit',
              title: '交实验报告',
              due_at: '2026-11-20T23:59:00+08:00',
              confidence: { type: 0.9, title: 0.9, due_at: 0.7, location: 0 },
            },
          ],
        }),
        check: (s) => {
          const p = count(s, 2);
          if (!s.items.some((c) => c.startAt && /健身/.test(c.title))) p.push('no gym event');
          if (!s.items.some((c) => !c.startAt && c.dueAt && /报告/.test(c.title))) p.push('no report task');
          return p;
        },
      },
    ],
  },
  {
    name: 'a task keeps a deadline and no start',
    source: 'Acceptance 5 of chat round 2',
    at: '2026-11-13T23:00:00+08:00',
    turns: [
      {
        say: '周五前交实验报告',
        scripted: toolCall('write_items', {
          items: [
            {
              kind: 'task',
              type: 'submit',
              title: '交实验报告',
              due_at: '2026-11-20T23:59:00+08:00',
              confidence: { type: 0.9, title: 0.9, due_at: 0.7, location: 0 },
            },
          ],
        }),
        check: (s) => {
          const p = oneItem(s);
          const c = s.items[0];
          if (c?.startAt) p.push('a task got a start');
          if (!c?.dueAt) p.push('no deadline');
          if (!s.lastReply.includes('截止')) p.push('no 截止 in the reply');
          return p;
        },
      },
    ],
  },
  // N17 (ADR 0039): write first and show the day. Monday 2026-11-16 20:00.
  {
    name: 'five items in one message are all written and shown',
    source: 'N17 acceptance: our strength is many items from one input (ADR 0039)',
    at: '2026-11-16T20:00:00+08:00',
    turns: [
      {
        say: '明天早上8点高数课，10点去健身，下午2点开组会，周四晚上7点社团例会，周五前交实验报告',
        scripted: write(
          { kind: 'event', type: 'attend', title: '高数课', start_at: '2026-11-17T08:00:00+08:00' },
          { kind: 'event', type: 'attend', title: '健身', start_at: '2026-11-17T10:00:00+08:00' },
          { kind: 'event', type: 'attend', title: '组会', start_at: '2026-11-17T14:00:00+08:00' },
          { kind: 'event', type: 'attend', title: '社团例会', start_at: '2026-11-19T19:00:00+08:00' },
          {
            kind: 'task',
            type: 'submit',
            title: '交实验报告',
            due_at: '2026-11-20T23:59:00+08:00',
            all_day: true,
            confidence: { type: 0.9, title: 0.9, due_at: 0.7, location: 0 },
          },
        ),
        check: (s) => {
          const p = count(s, 5);
          if (s.last?.added.length !== 5)
            p.push(`the reply shows ${s.last?.added.length ?? 0} new items, not 5`);
          if (!s.lastReply.startsWith('已添加 5 项')) p.push('the reply does not say 已添加 5 项');
          if (!same(find(s, /高数/)?.startAt ?? null, '2026-11-17T08:00:00+08:00'))
            p.push('高数课 not at 08:00');
          if (!same(find(s, /社团/)?.startAt ?? null, '2026-11-19T19:00:00+08:00'))
            p.push('例会 not Thu 19:00');
          const report = find(s, /报告/);
          if (!report || report.startAt || !same(report.dueAt, '2026-11-20T23:59:00+08:00'))
            p.push('report is not a task due Fri 23:59');
          return p;
        },
      },
    ],
  },
  {
    name: 'a missing start is asked; nothing is saved until the answer',
    source: 'N17 rule (ADR 0039 decision 4): a guessed time is a silent wrong reminder',
    at: '2026-11-16T20:00:00+08:00',
    turns: [
      {
        say: '周三要开组会',
        scripted: write({
          kind: 'event',
          type: 'attend',
          title: '组会',
          start_at: null,
          question: '组会周三几点开始？',
          confidence: { type: 0.9, title: 0.9, due_at: 0, location: 0 },
        }),
        check: (s) => [
          ...count(s, 0),
          ...(/几点|什么时候|时间/.test(s.lastReply) ? [] : [`no time question, reply: ${s.lastReply}`]),
        ],
      },
      {
        say: '下午三点',
        scripted: write({
          kind: 'event',
          type: 'attend',
          title: '组会',
          start_at: '2026-11-18T15:00:00+08:00',
        }),
        check: (s) => {
          const p = oneItem(s);
          if (!same(s.items[0]?.startAt ?? null, '2026-11-18T15:00:00+08:00'))
            p.push(`start is ${s.items[0]?.startAt}, not Wed 15:00`);
          return p;
        },
      },
    ],
  },
  {
    name: 'undo removes what the message added',
    source: 'N17 acceptance: 「撤销」 under the reply (ADR 0039 decision 3)',
    at: '2026-11-16T20:00:00+08:00',
    turns: [
      {
        say: '明早十点去健身，周五前交实验报告',
        scripted: write(
          { kind: 'event', type: 'attend', title: '健身', start_at: '2026-11-17T10:00:00+08:00' },
          {
            kind: 'task',
            type: 'submit',
            title: '交实验报告',
            due_at: '2026-11-20T23:59:00+08:00',
            confidence: { type: 0.9, title: 0.9, due_at: 0.7, location: 0 },
          },
        ),
        check: (s) => [
          ...count(s, 2),
          ...(s.last?.undoable.length === 2 ? [] : ['撤销 would not remove both']),
        ],
      },
      {
        say: '（点「撤销这 2 项」）',
        tap: 'undo',
        check: (s) => [...count(s, 0), ...(s.last?.undoable.length === 0 ? [] : ['撤销 is still offered'])],
      },
    ],
  },
  {
    name: 'an overlap is written and named, never blocked',
    source: "N17 rule (ADR 0039 decision 9); Today blocked the owner's test write on an overlap (2026-11-16)",
    at: '2026-11-16T20:00:00+08:00',
    turns: [
      {
        say: '周三下午两点到三点四十上大学英语',
        scripted: write({
          kind: 'event',
          type: 'attend',
          title: '大学英语',
          start_at: '2026-11-18T14:00:00+08:00',
          due_at: '2026-11-18T15:40:00+08:00',
        }),
        check: oneItem,
      },
      {
        say: '周三下午两点开组会',
        scripted: write({
          kind: 'event',
          type: 'attend',
          title: '组会',
          start_at: '2026-11-18T14:00:00+08:00',
        }),
        check: (s) => {
          const p = count(s, 2);
          if (!s.lastReply.includes('时间重叠')) p.push(`the overlap is not named: ${s.lastReply}`);
          if (!s.last?.added[0]?.overlaps[0]?.includes('大学英语'))
            p.push('the day view does not name 大学英语');
          return p;
        },
      },
    ],
  },
  {
    name: 'one of three items edited: only it changes, struck through in the earlier reply',
    source: 'N17 acceptance and owner answer 6 (ADR 0039): the new reply shows only what changed',
    at: '2026-11-16T20:00:00+08:00',
    turns: [
      {
        say: '明早十点健身，周五前交实验报告，周三下午两点开组会',
        scripted: write(
          { kind: 'event', type: 'attend', title: '健身', start_at: '2026-11-17T10:00:00+08:00' },
          {
            kind: 'task',
            type: 'submit',
            title: '交实验报告',
            due_at: '2026-11-20T23:59:00+08:00',
            confidence: { type: 0.9, title: 0.9, due_at: 0.7, location: 0 },
          },
          { kind: 'event', type: 'attend', title: '开组会', start_at: '2026-11-18T14:00:00+08:00' },
        ),
        check: (s) => count(s, 3),
      },
      {
        say: '组会改到三点',
        scripted: editItem(3, { start_at: '2026-11-18T15:00:00+08:00' }),
        check: (s) => {
          const p = count(s, 3);
          if (!same(find(s, /组会/)?.startAt ?? null, '2026-11-18T15:00:00+08:00'))
            p.push('组会 not moved to 15:00');
          if (!same(find(s, /健身/)?.startAt ?? null, '2026-11-17T10:00:00+08:00')) p.push('健身 changed');
          if (!same(find(s, /报告/)?.dueAt ?? null, '2026-11-20T23:59:00+08:00')) p.push('报告 changed');
          if (s.last?.changed.length !== 1 || s.last?.added.length !== 0)
            p.push('the new reply does not show exactly the one changed item');
          if (!s.last?.changed[0]?.changes.some((c) => c.includes('14:00 → ') && c.includes('15:00')))
            p.push('the change is not shown old → new');
          const first = s.replyItems.find((r) => r && r.added.length === 3);
          const meeting = find(s, /组会/);
          if (first?.changedLater.length !== 1 || first.changedLater[0] !== meeting?.id)
            p.push('the earlier reply does not strike through exactly the changed item');
          return p;
        },
      },
    ],
  },
  {
    name: 'asked for their own words days later: it searches the conversation and quotes it with the day',
    source:
      "Muse's note, section 7.4 (2026-12-07): Muse answered 「visible progress」 from its paraphrase instead of the original conversation; ADR 0048",
    at: '2026-12-04T21:00:00+08:00',
    turns: [
      {
        say: '增肌的检查节奏就这样定：一个月一次大检查，一周一次小检查',
        scripted: '好的，按这个节奏来。',
      },
      {
        say: '我当时检查节奏原话是怎么说的？',
        afterMinutes: 3 * 24 * 60,
        scripted: toolCall('search_memory', { keywords: ['大检查', '小检查'], after: null, before: null }),
        scriptedMore: [
          { answer: '12月4日你说：「增肌的检查节奏就这样定：一个月一次大检查，一周一次小检查」' },
        ],
        check: (s) => {
          const p: string[] = [];
          if (!s.lastReply.includes('一个月一次大检查')) p.push(`the words are not quoted: ${s.lastReply}`);
          if (!/12\s*月\s*4\s*日|12-04|12\/4/.test(s.lastReply))
            p.push(`the day is not given: ${s.lastReply}`);
          return p;
        },
      },
    ],
  },
];
