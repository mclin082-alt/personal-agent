import type { Step } from '../fake-llm.ts';
import { toolCall } from '../fake-llm.ts';

/**
 * Chat regression set (docs/design/chat-input.md, round 2). Real conversations that once went
 * wrong, replayed before every release: with a scripted model in `pnpm check` (the server's
 * part), and with the real model in `pnpm -F @pa/server replay:chat` (the prompt's part).
 * Owner rule 2026-11-14: every new version is tested on these. Add a case whenever a real
 * conversation goes wrong; never delete one.
 */

/** A card as the chat page shows it (from GET /api/conversation). */
export interface Card {
  readonly status: string;
  readonly needsInfo: boolean;
  readonly question: string | null;
  readonly fields: {
    readonly title: string;
    readonly startAt: string | null;
    readonly dueAt: string | null;
    readonly location: string | null;
  };
}

/** What the student sees after one message: the cards still shown in full, and the last reply. */
export interface Seen {
  /** Cards not folded away (every status except superseded), oldest first. */
  readonly cards: readonly Card[];
  readonly lastReply: string;
}

export interface Turn {
  readonly say: string;
  /** What an ideal model answers, for the scripted run. */
  readonly scripted: Step;
  /** Problems with what the student sees after this message; empty = fine. */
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

function oneCard(seen: Seen): string[] {
  return seen.cards.length === 1 ? [] : [`expected 1 card, saw ${seen.cards.length}`];
}

function gymEvent(seen: Seen, o: { end: string | null; place?: string }): string[] {
  const p = oneCard(seen);
  const c = seen.cards.at(-1);
  if (!c) return p;
  if (!same(c.fields.startAt, '2026-11-14T10:00:00+08:00')) p.push(`start is ${c.fields.startAt}, not 10:00`);
  const end = o.end ?? '2026-11-14T10:00:00+08:00';
  if (!same(c.fields.dueAt, end)) p.push(`end is ${c.fields.dueAt}, expected ${o.end ?? 'none (= start)'}`);
  if (o.place && !c.fields.location?.includes(o.place))
    p.push(`place is ${c.fields.location}, expected ${o.place}`);
  if (c.needsInfo) p.push(`card still asks: ${c.question}`);
  if (!/健身/.test(c.fields.title)) p.push(`title is ${c.fields.title}`);
  return p;
}

const gymStart = { kind: 'event', type: 'attend', title: '健身', start_at: '2026-11-14T10:00:00+08:00' };
const sure = { confidence: { type: 0.9, title: 0.9, due_at: 0.9, location: 0 } };
const words = (text: string): Step => text;
const editCard = (fields: object): Step => toolCall('write_items', { items: [{ card: 1, ...fields }] });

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
        scripted: editCard({ location: '健身房' }),
        check: oneCard,
      },
      {
        say: '截止是什么意思？',
        scripted: words('日程只有开始时间，不用截止时间。'),
        check: oneCard,
      },
      {
        say: '大概到11:30',
        scripted: editCard({ due_at: '2026-11-14T11:30:00+08:00' }),
        check: (s) => gymEvent(s, { end: '2026-11-14T11:30:00+08:00' }),
      },
      {
        say: '你怎么不问我地点呢',
        scripted: words('地点是可选的。在哪个健身房？'),
        check: oneCard,
      },
      {
        say: '公园附近的健身房',
        scripted: editCard({ location: '公园附近的健身房' }),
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
        scripted: editCard({ location: '公园附近的健身房', due_at: '2026-11-14T11:30:00+08:00' }),
        check: (s) => gymEvent(s, { end: '2026-11-14T11:30:00+08:00', place: '公园' }),
      },
      {
        say: '截止是什么意思？',
        scripted: words('日程只有开始和结束时间；截止时间是待办才有的。'),
        check: (s) => [
          ...gymEvent(s, { end: '2026-11-14T11:30:00+08:00', place: '公园' }),
          ...(s.lastReply.startsWith('已更新') ? ['a question changed the card'] : []),
        ],
      },
    ],
  },
  {
    name: 'two requests in one message make two cards',
    source: 'Owner report 2026-11-14: of three sentences only the last request was kept',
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
          if (s.cards.length !== 2) return [`expected 2 cards, saw ${s.cards.length}`];
          const p: string[] = [];
          if (!s.cards.some((c) => c.fields.startAt && /健身/.test(c.fields.title)))
            p.push('no gym event card');
          if (!s.cards.some((c) => !c.fields.startAt && c.fields.dueAt && /报告/.test(c.fields.title)))
            p.push('no report task card');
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
          const p = oneCard(s);
          const c = s.cards[0];
          if (c?.fields.startAt) p.push('a task got a start');
          if (!c?.fields.dueAt) p.push('no deadline');
          if (!s.lastReply.includes('截止')) p.push('no 截止 in the reply');
          return p;
        },
      },
    ],
  },
];
