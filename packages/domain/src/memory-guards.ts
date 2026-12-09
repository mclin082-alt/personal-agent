/**
 * Server-side guards on memory (ADR 0048 amendment, Muse's review 2026-12-07). Rules the prompt
 * states are also enforced here where a plain check can do it, so one model slip cannot break
 * them:
 * - a relation on a person or group page is only the person's own words (`relationInWords`);
 * - passwords, codes, card and ID numbers never enter memory, the trail or a claim
 *   (`hasSensitive`, `redactSensitive`);
 * - a scoped rule carries its scope, its start and its end, and stops being current after its
 *   last day (`scopeSuffix`, `scopedExpired`, `currentLines`);
 * - a reply never says something was saved unless the write succeeded (`claimsSaved`,
 *   `withoutSaveClaims`);
 * - a quote in an answer from the search is checked word for word against what the search
 *   returned (`unverifiedQuotes`).
 */

// --- relations: only the person's words ---------------------------------------------------------

/** Pieces of a relation line: 「室友，同住」 is two claims, each needs its own evidence. */
const RELATION_SPLIT = /[，,、；;/（）()]+/;
const squash = (s: string) => s.replace(/\s+/g, '');

/**
 * The part of a relation line the person actually said: each piece of `line` is kept only when
 * it appears word for word in one of `said` (their own messages). Null when no piece does.
 * 「室友，同住」 after 「我室友小王…」 is 「室友」.
 */
export function relationInWords(line: string, said: readonly string[]): string | null {
  const words = said.map(squash).filter((w) => w.length > 0);
  if (words.length === 0) return null;
  const whole = squash(line);
  if (whole && words.some((w) => w.includes(whole))) return line.trim();
  const kept = line
    .split(RELATION_SPLIT)
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && words.some((w) => w.includes(squash(p))));
  return kept.length ? kept.join('，') : null;
}

/** The heading a relation goes under on a page. */
export const RELATION_SECTION = '关系';

// --- secrets never stored -----------------------------------------------------------------------

/**
 * Values that never go into memory: a password or PIN given with its value, a verification code,
 * an ID, passport, card or student number. Where something is kept is fine
 * (「银行卡密码存在手机备忘录里」); the value is not.
 */
const SENSITIVE: readonly RegExp[] = [
  /(?:支付密码|登录密码|密码|口令|(?<![A-Za-z])(?:password|passwd|pwd|pin)码?)\s*(?:[:：=]|是|为)\s*\S+/gi,
  /(?:验证码|校验码|动态码|短信码)\s*(?:[:：=]|是|为)?\s*[A-Za-z0-9]{4,8}/g,
  /(?:身份证号?|护照号?|证件号|学号|工号|卡号|银行卡号?)\s*(?:[:：=]|是|为)?\s*[A-Za-z0-9]{6,}/g,
  /(?<![\dA-Za-z])\d{17}[\dXx](?![\dA-Za-z])/g,
  /(?<!\d)(?:\d[ -]?){15,18}\d(?!\d)/g,
];

export function hasSensitive(text: string | null | undefined): boolean {
  if (!text) return false;
  return SENSITIVE.some((re) => {
    re.lastIndex = 0;
    return re.test(text);
  });
}

export const SENSITIVE_MASK = '[已隐去]';

/** The text with every such value masked, for the person's words kept in the trail and claims. */
export function redactSensitive(text: string): string;
export function redactSensitive(text: string | null): string | null;
export function redactSensitive(text: string | null): string | null {
  if (!text) return text;
  return SENSITIVE.reduce((t, re) => t.replace(re, SENSITIVE_MASK), text);
}

export const SENSITIVE_REFUSED_REPLY =
  '密码、验证码、卡号、证件号这类我不记；需要的话可以记它存在哪（比如「银行卡密码在手机备忘录里」）。';

// --- scoped rules: range, start, end ------------------------------------------------------------

const dayParts = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
};

/**
 * What a scoped line carries after its text: 「（范围：这周；2026年12月13日后失效）」. The start is
 * the line's own date, written as 「（12月7日起）」. The end is a day when there is one, otherwise
 * it is in the range's words (「考试周内，考完就不用了」).
 */
export function scopeSuffix(scope: string | null, until: string | null): string {
  const parts: string[] = [];
  if (scope) parts.push(`范围：${scope}`);
  if (until) {
    const { y, m, d } = dayParts(until);
    parts.push(`${y}年${m}月${d}日后失效`);
  }
  return parts.length ? `（${parts.join('；')}）` : '';
}

const UNTIL = /(\d{4})年(\d{1,2})月(\d{1,2})日后失效/;

/** The last day a scoped line holds (YYYY-MM-DD), or null when it has none. */
export function scopedUntil(line: string): string | null {
  const m = UNTIL.exec(line);
  if (!m) return null;
  return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
}

/** True when the line's last day is before `today` (YYYY-MM-DD, Asia/Shanghai). */
export function scopedExpired(line: string, today: string): boolean {
  const until = scopedUntil(line);
  return until !== null && until < today;
}

/**
 * The text as it goes into a prompt: lines past their last day are left out, so an expired rule
 * is never applied as a current one. The file itself keeps them until someone removes them.
 */
export function currentLines(body: string, today: string): string {
  if (!UNTIL.test(body)) return body;
  return body
    .split('\n')
    .filter((l) => !scopedExpired(l, today))
    .join('\n');
}

/** For upkeep: lines past their last day, marked so the pass removes them. */
export function markExpired(body: string, today: string): string {
  if (!UNTIL.test(body)) return body;
  return body
    .split('\n')
    .map((l) => (scopedExpired(l, today) ? `${l}  ← 已过期` : l))
    .join('\n');
}

// --- "saved" only after a save ------------------------------------------------------------------

const SAVE_CLAIM =
  /记下了|记下来了|记住了|记好了|已记下|已记录|已经记下|帮你记着|我记着了|我会记住|我会记得|已存进记忆|已更新记忆/;

/** The text says something was saved. */
export function claimsSaved(text: string): boolean {
  return SAVE_CLAIM.test(text);
}

/** The text without the sentences that say something was saved. */
export function withoutSaveClaims(text: string): string {
  return text
    .split(/(?<=[。！!？?\n])/)
    .filter((s) => !SAVE_CLAIM.test(s))
    .join('')
    .trim();
}

/** Said when the model claimed a save it did not make, and nothing else is left to say. */
export const NOT_SAVED_REPLY = '这条我还没记上。要记的话，再说一次就好。';

// --- quotes in an answer are checked against the results ----------------------------------------

const QUOTE = /「([^「」]+)」|“([^“”]+)”/g;
const EDGE_PUNCT = /^[\s。，、！？!?,.；;：:…—-]+|[\s。，、！？!?,.；;：:…—-]+$/g;
const norm = (s: string) => s.replace(/\s+/g, '').replace(EDGE_PUNCT, '');

/**
 * Quotes in `answer` that are not word for word in `sources` (the search results and the
 * question). A quote with 「…」 inside it is checked piece by piece. Quotes of one character are
 * not checked.
 */
export function unverifiedQuotes(answer: string, sources: readonly string[]): string[] {
  const hay = sources.map((s) => s.replace(/\s+/g, '')).join('\n');
  const out: string[] = [];
  for (const m of answer.matchAll(QUOTE)) {
    const q = (m[1] ?? m[2] ?? '').trim();
    const pieces = q
      .split(/…+|\.{3,}/)
      .map(norm)
      .filter((p) => p.length >= 2);
    if (pieces.some((p) => !hay.includes(p))) out.push(q);
  }
  return out;
}

/** Words a student uses for who someone is to them, as said, next to the name. */
const RELATION_WORDS = [
  '室友',
  '舍友',
  '同学',
  '同桌',
  '同事',
  '朋友',
  '好朋友',
  '闺蜜',
  '发小',
  '对象',
  '男朋友',
  '女朋友',
  '老公',
  '老婆',
  '妈妈',
  '爸爸',
  '我妈',
  '我爸',
  '姐姐',
  '哥哥',
  '弟弟',
  '妹妹',
  '表姐',
  '表哥',
  '表妹',
  '表弟',
  '堂姐',
  '堂哥',
  '堂妹',
  '堂弟',
  '爷爷',
  '奶奶',
  '外公',
  '外婆',
  '姥姥',
  '姥爷',
  '叔叔',
  '阿姨',
  '舅舅',
  '姑姑',
  '导员',
  '辅导员',
  '班主任',
  '老师',
  '导师',
  '学长',
  '学姐',
  '学弟',
  '学妹',
  '师兄',
  '师姐',
  '师弟',
  '师妹',
  '室长',
  '班长',
  '领导',
  '老板',
  '上司',
  '组长',
  '教练',
  '邻居',
  '房东',
  '队友',
].sort((x, y) => y.length - x.length);

/**
 * The relation word the student said right next to the name (「我室友小王」, 「小王是我室友」,
 * 「小王，我表姐」), or null. Only the word as said: nothing is inferred.
 */
export function relationSaidFor(name: string, said: readonly string[]): string | null {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const text of said) {
    const t = squash(text);
    for (const w of RELATION_WORDS) {
      if (t.includes(`${w}${name}`)) return w;
      if (new RegExp(`${n}(?:是|，|,)我的?${w}`).test(t)) return w;
    }
  }
  return null;
}

/**
 * Relation words in `text` (a claim's sentence) that none of `said` (the person's own messages)
 * holds: a claim may name who someone is to them only in their words (Muse 1.1, ADR 0051).
 */
export function unsaidRelations(text: string, said: readonly string[]): string[] {
  const words = said.map(squash).join('\n');
  const t = squash(text);
  const found: string[] = [];
  for (const w of RELATION_WORDS) {
    // The longest word first, so 「好朋友」 is not also counted as 「朋友」.
    if (!t.includes(w) || found.some((f) => f.includes(w))) continue;
    found.push(w);
  }
  return found.filter((w) => !words.includes(w));
}
