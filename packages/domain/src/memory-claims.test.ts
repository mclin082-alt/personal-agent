import { describe, expect, it } from 'vitest';
import {
  bankBody,
  type ClaimView,
  claimStatusAfter,
  claimValidUntil,
  type ExtractionContext,
  extractionSection,
  MAX_CLAIMS_PER_RUN,
  parseClaimId,
  validateExtraction,
} from './memory-claims.ts';
import { indexLines, parseCitation } from './memory-entries.ts';

// Every sample here is made up (AGENTS.md: no real conversations or memory in tests).
const M1 = '11111111-1111-4111-8111-111111111111';
const M2 = '22222222-2222-4222-8222-222222222222';
const OTHER = '99999999-9999-4999-8999-999999999999';
const ACTIVE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const DONE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const ctx: ExtractionContext = {
  messages: new Map([
    [M1, { speaker: 'user', text: '工作日早上回短一点，我室友小周说我太啰嗦' }],
    [M2, { speaker: 'assistant', text: '好的，以后工作日早上我只给结论。' }],
  ]),
  lines: new Map([['memory/2026-12-08.md#L1', '- 09:10 早上要赶早八']]),
  active: new Set([ACTIVE]),
  said: ['工作日早上回短一点，我室友小周说我太啰嗦'],
  today: '2026-12-08',
};
const add = (over: Record<string, unknown> = {}) => ({
  op: 'add',
  kind: 'preference',
  salience: 'medium',
  text: '工作日早上希望回复简短。',
  quote: '工作日早上回短一点',
  speaker: 'user',
  evidence: [{ type: 'message', id: M1 }],
  ...over,
});

describe('the entry index', () => {
  it('indexes every content line with its number and heading; headings, blanks and comments are not entries', () => {
    const body = '## 事实\n- 在成都读研（12月1日）\n\n<!-- note -->\n## 偏好\n- 早上回短一点（12月8日）';
    expect(indexLines(body)).toEqual([
      { line: 2, section: '事实', body: '- 在成都读研（12月1日）' },
      { line: 6, section: '偏好', body: '- 早上回短一点（12月8日）' },
    ]);
  });
  it('reads citations in the three forms Muse uses', () => {
    expect(parseCitation('MEMORY.md#L7')).toEqual({ path: 'MEMORY.md', from: 7, to: 7 });
    expect(parseCitation('memory/2026-12-07.md#L12-L15')).toEqual({
      path: 'memory/2026-12-07.md',
      from: 12,
      to: 15,
    });
    expect(parseCitation('memory://md:MEMORY.md:15')).toEqual({ path: 'MEMORY.md', from: 15, to: 15 });
    expect(parseCitation('USER.md')).toEqual({ path: 'USER.md', from: null, to: null });
    expect(parseCitation('not a file')).toBeNull();
  });
});

describe('claim status: one function decides', () => {
  it('active ends as superseded, expired or retracted; nothing returns to active', () => {
    expect(claimStatusAfter('active', 'supersede')).toEqual({ status: 'superseded', blank: false });
    expect(claimStatusAfter('active', 'expire')).toEqual({ status: 'expired', blank: false });
    expect(claimStatusAfter('superseded', 'supersede')).toBeNull();
    expect(claimStatusAfter('superseded', 'expire')).toBeNull();
    expect(claimStatusAfter('retracted', 'retract')).toBeNull();
    expect(claimStatusAfter('expired', 'supersede')).toBeNull();
  });
  it('retracting blanks the text and the quote, from any status', () => {
    expect(claimStatusAfter('superseded', 'retract')).toEqual({ status: 'retracted', blank: true });
    expect(claimStatusAfter('removed', 'retract')).toEqual({ status: 'retracted', blank: true });
  });
  it('claim ids are read as 32 hex or a uuid', () => {
    expect(parseClaimId(ACTIVE.replace(/-/g, ''))).toBe(ACTIVE);
    expect(parseClaimId(`claim: ${ACTIVE}`)).toBe(ACTIVE);
    expect(parseClaimId('#3')).toBeNull();
  });
});

describe('extraction: the server checks every item', () => {
  it('keeps a claim whose quote is word for word in its message, with confidence by speaker', () => {
    const r = validateExtraction([add()], ctx);
    expect(r.dropped).toEqual([]);
    expect(r.ops).toEqual([
      expect.objectContaining({ op: 'add', index: 0, confidence: 0.9, quote: '工作日早上回短一点' }),
    ]);
  });
  it('drops each bad item with its reason, and keeps the rest', () => {
    const r = validateExtraction(
      [
        add({ quote: '早上别回我' }), // not in the message
        add({ evidence: [{ type: 'message', id: OTHER }] }), // another person's message is not in the map
        add({ text: '支付密码是 135790', quote: '回短一点' }), // a forbidden value
        add({ speaker: 'assistant' }), // the quote is the student's
        add({ text: '小周是他的好朋友。', quote: '我室友小周' }), // a relation word they never said
        {
          op: 'supersede',
          claim: DONE,
          kind: 'correction',
          salience: 'high',
          text: 'x',
          quote: '回短一点',
          speaker: 'user',
          evidence: [`message:${M1}`],
        },
        { op: 'reinforce', claim: ACTIVE, evidence: [`message:${M1}`] },
        'not an object',
        add({
          kind: 'fact',
          text: '早上要赶早八。',
          quote: '要赶早八',
          speaker: 'assistant',
          evidence: ['memory/2026-12-08.md#L1'],
        }),
      ],
      ctx,
    );
    expect(r.dropped.map((d) => [d.index, d.reason])).toEqual([
      [0, 'quote_not_in_evidence'],
      [1, 'evidence_missing'],
      [2, 'sensitive'],
      [3, 'speaker_mismatch'],
      [4, 'relation_not_said'],
      [5, 'not_active'],
      [7, 'invalid'],
    ]);
    expect(r.ops.map((o) => [o.index, o.op])).toEqual([
      [6, 'reinforce'],
      [8, 'add'],
    ]);
    // A note line is evidence too; the quote must be in that line then.
    expect(r.ops[1]).toMatchObject({
      confidence: 0.6,
      evidence: [{ type: 'line', path: 'memory/2026-12-08.md', line: 1 }],
    });
  });
  it('cuts more than 20 claims to 20, and names one claim at most once a run', () => {
    const r = validateExtraction(
      Array.from({ length: 25 }, () => add()),
      ctx,
    );
    expect(r.ops).toHaveLength(MAX_CLAIMS_PER_RUN);
    expect(r.dropped.filter((d) => d.reason === 'over_limit')).toHaveLength(5);
    const twice = validateExtraction(
      [
        { op: 'reinforce', claim: ACTIVE, evidence: [`message:${M1}`] },
        { op: 'reinforce', claim: ACTIVE, evidence: [`message:${M1}`] },
      ],
      ctx,
    );
    expect(twice.dropped).toEqual([{ index: 1, op: 'reinforce', reason: 'not_active' }]);
  });
  it('sets valid_until from a scope or an event day', () => {
    expect(
      claimValidUntil(
        'boundary',
        '期末周内别发长消息（范围：期末周；2026年12月20日后失效）',
        '',
        '2026-12-08',
      ),
    ).toBe('2026-12-20');
    expect(claimValidUntil('event', '12月16日去上海面试。', '', '2026-12-08')).toBe('2026-12-16');
    expect(claimValidUntil('event', '1月5日回家。', '', '2026-12-08')).toBe('2027-01-05');
    expect(claimValidUntil('preference', '12月16日以后都早起。', '', '2026-12-08')).toBeNull();
  });
});

const view = (over: Partial<ClaimView>): ClaimView => ({
  id: ACTIVE,
  kind: 'preference',
  salience: 'medium',
  text: '工作日早上希望回复简短。',
  quote: '工作日早上回短一点',
  speaker: 'user',
  evidence: [{ type: 'message', id: M1 }],
  status: 'active',
  confidence: 0.9,
  supersedes: null,
  supersededBy: null,
  supersedesText: null,
  supersededByText: null,
  times: 1,
  firstSeen: '2026-12-08T02:30:00.000Z',
  reinforcedAt: '2026-12-08T02:30:00.000Z',
  validUntil: null,
  runId: DONE,
  legacy: false,
  file: null,
  page: null,
  section: null,
  source: null,
  ...over,
});

describe('render', () => {
  it("today's note shows each run's 核实摘录 with the claim id, quote and sources, as Muse lays it out", () => {
    const text = extractionSection({ id: DONE, startedAt: '2026-12-08T02:30:00.000Z' }, [
      view({
        evidence: [
          { type: 'message', id: M1 },
          { type: 'line', path: 'memory/2026-12-08.md', line: 1 },
        ],
      }),
      view({ id: OTHER, status: 'retracted', text: '' }),
    ]);
    expect(text).toBe(
      [
        '## 核实摘录 10:30（run bbbbbbbb）',
        '',
        '- [preference|medium] 工作日早上希望回复简短。',
        '  - claim: aaaaaaaaaaaa4aaa8aaaaaaaaaaaaaaa',
        '  - quote: 「工作日早上回短一点」',
        `  - sources: message:${M1}, memory/2026-12-08.md#L1`,
      ].join('\n'),
    );
  });
  it('the bank puts each kind in its file; a correction goes where the old one was; reflections lists superseded ones marked; legacy never', () => {
    const old = view({
      id: M1,
      status: 'superseded',
      supersededBy: M2,
      supersededByText: '早上详细点也行。',
    });
    const fix = view({
      id: M2,
      kind: 'correction',
      text: '早上详细点也行。',
      supersedes: M1,
      firstSeen: '2026-12-09T02:30:00.000Z',
    });
    const fact = view({ id: OTHER, kind: 'fact', text: '在成都读研。' });
    const legacy = view({ id: DONE, kind: 'experience', text: '旧的一条。', legacy: true });
    const all = [old, fix, fact, legacy];
    expect(bankBody('opinions', all)).toContain('- 早上详细点也行。');
    expect(bankBody('opinions', all)).not.toContain('工作日早上希望回复简短');
    expect(bankBody('world', all)).toContain('- 在成都读研。');
    const reflections = bankBody('reflections', all);
    expect(reflections).toContain('- 工作日早上希望回复简短。（已被取代：早上详细点也行。）');
    expect(reflections.indexOf('工作日早上')).toBeLessThan(reflections.indexOf('- 早上详细点也行。'));
    for (const b of ['world', 'experience', 'opinions', 'reflections'] as const)
      expect(bankBody(b, all)).not.toContain('旧的一条');
  });
});
