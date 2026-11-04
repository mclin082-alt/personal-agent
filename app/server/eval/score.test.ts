import { buildProposalDraft, extractionSchema } from '@pa/domain';
import { describe, expect, it } from 'vitest';
import { scoreDraft, summarize } from './score.ts';

const at = new Date('2026-11-04T02:00:00Z');
const draft = (over: object) =>
  buildProposalDraft(
    extractionSchema.parse({
      is_task: true,
      type: 'attend',
      title: '英语听力',
      due_at: '2026-11-05T14:00:00+08:00',
      location: '教学楼A201',
      requirements: null,
      confidence: { type: 0.9, title: 0.9, due_at: 0.9, location: 0.9 },
      question: null,
      ...over,
    }),
    at,
  );
const expected = {
  is_task: true,
  type: 'attend',
  due_at: '2026-11-05T14:00:00+08:00',
  location: 'A201',
} as const;

describe('eval scoring', () => {
  it('scores a correct extraction', () => {
    expect(scoreDraft(draft({}), expected)).toEqual({
      isTask: true,
      type: true,
      dueAt: true,
      location: true,
      all: true,
    });
  });

  it('marks a wrong deadline and a missing place', () => {
    const s = scoreDraft(draft({ due_at: '2026-11-05T15:00:00+08:00', location: null }), expected);
    expect(s).toMatchObject({ dueAt: false, location: false, all: false, type: true });
  });

  it('not-a-task both ways, and a failed call', () => {
    const none = { is_task: false, type: null, due_at: null, location: null } as const;
    expect(scoreDraft(draft({ is_task: false }), none).all).toBe(true);
    expect(scoreDraft(draft({}), none).all).toBe(false);
    expect(scoreDraft(draft({ is_task: false }), expected).all).toBe(false);
    expect(scoreDraft(null, expected).all).toBe(false);
  });

  it('summarizes rates', () => {
    const ok = scoreDraft(draft({}), expected);
    const bad = scoreDraft(null, expected);
    expect(summarize([ok, bad])).toEqual({
      n: 2,
      isTask: 0.5,
      type: 0.5,
      dueAt: 0.5,
      location: 0.5,
      all: 0.5,
    });
  });
});
