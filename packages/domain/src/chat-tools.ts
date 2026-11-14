import { z } from 'zod';
import type { TaskView } from './api/tasks.ts';
import { groupTasks } from './dashboard.ts';
import { formatShanghai, shanghaiWindows } from './time.ts';

/**
 * Chat tools (docs/design/chat-input.md). The model picks a tool and fills in arguments; these
 * schemas validate the arguments, and the pure functions below turn tool results into the
 * text the student sees, so facts never come from the model's own words.
 */

export const FIND_TASKS_KINDS = ['today', 'this_week', 'overdue', 'next', 'search'] as const;
export type FindTasksKind = (typeof FIND_TASKS_KINDS)[number];

export const findMyTasksArgsSchema = z.object({
  kind: z.enum(FIND_TASKS_KINDS),
  keyword: z
    .string()
    .nullish()
    .transform((s) => s?.trim().slice(0, 40) || null),
});
export type FindMyTasksArgs = z.infer<typeof findMyTasksArgsSchema>;

export const WEATHER_DAYS = ['today', 'tomorrow', 'day_after'] as const;
export type WeatherDay = (typeof WEATHER_DAYS)[number];

export const weatherArgsSchema = z.object({
  city: z.string().trim().min(1).max(40),
  day: z
    .enum(WEATHER_DAYS)
    .nullish()
    .transform((d) => d ?? 'today'),
});
export type WeatherArgs = z.infer<typeof weatherArgsSchema>;

const MAX_LISTED = 8;

function line(t: TaskView): string {
  // An event shows its start; a task its deadline.
  const at = t.startAt ?? t.dueAt;
  const due = at ? formatShanghai(new Date(at)) : '无截止时间';
  return `· ${t.title}（${due}${t.location ? `，${t.location}` : ''}）`;
}

function listReply(head: string, tasks: readonly TaskView[]): string {
  const shown = tasks.slice(0, MAX_LISTED).map(line).join('\n');
  const more = tasks.length > MAX_LISTED ? `\n……还有 ${tasks.length - MAX_LISTED} 项，见「Tasks」。` : '';
  return `${head}\n${shown}${more}`;
}

/**
 * Answer for `find_my_tasks`, from the student's own tasks only. Terminal states are left out,
 * as on the dashboard. Product text (Chinese).
 */
export function findTasksReply(args: FindMyTasksArgs, tasks: readonly TaskView[], now: Date): string {
  const g = groupTasks(tasks, now);
  const open = [...g.overdue, ...g.today, ...g.upcoming, ...g.followUps, ...g.noDue];
  const withDue = (list: readonly TaskView[]) => list.filter((t) => t.dueAt);
  switch (args.kind) {
    case 'today': {
      const list = [...g.overdue, ...g.today];
      return list.length === 0
        ? '今天没有待办，也没有过期的任务。'
        : listReply(`今天要处理 ${list.length} 项（含已过期）：`, list);
    }
    case 'this_week': {
      const { nextWeek } = shanghaiWindows(now);
      const list = withDue([...g.overdue, ...g.today, ...g.upcoming]).filter(
        (t) => new Date(t.dueAt as string) < nextWeek,
      );
      return list.length === 0 ? '这周没有待办。' : listReply(`这周有 ${list.length} 项（含已过期）：`, list);
    }
    case 'overdue':
      return g.overdue.length === 0
        ? '没有过期的任务。'
        : listReply(`有 ${g.overdue.length} 项已过期：`, g.overdue);
    case 'next': {
      const next = [...g.today, ...g.upcoming][0];
      return next ? `下一个截止：\n${line(next)}` : '接下来没有带截止时间的任务。';
    }
    case 'search': {
      const kw = args.keyword;
      if (!kw) return '想找哪一项？告诉我关键词，比如「高数」。';
      const list = open.filter((t) => `${t.title}${t.location ?? ''}`.includes(kw));
      return list.length === 0
        ? `没有找到和「${kw}」有关的待办。`
        : listReply(`和「${kw}」有关的待办：`, list);
    }
  }
}

/** What the weather service returns for one city and day. */
export interface WeatherResult {
  readonly city: string;
  /** `YYYY-MM-DD`, Asia/Shanghai. */
  readonly date: string;
  /** WMO weather code. */
  readonly code: number;
  readonly tempMax: number;
  readonly tempMin: number;
  /** Percent, 0–100, or null when the provider gives none. */
  readonly rainChance: number | null;
  readonly fetchedAt: Date;
  readonly source: string;
}

const RANGES: readonly [number, number, string][] = [
  [0, 0, '晴'],
  [1, 1, '大部晴朗'],
  [2, 2, '多云'],
  [3, 3, '阴'],
  [45, 48, '有雾'],
  [51, 57, '毛毛雨'],
  [61, 61, '小雨'],
  [62, 63, '中雨'],
  [64, 65, '大雨'],
  [66, 67, '冻雨'],
  [71, 72, '小雪'],
  [73, 73, '中雪'],
  [74, 77, '大雪'],
  [80, 82, '阵雨'],
  [85, 86, '阵雪'],
  [95, 99, '雷暴'],
];

export function weatherCondition(code: number): string {
  return RANGES.find(([lo, hi]) => code >= lo && code <= hi)?.[2] ?? '天气未知';
}

const isRain = (c: number) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;
const isSnow = (c: number) => (c >= 71 && c <= 77) || c === 85 || c === 86;

const DAY_LABEL: Record<WeatherDay, string> = { today: '今天', tomorrow: '明天', day_after: '后天' };

/** Weather card text. The advice line is a template, not model text. */
export function weatherReply(w: WeatherResult, day: WeatherDay): string {
  const rain = w.rainChance !== null ? `，降水概率 ${Math.round(w.rainChance)}%` : '';
  const head = `${w.city}${DAY_LABEL[day]}：${weatherCondition(w.code)}，${Math.round(w.tempMin)}~${Math.round(w.tempMax)}°C${rain}。`;
  const tip = isSnow(w.code)
    ? '有雪，注意保暖和路滑。'
    : isRain(w.code) || (w.rainChance ?? 0) >= 50
      ? '记得带伞。'
      : '';
  const hhmm = formatShanghai(w.fetchedAt).slice(-5);
  return `${head}${tip}\n（数据：${w.source}，${hhmm} 更新）`;
}

export const WEATHER_UNAVAILABLE_REPLY = '暂时查不到天气，请稍后再试。';
export const WEATHER_CITY_UNKNOWN_REPLY = '没找到这个城市，换个说法试试，比如「北京」。';

/**
 * `web_search` (docs/design/chat-input.md, N15). The model writes the search query; the server
 * runs the search, a second model call answers from the numbered results only, and the source
 * list under the answer is built here from the results, never from the model's words.
 */
export const webSearchArgsSchema = z.object({
  query: z
    .string()
    .trim()
    .min(1)
    .transform((s) => s.slice(0, 128)),
});
export type WebSearchArgs = z.infer<typeof webSearchArgsSchema>;

/** One search result as the search service returns it. */
export interface WebSearchResult {
  readonly title: string;
  readonly url: string;
  readonly site: string | null;
  /** Text for the model to read (summary or snippet), already shortened. */
  readonly text: string;
  /** Publication date `YYYY-MM-DD` (Asia/Shanghai), or null. */
  readonly date: string | null;
}

/** The answering call returns this JSON. `sources` are the 1-based result numbers it used. */
export const webAnswerSchema = z.object({
  answer: z.string().trim().min(1),
  sources: z.array(z.number().int()).default([]),
});
export type WebAnswer = z.infer<typeof webAnswerSchema>;

const MAX_SOURCES_SHOWN = 3;

/**
 * Answer text plus the sources it cites. Citation marks that point to no result are removed, so
 * every [n] left in the text has a matching line in the source list.
 */
export function webSearchReply(answer: WebAnswer, results: readonly WebSearchResult[]): string {
  const valid = (n: number) => n >= 1 && n <= results.length;
  const cited = new Set<number>();
  for (const m of answer.answer.matchAll(/\[(\d{1,2})\]/g)) {
    const n = Number(m[1]);
    if (valid(n)) cited.add(n);
  }
  for (const n of answer.sources) if (valid(n)) cited.add(n);
  const text = answer.answer
    .replace(/\[(\d{1,2})\]/g, (all, d: string) => (valid(Number(d)) ? all : ''))
    .trim();
  const used = [...cited].sort((x, y) => x - y).slice(0, MAX_SOURCES_SHOWN);
  if (used.length === 0) return text;
  const lines = used.map((n) => {
    const r = results[n - 1] as WebSearchResult;
    const meta = [r.site, r.date].filter(Boolean).join('，');
    return `[${n}] ${r.title.slice(0, 40)}${meta ? `（${meta}）` : ''}\n${r.url}`;
  });
  return `${text}\n\n来源：\n${lines.join('\n')}`;
}

export const WEB_SEARCH_UNAVAILABLE_REPLY = '暂时搜索不了，请稍后再试。';
export const WEB_ANSWER_FAILED_REPLY = '搜到了结果，但没能整理出回答，请稍后再试。';
export const WEB_SEARCH_NO_RESULT_REPLY = '没有搜到相关结果，换个说法试试。';
export const webSearchCapReply = (max: number) => `今天的联网搜索次数（${max} 次）已用完，明天再试。`;
