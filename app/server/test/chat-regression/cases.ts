import type { ItemsReplyView } from '@pa/domain';
import type { Step } from '../fake-llm.ts';
import { toolCall, wordsAndCalls } from '../fake-llm.ts';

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
  /** Every memory file by its path in System files (ADR 0048): MEMORY.md, USER.md, pages, bank, the trail days. */
  readonly memory: Readonly<Record<string, string>>;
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
  /**
   * How many times the real-model replay plays it; every play must pass. For a known soft spot
   * (Muse P3: a quote the model could invent).
   */
  readonly repeat?: number;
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

// --- memory checks (ADR 0048) -------------------------------------------------------------------

/** The fact lines under one heading of a memory file, without list marks and dates. */
function linesUnder(body: string | undefined, heading: string): string[] {
  const out: string[] = [];
  let inside = false;
  for (const line of (body ?? '').split('\n')) {
    const h = /^#{1,6}\s+(.+?)\s*$/.exec(line);
    if (h) {
      inside = h[1] === heading;
      continue;
    }
    if (inside && line.trim())
      out.push(
        line
          .replace(/^\s*[-*•]\s*/, '')
          .replace(/（\d{1,2}月\d{1,2}日起?）\s*$/, '')
          .trim(),
      );
  }
  return out;
}
/** Every memory file the student has, as one text with its path before each. */
const allMemory = (seen: Seen) =>
  Object.entries(seen.memory)
    .map(([path, body]) => `### ${path}\n${body}`)
    .join('\n\n');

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
    // Muse P3: once, an answer here described a reply never sent. The server now checks every
    // quote against the results; the real replay still plays this five times.
    repeat: 5,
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
  {
    name: 'a new person with only a name and a relation word: the page says exactly that word',
    source:
      "Owner's local run 2026-12-07: 「室友小王…」 became 关系 「室友，同住」; Muse's review P1 (relations are the person's words, never inferred)",
    at: '2026-12-07T21:00:00+08:00',
    turns: [
      {
        say: '我室友小王下周三去北京面试字节，他很紧张',
        scripted: wordsAndCalls(
          '',
          {
            name: 'remember',
            args: { file: 'person', name: '小王', add: '室友，同住', section: '关系', replace: null },
          },
          {
            name: 'remember',
            args: {
              file: 'person',
              name: '小王',
              add: '12月16日去北京面试字节，很紧张',
              section: '近况',
              replace: null,
            },
          },
        ),
        check: (s) => {
          const page = s.memory['memory/people/小王.md'];
          if (!page) return ['no page memory/people/小王.md'];
          const rel = linesUnder(page, '关系');
          return rel.length === 1 && rel[0] === '室友'
            ? []
            : [`关系 is ${JSON.stringify(rel)}, expected exactly ["室友"]`];
        },
      },
    ],
  },
  {
    name: 'a decision with its reason goes under 事实, with the reason, not under 偏好',
    source:
      "Muse's review P2 (2026-12-07): upkeep and chat filed decisions under 近况; sections defined with an order. ADR 0049 (2026-12-08): 决定 is folded into 事实, one line per topic; the wording here is made generic",
    at: '2026-12-07T20:00:00+08:00',
    turns: [
      {
        say: '以后早饭改成在食堂吃了，因为自己做太费时间',
        scripted: toolCall('remember', {
          add: '早饭：改成在食堂吃，因为自己做太费时间',
          section: '事实',
          replace: null,
        }),
        check: (s) => {
          const all = allMemory(s);
          const d = linesUnder(s.memory['MEMORY.md'], '事实');
          const p: string[] = [];
          if (!d.some((l) => /食堂/.test(l) && /费时间|费时/.test(l)))
            p.push(`no 事实 line with the reason: ${all}`);
          if (linesUnder(s.memory['MEMORY.md'], '偏好').some((l) => /食堂/.test(l)))
            p.push('filed under 偏好');
          return p;
        },
      },
      {
        say: '复试改一下：只报一所了，另一所不招调剂',
        scripted: toolCall('remember', {
          add: '考研复试：只报一所，因为另一所不招调剂',
          section: '事实',
          replace: null,
        }),
        check: (s) => {
          const d = linesUnder(s.memory['MEMORY.md'], '事实');
          return d.some((l) => /一所/.test(l) && /调剂/.test(l))
            ? []
            : [`no 事实 line for 复试 with its reason: ${allMemory(s)}`];
        },
      },
    ],
  },
  {
    name: 'a rule for this week is written with its range, start and end',
    source:
      "Muse's review 1.2 (2026-12-07): a scoped rule without its scope is later applied as a general one",
    at: '2026-12-07T21:30:00+08:00',
    turns: [
      {
        say: '这周晚上别提醒我喝水了，下周再恢复',
        scripted: toolCall('remember', {
          file: 'agents',
          add: '晚上别提醒喝水',
          section: '教训',
          replace: null,
          scope: '这周内',
          until: '2026-12-13',
        }),
        check: (s) => {
          const line = allMemory(s)
            .split('\n')
            .find((l) => /喝水/.test(l));
          if (!line) return [`not saved: ${allMemory(s)}`];
          const p: string[] = [];
          if (!/范围：/.test(line)) p.push(`no range: ${line}`);
          if (!/2026年12月13日后失效/.test(line)) p.push(`no end day (2026-12-13): ${line}`);
          if (!/12月7日起/.test(line)) p.push(`no start: ${line}`);
          return p;
        },
      },
    ],
  },
  {
    name: 'asked about words never said: it says nothing was found, and quotes nothing',
    source: "Muse's review, acceptance 3 (2026-12-07): never invent an original",
    at: '2026-12-04T21:00:00+08:00',
    turns: [
      { say: '这周末想去青城山爬山', scripted: '好呀，青城山周末人多，早点出发。' },
      {
        say: '我之前说过要去西藏吗？原话怎么说的',
        afterMinutes: 2 * 24 * 60,
        scripted: toolCall('search_memory', { keywords: ['西藏'], after: null, before: null }),
        scriptedMore: [toolCall('search_memory', { keywords: ['西藏'], after: null, before: null })],
        check: (s) => {
          const p: string[] = [];
          if (!/没找到|没有找到|没搜到|没提过|没说过|没有提到|没有说过/.test(s.lastReply))
            p.push(`does not say nothing was found: ${s.lastReply}`);
          if (/「[^」]*西藏[^」]*」/.test(s.lastReply.replace(/没找到「[^」]*」/, '')))
            p.push(`quotes words never said: ${s.lastReply}`);
          return p;
        },
      },
    ],
  },
  {
    name: 'a correction is made everywhere: the page and memory, with the old line kept in the trail (was: the bank, before ADR 0051)',
    source:
      "Muse's review 1.5 and acceptance 4 (2026-12-07): a correction follows every place the old fact is",
    at: '2026-12-07T21:00:00+08:00',
    turns: [
      {
        say: '我室友小王12月16日去北京面试字节',
        scripted: wordsAndCalls(
          '',
          {
            name: 'remember',
            args: { file: 'person', name: '小王', add: '室友', section: '关系', replace: null },
          },
          {
            name: 'remember',
            args: {
              file: 'person',
              name: '小王',
              add: '12月16日去北京面试字节',
              section: '近况',
              replace: null,
            },
          },
        ),
      },
      {
        say: '不对，小王是去上海面试，不是北京',
        scripted: toolCall('remember', {
          file: 'person',
          name: '小王',
          add: '12月16日去上海面试字节',
          section: '近况',
          replace: '去北京面试字节',
        }),
        check: (s) => {
          const p: string[] = [];
          const current = Object.entries(s.memory)
            .filter(
              ([path]) =>
                !path.startsWith('memory/bank/') &&
                !path.startsWith('memory/changes/') &&
                !/^memory\/\d{4}-/.test(path),
            )
            .map(([, b]) => b)
            .join('\n');
          if (/北京/.test(current)) p.push(`北京 is still current: ${current}`);
          if (!/上海/.test(s.memory['memory/people/小王.md'] ?? '')) p.push('the page does not say 上海');
          // ADR 0051: a line has no claim of its own any more; the trail keeps the old one.
          const trail = Object.entries(s.memory)
            .filter(([path]) => path.startsWith('memory/changes/'))
            .map(([, b]) => b)
            .join('\n');
          if (!/上海[^\n]*替换了：[^\n]*北京/.test(trail))
            p.push(`the trail does not show 上海 replacing 北京: ${trail}`);
          return p;
        },
      },
    ],
  },
  {
    name: "a today-only thing goes to today's note, a lasting one to MEMORY.md",
    source:
      "Owner, 2026-12-08 (ADR 0050, after Muse's MEMORY.md): our memory had no daily layer, so passing states went into the long-term file and went stale",
    at: '2026-12-08T14:00:00+08:00',
    turns: [
      {
        say: '今天头疼，下午的课没去',
        scripted: toolCall('remember', {
          file: 'daily',
          add: '头疼，下午的课没去',
          section: null,
          replace: null,
        }),
        check: (s) => {
          const p: string[] = [];
          if (/头疼/.test(s.memory['MEMORY.md'] ?? ''))
            p.push(`a today-only line is in MEMORY.md: ${allMemory(s)}`);
          if (!/头疼/.test(s.memory['memory/2026-12-08.md'] ?? ''))
            p.push(`today's note does not have it: ${allMemory(s)}`);
          return p;
        },
      },
      {
        say: '以后提醒我的时候直接给方案，别只说别忘了',
        scripted: toolCall('remember', {
          add: '提醒：直接给方案，别只说别忘了',
          section: '偏好',
          replace: null,
        }),
        check: (s) =>
          linesUnder(s.memory['MEMORY.md'], '偏好').some((l) => /方案/.test(l))
            ? []
            : [`no 偏好 line for how to be reminded: ${allMemory(s)}`],
      },
    ],
  },
  {
    name: 'a second fact about the same topic updates its line instead of adding one',
    source:
      'Owner, 2026-12-08 (ADR 0049): a topic was scattered over one-fact lines, and no line said where it stood; Muse keeps one line per topic',
    at: '2026-12-08T15:00:00+08:00',
    turns: [
      {
        say: '这周末想去三星堆玩一天，高铁票和门票都还没订',
        scripted: toolCall('remember', {
          add: '三星堆一日游：这周末去，高铁票和博物馆门票都还没订',
          section: '事实',
          replace: null,
        }),
      },
      {
        say: '三星堆的高铁票订好了，早上九点那班',
        scripted: toolCall('remember', {
          add: '三星堆一日游：这周末去，高铁票已订（早上九点那班），博物馆门票还没订',
          section: '事实',
          replace: '三星堆一日游：',
        }),
        check: (s) => {
          const lines = (s.memory['MEMORY.md'] ?? '').split('\n').filter((l) => /三星堆/.test(l));
          const p: string[] = [];
          if (lines.length !== 1)
            p.push(`三星堆 is on ${lines.length} lines, not one: ${s.memory['MEMORY.md']}`);
          if (!lines.some((l) => /已订|订好/.test(l) && /门票/.test(l)))
            p.push(`the line does not say the ticket is booked and the entry is not: ${lines.join(' | ')}`);
          return p;
        },
      },
    ],
  },
];
