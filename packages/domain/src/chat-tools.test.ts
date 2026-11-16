import { describe, expect, it } from 'vitest';
import type { TaskView } from './api/tasks.ts';
import {
  findMyTasksArgsSchema,
  findTasksReply,
  type WebSearchResult,
  weatherArgsSchema,
  weatherCondition,
  weatherReply,
  webSearchArgsSchema,
  webSearchReply,
} from './chat-tools.ts';

const NOW = new Date('2026-11-04T02:00:00Z'); // Wed 10:00 Shanghai
let seq = 0;
const task = (title: string, dueAt: string | null, over: Partial<TaskView> = {}): TaskView => ({
  id: `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`,
  type: 'submit',
  title,
  dueAt,
  location: null,
  requirements: null,
  startAt: null,
  goalId: null,
  repeat: null,
  state: 'planned',
  alertMinutes: null,
  alertMinutes2: null,
  allDay: false,
  repeatRule: null,
  sourceMessageId: null,
  evidenceLevel: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  ...over,
});
const tasks = [
  task('过期作业', '2026-11-03T10:00:00.000Z'),
  task('今晚交', '2026-11-04T14:00:00.000Z'),
  task('周五交', '2026-11-06T14:00:00.000Z'),
  task('下周交', '2026-11-12T14:00:00.000Z'),
  task('没截止', null),
  task('做完了', '2026-11-04T14:00:00.000Z', { state: 'completed' }),
];
const args = (kind: string, keyword?: string) => findMyTasksArgsSchema.parse({ kind, keyword });

describe('find_my_tasks answers', () => {
  it('today includes overdue and leaves out done tasks', () => {
    const r = findTasksReply(args('today'), tasks, NOW);
    expect(r).toContain('过期作业');
    expect(r).toContain('今晚交');
    expect(r).not.toContain('周五交');
    expect(r).not.toContain('做完了');
  });
  it('this_week stops at next Monday', () => {
    const r = findTasksReply(args('this_week'), tasks, NOW);
    expect(r).toContain('周五交');
    expect(r).not.toContain('下周交');
  });
  it('next is the earliest future deadline', () => {
    expect(findTasksReply(args('next'), tasks, NOW)).toContain('今晚交');
  });
  it('search needs a keyword and matches titles', () => {
    expect(findTasksReply(args('search'), tasks, NOW)).toContain('关键词');
    expect(findTasksReply(args('search', '没截止'), tasks, NOW)).toContain('没截止');
    expect(findTasksReply(args('search', '化学'), tasks, NOW)).toContain('没有找到');
  });
  it('empty lists have a plain answer', () => {
    expect(findTasksReply(args('overdue'), [], NOW)).toBe('没有过期的任务。');
  });
});

describe('tool arguments', () => {
  it('reject unknown kinds and empty cities; default the day', () => {
    expect(findMyTasksArgsSchema.safeParse({ kind: 'everything' }).success).toBe(false);
    expect(weatherArgsSchema.safeParse({ city: ' ' }).success).toBe(false);
    expect(weatherArgsSchema.parse({ city: '北京' })).toEqual({ city: '北京', day: 'today' });
  });
});

describe('weather text', () => {
  const w = (code: number, rainChance: number | null) => ({
    city: '北京',
    date: '2026-11-05',
    code,
    tempMax: 8.4,
    tempMin: 1.2,
    rainChance,
    fetchedAt: NOW,
    source: 'Open-Meteo',
  });
  it('maps codes, rounds temperatures and adds the umbrella tip', () => {
    expect(weatherCondition(0)).toBe('晴');
    expect(weatherReply(w(61, 90), 'tomorrow')).toContain('北京明天：小雨，1~8°C，降水概率 90%。记得带伞。');
    expect(weatherReply(w(0, 10), 'today')).not.toContain('带伞');
    expect(weatherReply(w(3, 60), 'today')).toContain('带伞');
    expect(weatherReply(w(73, null), 'today')).toContain('保暖');
  });
});

describe('web search answer', () => {
  const r = (n: number): WebSearchResult => ({
    title: `标题${n}`,
    url: `https://example.com/${n}`,
    site: `站点${n}`,
    text: '摘要',
    date: '2026-10-01',
  });
  const results = [r(1), r(2), r(3), r(4)];

  it('lists only the cited sources, built from the results', () => {
    const text = webSearchReply({ answer: '报名时间是 10 月 16 日[2]。', sources: [2] }, results);
    expect(text).toBe(
      '报名时间是 10 月 16 日[2]。\n\n来源：\n[2] 标题2（站点2，2026-10-01）\nhttps://example.com/2',
    );
  });

  it('drops citation marks that point to no result', () => {
    const text = webSearchReply({ answer: '结论[9]，另一点[1]。', sources: [9] }, results);
    expect(text).toContain('结论，另一点[1]。');
    expect(text).not.toContain('[9]');
    expect(text).toContain('https://example.com/1');
  });

  it('shows no source list when nothing was used', () => {
    expect(webSearchReply({ answer: '搜到的结果里没有答案。', sources: [] }, results)).toBe(
      '搜到的结果里没有答案。',
    );
  });

  it('shows at most three sources', () => {
    const text = webSearchReply({ answer: 'a[1] b[2] c[3] d[4]', sources: [] }, results);
    expect(text).not.toContain('example.com/4');
  });

  it('keeps the query short and non-empty', () => {
    expect(webSearchArgsSchema.safeParse({ query: '  ' }).success).toBe(false);
    expect(webSearchArgsSchema.parse({ query: 'x'.repeat(300) }).query).toHaveLength(128);
  });
});
