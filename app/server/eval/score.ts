import type { ProposalDraft } from '@pa/domain';

/** Scoring for the extraction evaluation (architecture §7). Pure; unit-tested. */
export interface Expected {
  readonly is_task: boolean;
  readonly type: 'submit' | 'attend' | 'collect' | null;
  /** ISO 8601 with offset, or null when the notice gives no deadline. */
  readonly due_at: string | null;
  /** A substring the extracted location must contain, or null when there is none. */
  readonly location: string | null;
}

export interface Score {
  readonly isTask: boolean;
  readonly type: boolean;
  readonly dueAt: boolean;
  readonly location: boolean;
  /** All four right. */
  readonly all: boolean;
}

export function scoreDraft(draft: ProposalDraft | null, e: Expected): Score {
  if (!draft) return { isTask: false, type: false, dueAt: false, location: false, all: false };
  if (draft.kind === 'not_task' || !e.is_task) {
    const ok = (draft.kind === 'not_task') === !e.is_task;
    return { isTask: ok, type: ok, dueAt: ok, location: ok, all: ok };
  }
  const f = draft.fields;
  const type = !draft.confidence.type ? e.type === null : f.type === e.type;
  const dueAt =
    e.due_at === null
      ? f.dueAt === null
      : f.dueAt !== null && Math.abs(new Date(f.dueAt).getTime() - new Date(e.due_at).getTime()) < 60_000;
  const location = e.location === null ? true : (f.location ?? '').includes(e.location);
  return { isTask: true, type, dueAt, location, all: type && dueAt && location };
}

export interface Summary {
  readonly n: number;
  readonly isTask: number;
  readonly type: number;
  readonly dueAt: number;
  readonly location: number;
  readonly all: number;
}

export function summarize(scores: readonly Score[]): Summary {
  const rate = (k: keyof Score) => (scores.length ? scores.filter((s) => s[k]).length / scores.length : 0);
  return {
    n: scores.length,
    isTask: rate('isTask'),
    type: rate('type'),
    dueAt: rate('dueAt'),
    location: rate('location'),
    all: rate('all'),
  };
}
