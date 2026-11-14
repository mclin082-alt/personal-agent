import { describe, expect, it } from 'vitest';
import {
  buildProposalDraft,
  dedupeKey,
  type Extraction,
  extractionSchema,
  normalizeMessageText,
  sameTaskFields,
  taskFieldsSchema,
} from './understanding.ts';

const received = new Date('2026-11-04T02:00:00Z');
const good: Extraction = extractionSchema.parse({
  is_task: true,
  type: 'submit',
  title: '高数作业',
  due_at: '2026-11-06T23:59:00+08:00',
  location: null,
  requirements: '第三章习题',
  confidence: { type: 0.9, title: 0.9, due_at: 0.95, location: 0 },
  question: null,
});

describe('extractionSchema', () => {
  it('rejects unknown task types and out-of-range confidence', () => {
    expect(extractionSchema.safeParse({ ...good, type: 'pay' }).success).toBe(false);
    expect(
      extractionSchema.safeParse({ ...good, confidence: { ...good.confidence, title: 2 } }).success,
    ).toBe(false);
  });

  it('accepts a reply that leaves out optional fields and scores, treating them as unsure', () => {
    // The shape that failed on the live site (2026-11-11): no location, so no location score.
    const x = extractionSchema.parse({
      is_task: true,
      type: 'attend',
      title: '和导师 coffee chat',
      due_at: '2026-11-12T14:30:00+08:00',
      start_at: '2026-11-12T14:00:00+08:00',
      location: null,
      confidence: { type: 0.9, title: 0.9, due_at: 0.95, location: null },
    });
    expect(x.confidence.location).toBe(0);
    expect(x.requirements).toBeNull();
    expect(x.question).toBeNull();
    const bare = extractionSchema.parse({ is_task: true, title: '交报告' });
    expect(bare.type).toBeNull();
    expect(bare.due_at).toBeNull();
    expect(bare.confidence).toEqual({ type: 0, title: 0, due_at: 0, location: 0 });
  });

  it('trims text and turns blanks into null', () => {
    const x = extractionSchema.parse({ ...good, title: '  ', location: ' 教学楼 A101 ' });
    expect(x.title).toBeNull();
    expect(x.location).toBe('教学楼 A101');
  });
});

describe('buildProposalDraft', () => {
  it('builds a confident proposal', () => {
    const d = buildProposalDraft(good, received);
    expect(d).toMatchObject({
      kind: 'proposal',
      needsInfo: false,
      question: null,
      fields: { type: 'submit', title: '高数作业', dueAt: '2026-11-06T15:59:00.000Z', location: null },
    });
  });

  it('not a task', () => {
    expect(buildProposalDraft({ ...good, is_task: false }, received)).toEqual({ kind: 'not_task' });
  });

  it('asks when the deadline is missing, and never invents one', () => {
    const d = buildProposalDraft(
      { ...good, due_at: null, confidence: { ...good.confidence, due_at: 0.9 } },
      received,
    );
    expect(d).toMatchObject({ kind: 'proposal', needsInfo: true, question: '截止时间是什么时候？' });
    if (d.kind === 'proposal') {
      expect(d.fields.dueAt).toBeNull();
      expect(d.confidence.due_at).toBe(0);
    }
  });

  it('drops deadlines without an offset, malformed ones, and ones far in the past', () => {
    for (const due_at of ['2026-11-06T23:59:00', 'next friday', '2025-11-06T23:59:00+08:00']) {
      const d = buildProposalDraft({ ...good, due_at }, received);
      expect(d.kind === 'proposal' && d.fields.dueAt, due_at).toBeNull();
      expect(d.kind === 'proposal' && d.needsInfo, due_at).toBe(true);
    }
  });

  it('asks on low confidence and keeps the model question', () => {
    const d = buildProposalDraft(
      { ...good, confidence: { ...good.confidence, type: 0.4 }, question: '是要提交作业吗？' },
      received,
    );
    expect(d).toMatchObject({ needsInfo: true, question: '是要提交作业吗？' });
  });

  it('drops the question when nothing is missing', () => {
    expect(buildProposalDraft({ ...good, question: '还有别的吗？' }, received)).toMatchObject({
      question: null,
    });
  });
});

describe('dedup helpers', () => {
  it('dedupeKey ignores case, spaces and punctuation, and uses the Shanghai date', () => {
    const a = dedupeKey({ type: 'submit', title: '高数 作业！', dueAt: '2026-11-06T15:59:00.000Z' });
    const b = dedupeKey({ type: 'submit', title: '高数作业', dueAt: '2026-11-06T10:00:00.000Z' });
    expect(a).toBe(b);
    expect(a).toBe('submit|高数作业|2026-11-06');
    expect(dedupeKey({ type: 'attend', title: '高数作业', dueAt: null })).toBe('attend|高数作业|none');
  });

  it('keeps an appointment start only with a later end', () => {
    const coffee = extractionSchema.parse({
      ...good,
      type: 'attend',
      title: 'coffee chat',
      start_at: '2026-11-05T14:00:00+08:00',
      due_at: '2026-11-05T14:30:00+08:00',
    });
    const d = buildProposalDraft(coffee, received);
    expect(d.kind === 'proposal' && d.fields.startAt).toBe('2026-11-05T06:00:00.000Z');
    expect(d.kind === 'proposal' && d.fields.dueAt).toBe('2026-11-05T06:30:00.000Z');
    // An end before the start is impossible: the event keeps its start and drops the end.
    const reversed = buildProposalDraft({ ...coffee, start_at: '2026-11-05T15:00:00+08:00' }, received);
    expect(reversed).toMatchObject({
      fields: { startAt: '2026-11-05T07:00:00.000Z', dueAt: '2026-11-05T07:00:00.000Z' },
    });
    expect(buildProposalDraft(good, received)).toMatchObject({ fields: { startAt: null } });
  });

  it('two kinds (chat round 2): an event needs only its start, a task only its deadline', () => {
    const gym = extractionSchema.parse({
      ...good,
      kind: 'event',
      type: 'attend',
      title: '健身',
      start_at: '2026-11-14T10:00:00+08:00',
      due_at: null,
      confidence: { type: 0.9, title: 0.9, due_at: 0.9, location: 0 },
    });
    // Start only: stored as start = end, no question asked.
    expect(buildProposalDraft(gym, received)).toMatchObject({
      needsInfo: false,
      question: null,
      fields: { startAt: '2026-11-14T02:00:00.000Z', dueAt: '2026-11-14T02:00:00.000Z' },
    });
    // A model that puts an event's start in due_at: still the start.
    expect(
      buildProposalDraft({ ...gym, start_at: null, due_at: '2026-11-14T10:00:00+08:00' }, received),
    ).toMatchObject({ fields: { startAt: '2026-11-14T02:00:00.000Z' } });
    // No kind said: a start alone is an event.
    expect(buildProposalDraft({ ...gym, kind: null }, received)).toMatchObject({
      fields: { startAt: '2026-11-14T02:00:00.000Z' },
    });
    // An event with no time asks when it starts, not for a deadline.
    expect(
      buildProposalDraft({ ...gym, start_at: null, confidence: { ...gym.confidence, due_at: 0 } }, received),
    ).toMatchObject({ needsInfo: true, question: '什么时候开始？' });
    // A task never keeps a start.
    expect(
      buildProposalDraft({ ...good, kind: 'task', start_at: '2026-11-05T14:00:00+08:00' }, received),
    ).toMatchObject({ fields: { startAt: null } });
  });

  it('taskFieldsSchema rejects a start without a later end', () => {
    const base = { type: 'attend', title: 'x', location: null, requirements: null };
    const t = (startAt: string | null, dueAt: string | null) =>
      taskFieldsSchema.safeParse({ ...base, startAt, dueAt }).success;
    expect(t('2026-11-05T14:00:00+08:00', '2026-11-05T14:30:00+08:00')).toBe(true);
    expect(t('2026-11-05T14:30:00+08:00', '2026-11-05T14:00:00+08:00')).toBe(false);
    expect(t('2026-11-05T14:00:00+08:00', null)).toBe(false);
    // Start = end: an event whose end was not given (chat round 2).
    expect(t('2026-11-05T14:00:00+08:00', '2026-11-05T14:00:00+08:00')).toBe(true);
    // Old clients send no startAt at all.
    expect(taskFieldsSchema.parse({ ...base, dueAt: null }).startAt).toBeNull();
  });

  it('normalizeMessageText drops whitespace and folds full-width forms', () => {
    expect(normalizeMessageText('  高数作业\n\n周五　２３:５９ 交 ')).toBe('高数作业周五23:59交');
    expect(normalizeMessageText('高数作业，\n周五交')).toBe(normalizeMessageText('高数作业，周五交'));
  });

  it('sameTaskFields compares instants, not strings', () => {
    const f = {
      type: 'submit',
      title: 'x',
      dueAt: '2026-11-06T23:59:00+08:00',
      startAt: null,
      location: null,
      requirements: null,
    } as const;
    expect(sameTaskFields(f, { ...f, dueAt: '2026-11-06T15:59:00.000Z' })).toBe(true);
    expect(sameTaskFields(f, { ...f, location: 'A101' })).toBe(false);
  });
});
