import { z } from 'zod';
import { citation, parseCitation } from './memory-entries.ts';
import { hasSensitive, unsaidRelations } from './memory-guards.ts';

/**
 * Claims as Muse keeps them (ADR 0051, memory spec 2.2): something learned from a message or a
 * note, with the words it rests on and its evidence. Upkeep extracts them; the server checks every
 * item before it is written (`validateExtraction`); status changes go through `claimStatusAfter`
 * only, like the task state machine. Rows from the ADR 0048 per-line model are kept as legacy:
 * searchable history, never in the bank (owner, Q1).
 */

export const CLAIM_KINDS = ['event', 'fact', 'preference', 'boundary', 'correction'] as const;
export type ClaimKind = (typeof CLAIM_KINDS)[number];
export const SALIENCE = ['low', 'medium', 'high'] as const;
export type Salience = (typeof SALIENCE)[number];
export const CLAIM_SPEAKERS = ['user', 'assistant'] as const;
export type ClaimSpeaker = (typeof CLAIM_SPEAKERS)[number];
export const CLAIM_STATUSES = ['active', 'superseded', 'expired', 'retracted'] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];
/** Legacy rows (ADR 0048) may also be `removed`: a line taken out of a file. */
export type StoredClaimStatus = ClaimStatus | 'removed';
export const STORED_CLAIM_STATUSES = [...CLAIM_STATUSES, 'removed'] as const;
/** The bank kinds of the ADR 0048 rows. */
export const LEGACY_CLAIM_KINDS = ['world', 'experience', 'opinions', 'reflections'] as const;

// --- the one place a status changes ----------------------------------------------------------

export type ClaimChange = 'supersede' | 'expire' | 'retract';

/**
 * The status after a change, or null when the change is not allowed: `active` → `superseded`,
 * `expired` or `retracted`; a legacy `removed` row may only be retracted (forget); nothing ever
 * returns to active. `blank`: text and quote are emptied (retracted).
 */
export function claimStatusAfter(
  from: StoredClaimStatus,
  change: ClaimChange,
): { readonly status: ClaimStatus; readonly blank: boolean } | null {
  if (change === 'retract') return from === 'retracted' ? null : { status: 'retracted', blank: true };
  if (from !== 'active') return null;
  return { status: change === 'supersede' ? 'superseded' : 'expired', blank: false };
}

// --- ids and evidence ---------------------------------------------------------------------------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Shown as 32 hex, as Muse shows claim ids. */
export const claimHex = (id: string) => id.replace(/-/g, '').toLowerCase();
/** A claim id as given (32 hex or a uuid, maybe with `claim:`), as a uuid; null otherwise. */
export function parseClaimId(s: string | null | undefined): string | null {
  const t = (s ?? '').trim().replace(/^claim:\s*/i, '');
  if (UUID.test(t)) return t.toLowerCase();
  if (/^[0-9a-f]{32}$/i.test(t)) {
    const h = t.toLowerCase();
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  return null;
}
export const isUuid = (s: string) => UUID.test(s);

export const evidenceSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('message'), id: z.string() }),
  z.object({ type: z.literal('line'), path: z.string(), line: z.number().int().min(1) }),
]);
export type Evidence = z.infer<typeof evidenceSchema>;

/** Evidence as a model may write it: an object, `message:<id>` or a citation. */
const looseEvidence = z.preprocess((v) => {
  if (typeof v !== 'string') return v;
  const t = v.trim();
  const m = /^message:\s*(\S+)$/.exec(t);
  if (m?.[1]) return { type: 'message', id: m[1] };
  const c = parseCitation(t);
  return c?.from ? { type: 'line', path: c.path, line: c.from } : v;
}, evidenceSchema);

export const evidenceLabel = (e: Evidence) =>
  e.type === 'message' ? `message:${e.id}` : citation(e.path, e.line);

// --- extraction (memory spec 3.2) ---------------------------------------------------------------

/** At most this many claim items a run; the rest are dropped. */
export const MAX_CLAIMS_PER_RUN = 20;
export const CLAIM_TEXT_MAX_CHARS = 200;
export const CLAIM_QUOTE_MAX_CHARS = 120;
/** Active claims given to a run, the most relevant to the new messages. */
export const CLAIMS_IN_UPKEEP = 40;

const claimOpSchema = z.object({
  op: z.enum(['add', 'reinforce', 'supersede']),
  claim: z.string().nullish(),
  kind: z.enum(CLAIM_KINDS).nullish(),
  salience: z.enum(SALIENCE).nullish(),
  text: z.string().nullish(),
  quote: z.string().nullish(),
  speaker: z.enum(CLAIM_SPEAKERS).nullish(),
  evidence: z.array(looseEvidence).max(6).default([]),
});

export interface NewClaim {
  readonly kind: ClaimKind;
  readonly salience: Salience;
  readonly text: string;
  readonly quote: string;
  readonly speaker: ClaimSpeaker;
  readonly evidence: readonly Evidence[];
  readonly confidence: number;
  readonly validUntil: string | null;
}
export type ValidClaimOp =
  | ({ readonly op: 'add'; readonly index: number } & NewClaim)
  | ({ readonly op: 'supersede'; readonly index: number; readonly claim: string } & NewClaim)
  | {
      readonly op: 'reinforce';
      readonly index: number;
      readonly claim: string;
      readonly evidence: readonly Evidence[];
    };

export const DROP_REASONS = [
  'invalid',
  'evidence_missing',
  'quote_not_in_evidence',
  'speaker_mismatch',
  'sensitive',
  'relation_not_said',
  'not_active',
  'over_limit',
] as const;
export type DropReason = (typeof DROP_REASONS)[number];
export interface DroppedItem {
  readonly index: number;
  readonly op: string | null;
  readonly reason: DropReason;
}

/** What the server knows when it checks a run's items: all of it read under the caller's scope. */
export interface ExtractionContext {
  /** Messages the evidence may cite, found for this person (another person's id is not here). */
  readonly messages: ReadonlyMap<string, { readonly speaker: ClaimSpeaker; readonly text: string }>;
  /** File lines as sent to the model, by citation. */
  readonly lines: ReadonlyMap<string, string>;
  /** Active claim ids (uuid) a reinforce or supersede may name. */
  readonly active: ReadonlySet<string>;
  /** The person's own words in the conversation read, for relation words. */
  readonly said: readonly string[];
  /** Today, YYYY-MM-DD in Asia/Shanghai. */
  readonly today: string;
}

const squash = (s: string) => s.replace(/\s+/g, '');
const cleanQuote = (s: string) =>
  s
    .trim()
    .replace(/^[「“"']+|[」”"']+$/g, '')
    .trim();
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Our rule [Ours]: the person said it 0.9, a note line 0.8, the assistant's message 0.6. */
export function claimConfidence(speaker: ClaimSpeaker, fromMessage: boolean): number {
  if (speaker === 'assistant') return 0.6;
  return fromMessage ? 0.9 : 0.8;
}

/** valid_until from a scope's 「YYYY年M月D日后失效」, or an event's 「M月D日」 (this year, or next). */
export function claimValidUntil(kind: ClaimKind, text: string, quote: string, today: string): string | null {
  const pad = (n: string) => n.padStart(2, '0');
  const scoped = /(\d{4})年(\d{1,2})月(\d{1,2})日后失效/.exec(`${text} ${quote}`);
  if (scoped?.[1] && scoped[2] && scoped[3]) return `${scoped[1]}-${pad(scoped[2])}-${pad(scoped[3])}`;
  if (kind !== 'event') return null;
  const d = /(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日/.exec(text);
  if (!d?.[2] || !d[3]) return null;
  if (d[1]) return `${d[1]}-${pad(d[2])}-${pad(d[3])}`;
  const year = Number(today.slice(0, 4));
  const same = `${year}-${pad(d[2])}-${pad(d[3])}`;
  // A date half a year behind today is next year's (said in December about January).
  return Date.parse(same) < Date.parse(today) - 180 * 86_400_000
    ? `${year + 1}-${pad(d[2])}-${pad(d[3])}`
    : same;
}

/**
 * The run's claim items the server accepts, in order, and the dropped ones with their reasons.
 * One bad item never stops the rest. Checks: the quote is word for word in a cited message (or,
 * with no message cited, a cited line) and the speaker matches that message; every evidence item
 * exists for this person; no forbidden value; relation words only as the person said them;
 * reinforce and supersede name an active claim (each claim once a run); at most 20 items.
 */
export function validateExtraction(
  items: readonly unknown[],
  ctx: ExtractionContext,
): { readonly ops: ValidClaimOp[]; readonly dropped: DroppedItem[] } {
  const ops: ValidClaimOp[] = [];
  const dropped: DroppedItem[] = [];
  const used = new Set<string>();
  const one = (raw: unknown, index: number): boolean => {
    const op = typeof (raw as { op?: unknown })?.op === 'string' ? String((raw as { op: string }).op) : null;
    const drop = (reason: DropReason): false => {
      dropped.push({ index, op, reason });
      return false;
    };
    const p = claimOpSchema.safeParse(raw);
    if (!p.success) return drop('invalid');
    const it = p.data;
    if (it.evidence.length === 0) return drop('invalid');
    const missing = it.evidence.some((e) =>
      e.type === 'message' ? !ctx.messages.has(e.id) : !ctx.lines.has(citation(e.path, e.line)),
    );
    if (missing) return drop('evidence_missing');
    let target: string | null = null;
    if (it.op !== 'add') {
      target = parseClaimId(it.claim);
      if (!target || !ctx.active.has(target) || used.has(target)) return drop('not_active');
    }
    if (ops.length >= MAX_CLAIMS_PER_RUN) return drop('over_limit');
    if (it.op === 'reinforce' && target) {
      used.add(target);
      ops.push({ op: 'reinforce', index, claim: target, evidence: it.evidence });
      return true;
    }
    const kind = it.kind ?? (it.op === 'supersede' ? 'correction' : null);
    const text = it.text ? oneLine(it.text).slice(0, CLAIM_TEXT_MAX_CHARS) : '';
    const quote = it.quote ? cleanQuote(oneLine(it.quote)) : '';
    if (!kind || !it.salience || !it.speaker || !text || !quote || quote.length > CLAIM_QUOTE_MAX_CHARS)
      return drop('invalid');
    if (hasSensitive(text) || hasSensitive(quote)) return drop('sensitive');
    const cited = it.evidence.flatMap((e) => (e.type === 'message' ? [ctx.messages.get(e.id)] : []));
    const q = squash(quote);
    if (cited.length > 0) {
      const holding = cited.filter((m) => m && squash(m.text).includes(q));
      if (holding.length === 0) return drop('quote_not_in_evidence');
      if (!holding.some((m) => m?.speaker === it.speaker)) return drop('speaker_mismatch');
    } else {
      const inLine = it.evidence.some(
        (e) => e.type === 'line' && squash(ctx.lines.get(citation(e.path, e.line)) ?? '').includes(q),
      );
      if (!inLine) return drop('quote_not_in_evidence');
    }
    if (unsaidRelations(text, ctx.said).length > 0) return drop('relation_not_said');
    const claim: NewClaim = {
      kind,
      salience: it.salience,
      text,
      quote,
      speaker: it.speaker,
      evidence: it.evidence,
      confidence: claimConfidence(it.speaker, cited.length > 0),
      validUntil: claimValidUntil(kind, text, quote, ctx.today),
    };
    if (it.op === 'supersede' && target) {
      used.add(target);
      ops.push({ op: 'supersede', index, claim: target, ...claim });
    } else ops.push({ op: 'add', index, ...claim });
    return true;
  };
  for (const [index, raw] of items.entries()) one(raw, index);
  return { ops, dropped };
}

// --- what the app shows ------------------------------------------------------------------------

export const claimViewSchema = z.object({
  id: z.string(),
  kind: z.string(),
  salience: z.enum(SALIENCE).nullable(),
  text: z.string(),
  quote: z.string().nullable(),
  speaker: z.enum(CLAIM_SPEAKERS).nullable(),
  evidence: z.array(evidenceSchema),
  status: z.enum(STORED_CLAIM_STATUSES),
  confidence: z.number(),
  /** The claim this one replaced, and the one that replaced it (ids). */
  supersedes: z.string().nullable(),
  supersededBy: z.string().nullable(),
  /** Their texts, for reading. */
  supersedesText: z.string().nullable(),
  supersededByText: z.string().nullable(),
  times: z.number().int(),
  firstSeen: z.string(),
  reinforcedAt: z.string(),
  validUntil: z.string().nullable(),
  runId: z.string().nullable(),
  /** A row of the ADR 0048 per-line model (Q1): searchable, never in the bank. */
  legacy: z.boolean(),
  /** Legacy rows only: the file and page of the line, its heading and who wrote it. */
  file: z.string().nullable(),
  page: z.string().nullable(),
  section: z.string().nullable(),
  source: z.string().nullable(),
});
export type ClaimView = z.infer<typeof claimViewSchema>;

const OFFSET_MS = 8 * 3_600_000;
const day = (iso: string) => new Date(Date.parse(iso) + OFFSET_MS).toISOString().slice(0, 10);
const hm = (iso: string) => new Date(Date.parse(iso) + OFFSET_MS).toISOString().slice(11, 16);
const monthDay = (iso: string) => {
  const d = day(iso);
  return `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日`;
};
const SPEAKER_ZH: Record<ClaimSpeaker, string> = { user: '你说', assistant: '助理说' };
const STATUS_ZH: Record<StoredClaimStatus, string> = {
  active: '',
  superseded: '已被取代',
  expired: '已过期',
  retracted: '已按要求忘掉',
  removed: '已划掉',
};

/** One claim with its history, as the search and the bank show it. */
export function claimLine(c: ClaimView): string {
  const when =
    c.times > 1
      ? `${day(c.firstSeen)} 起，提到 ${c.times} 次，最近 ${day(c.reinforcedAt)}`
      : day(c.firstSeen);
  if (c.legacy) {
    const parts = [`- ${c.text}（旧的逐行记录）`, `  ${when}${c.quote ? `｜原话：「${c.quote}」` : ''}`];
    if (c.status !== 'active')
      parts.push(`  ${STATUS_ZH[c.status]}${c.supersededByText ? `：现在是「${c.supersededByText}」` : ''}`);
    return parts.join('\n');
  }
  const parts = [
    `- [${c.kind}|${c.salience ?? 'medium'}] ${c.text}`,
    `  ${c.quote ? `${SPEAKER_ZH[c.speaker ?? 'user']}：「${c.quote}」｜` : ''}${when}｜claim ${claimHex(c.id).slice(0, 8)}`,
  ];
  if (c.supersedesText) parts.push(`  取代了：「${c.supersedesText}」`);
  if (c.status !== 'active')
    parts.push(`  ${STATUS_ZH[c.status]}${c.supersededByText ? `：现在是「${c.supersededByText}」` : ''}`);
  return parts.join('\n');
}

/**
 * Today's note view (memory spec 2.4): one 核实摘录 section per run that made claims, each claim
 * as Muse lays it out. Rendered, not part of the note the assistant writes, never in a prompt.
 */
export function extractionSection(
  run: { readonly id: string; readonly startedAt: string },
  claims: readonly ClaimView[],
): string {
  const shown = claims.filter((c) => c.status !== 'retracted');
  if (shown.length === 0) return '';
  return [
    `## 核实摘录 ${hm(run.startedAt)}（run ${claimHex(run.id).slice(0, 8)}）`,
    '',
    ...shown.flatMap((c) => [
      `- [${c.kind}|${c.salience ?? 'medium'}] ${c.text}${c.status === 'active' ? '' : `（${STATUS_ZH[c.status]}）`}`,
      `  - claim: ${claimHex(c.id)}`,
      `  - quote: 「${c.quote ?? ''}」`,
      `  - sources: ${c.evidence.map(evidenceLabel).join(', ')}`,
    ]),
  ].join('\n');
}

// --- the bank (memory spec 2.4), from claims ---------------------------------------------------

export const BANK_NAMES = ['world', 'experience', 'opinions', 'reflections'] as const;
export type BankName = (typeof BANK_NAMES)[number];
export const BANK_FILES: Record<BankName, string> = {
  world: 'memory/bank/world.md',
  experience: 'memory/bank/experience.md',
  opinions: 'memory/bank/opinions.md',
  reflections: 'memory/bank/reflections.md',
};
const BANK_TITLES: Record<BankName, string> = {
  world: '# 事实（world）',
  experience: '# 经历（experience）',
  opinions: '# 观点和偏好（opinions）',
  reflections: '# 全部摘录（reflections）',
};
const BANK_OF: Record<Exclude<ClaimKind, 'correction'>, BankName> = {
  fact: 'world',
  boundary: 'world',
  event: 'experience',
  preference: 'opinions',
};

/** Which bank a claim goes to; a correction goes where the claim it supersedes went [Ours]. */
export function bankOf(c: ClaimView, byId: ReadonlyMap<string, ClaimView>): BankName {
  let cur: ClaimView | undefined = c;
  for (let i = 0; i < 20 && cur?.kind === 'correction' && cur.supersedes; i++) cur = byId.get(cur.supersedes);
  return cur && cur.kind !== 'correction' && cur.kind in BANK_OF
    ? BANK_OF[cur.kind as Exclude<ClaimKind, 'correction'>]
    : 'world';
}

const bankLine = (c: ClaimView) =>
  `- ${c.text}${c.status === 'superseded' ? `（已被取代：${c.supersededByText ?? '见新的一条'}）` : c.status === 'expired' ? '（已过期）' : ''}（来源：${c.evidence.map(evidenceLabel).join('、') || '无'}；claim ${claimHex(c.id).slice(0, 8)}）`;

/**
 * A bank file: world, experience and opinions hold the active claims of their kinds, newest
 * first; reflections every claim in time order, superseded ones marked. Legacy rows never.
 * (The MEMORY.md lines join the bank in phase 2.)
 */
export function bankBody(name: BankName, claims: readonly ClaimView[]): string {
  const mine = claims.filter((c) => !c.legacy && c.status !== 'retracted');
  const byId = new Map(mine.map((c) => [c.id, c]));
  const rows =
    name === 'reflections'
      ? [...mine].sort((a, b) => a.firstSeen.localeCompare(b.firstSeen))
      : mine
          .filter((c) => c.status === 'active' && bankOf(c, byId) === name)
          .sort((a, b) => b.reinforcedAt.localeCompare(a.reinforcedAt));
  return [
    BANK_TITLES[name],
    '',
    '由后台整理从对话和笔记里核实出来的记忆，每条带出处。系统维护，只能查看。',
    '',
    ...(rows.length ? rows.map(bankLine) : ['（还没有）']),
  ].join('\n');
}

// --- memory_explain (memory spec 4.4) ----------------------------------------------------------

export const memoryExplainArgsSchema = z
  .object({
    /** A claim id, a citation (MEMORY.md#L7) or a memory:// uri. */
    target: z.string().trim().max(200).nullish(),
    /** Or the words of the memory, to find it. */
    keywords: z.array(z.string().trim().min(1).max(40)).max(4).nullish(),
  })
  .refine((a) => Boolean(a.target) || Boolean(a.keywords?.length), 'target or keywords');
export type MemoryExplainArgs = z.infer<typeof memoryExplainArgsSchema>;

export interface ExplainedEvidence {
  readonly label: string;
  readonly at: string | null;
  readonly speaker: ClaimSpeaker | null;
  readonly text: string | null;
}

/** A claim explained: its words, its evidence, the chain both ways and its run. */
export function explainClaimText(o: {
  readonly claim: ClaimView;
  readonly evidence: readonly ExplainedEvidence[];
  readonly older: readonly ClaimView[];
  readonly newer: readonly ClaimView[];
  readonly run: { readonly id: string; readonly startedAt: string } | null;
}): string {
  const c = o.claim;
  if (c.status === 'retracted') return `claim ${claimHex(c.id)}：按你的要求忘掉了，内容已删除。`;
  const head = c.legacy
    ? [`claim ${claimHex(c.id)}（旧的逐行记录，ADR 0048）：${c.text}`]
    : [
        `claim ${claimHex(c.id)}：[${c.kind}|${c.salience ?? 'medium'}] ${c.text}`,
        `说话人：${c.speaker === 'assistant' ? '助理（这个人当时没有反对）' : '这个人自己'}；原话：「${c.quote ?? ''}」`,
      ];
  const lines = [
    ...head,
    `第一次记下：${day(c.firstSeen)} ${hm(c.firstSeen)}；最近一次再提到：${day(c.reinforcedAt)}（共 ${c.times} 次）；置信度 ${c.confidence.toFixed(2)}${c.validUntil ? `；${c.validUntil} 后失效` : ''}`,
    `状态：${c.status === 'active' ? '现在有效' : STATUS_ZH[c.status]}`,
  ];
  if (o.evidence.length) {
    lines.push('依据：');
    for (const e of o.evidence)
      lines.push(
        `- ${e.label}${e.at ? `（${day(e.at)} ${hm(e.at)}${e.speaker ? `，${e.speaker === 'user' ? '学生' : '助手'}` : ''}）` : ''}：${e.text === null ? '（已不在）' : `「${e.text}」`}`,
      );
  }
  for (const x of o.older)
    lines.push(`取代了：claim ${claimHex(x.id).slice(0, 8)}「${x.text}」（${day(x.firstSeen)}）`);
  for (const x of o.newer)
    lines.push(`被取代：claim ${claimHex(x.id).slice(0, 8)}「${x.text}」（${day(x.firstSeen)}）`);
  if (o.run)
    lines.push(
      `由后台整理 run ${claimHex(o.run.id).slice(0, 8)} 记下（${day(o.run.startedAt)} ${hm(o.run.startedAt)}）`,
    );
  return lines.join('\n');
}

export const NO_VERIFIED_SOURCE = '这条没有核实过的来源，是从文件这一行直接索引的。';

export interface ExplainedChange {
  readonly at: string;
  readonly source: 'chat' | 'you' | 'upkeep';
  readonly kind: string;
  readonly note: string | null;
}

/** A file line explained: where it is, who wrote or changed it, and the claim behind it. */
export function explainLineText(o: {
  readonly cite: string;
  readonly section: string | null;
  readonly body: string;
  readonly changes: readonly ExplainedChange[];
  readonly claim: string | null;
}): string {
  const lines = [`${o.cite}${o.section ? `（${o.section}）` : ''}：${o.body.trim()}`];
  const who = (c: ExplainedChange) =>
    c.source === 'you'
      ? '你自己在系统文件里改的'
      : c.source === 'chat'
        ? `助理在对话里记的${c.note ? `，你当时说：「${c.note}」` : ''}`
        : `后台整理${c.note ? `，理由：${c.note}` : ''}`;
  for (const c of o.changes)
    lines.push(`- ${day(c.at)} ${hm(c.at)} ${c.kind === 'replaced' ? '改成这样' : '写下'}：${who(c)}`);
  if (o.claim) lines.push(o.claim);
  else if (!o.changes.some((c) => c.source === 'chat' && c.note)) lines.push(NO_VERIFIED_SOURCE);
  return lines.join('\n');
}

/** Character pairs shared with the text, for picking relevant claims without an index [Ours]. */
export function bigramOverlap(a: string, b: string): number {
  const grams = (s: string) => {
    const t = s.replace(/\s+/g, '');
    const out = new Set<string>();
    for (let i = 0; i < t.length - 1; i++) out.add(t.slice(i, i + 2));
    return out;
  };
  const x = grams(a);
  if (x.size === 0) return 0;
  const y = grams(b);
  let n = 0;
  for (const g of x) if (y.has(g)) n++;
  return n / x.size;
}

/** memory_explain found nothing: said plainly, never guessed. */
export const EXPLAIN_NOTHING_REPLY =
  '我查了记忆，没找到这条的来源记录，所以说不出是从哪句话来的。你可以告诉我对不对，我改。';
export const MEMORY_GET_MISSING_REPLY = '没有找到这份记忆文件。';
/**
 * What explain found, for the model (`text`: ids, evidence, chain, run) and for the person
 * (`plain`: one sentence per item, no ids or scores), the reply when the written answer cannot be used.
 */
export interface Explained {
  readonly text: string;
  readonly plain: readonly string[];
}

/** A claim in one plain sentence: the day, their words, and whether it still holds. */
export function claimPlainText(c: ClaimView, newer: ClaimView | null): string {
  if (c.status === 'retracted') return '有一条按你的要求忘掉了，内容已删除。';
  const who = c.speaker === 'assistant' ? '我在对话里说' : '你说';
  const head = c.quote
    ? `${monthDay(c.firstSeen)}${who}「${c.quote}」`
    : `${monthDay(c.firstSeen)}我记下：${c.text}`;
  const again = c.times > 1 ? `，之后又提过 ${c.times - 1} 次（最近一次 ${monthDay(c.reinforcedAt)}）` : '';
  const now =
    c.status === 'active'
      ? '，现在仍然算数。'
      : c.status === 'superseded'
        ? `，后来改了${newer ? `（${monthDay(newer.firstSeen)}）：${newer.text}` : '。'}`
        : c.status === 'expired'
          ? '，已经过期。'
          : '。';
  return `${head}${again}${now}`;
}

/** A file line in one plain sentence: where it is, and the claim behind it or that it has none. */
export function linePlainText(path: string, line: number, body: string, claim: ClaimView | null): string {
  const where = `${path} 第 ${line} 行写着：${body.replace(/^\s*[-*•]\s*/, '')}`;
  return claim ? `${where}。它来自：${claimPlainText(claim, null)}` : `${where}。${NO_VERIFIED_SOURCE}`;
}

/** When the written answer cannot be used: what was found, in plain sentences. */
export const explainFallbackReply = (found: Explained) => `我查到的记录是这样的：\n${found.plain.join('\n')}`;
