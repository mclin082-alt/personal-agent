import {
  keywordScore,
  type OtherHit,
  rankHits,
  SEARCH_MAX_CONVERSATION_HITS,
  SEARCH_MAX_OTHER_HITS,
  type SearchMemoryArgs,
  type SearchResult,
  scopedExpired,
  shanghaiDate,
  shanghaiDayRange,
  snippet,
} from '@pa/domain';
import type { UserScope } from '../../platform/scope.ts';
import type { Artifacts } from '../artifacts/index.ts';
import type { Inbox } from '../inbox/index.ts';
import type { Memory } from '../memory/index.ts';
import type { Tasks } from '../tasks/index.ts';

/**
 * `search_memory` (ADR 0048, Muse's memory_search): one read-only search over what the person
 * and the assistant said, what memory holds and held, the pages, the nightly reviews, and the
 * workspace (Library documents, goals). Only the caller's own data; every module reads it under
 * the caller's scope.
 */
export interface Recall {
  /** `messageId`: the message being answered, left out of the results. */
  search(scope: UserScope, args: SearchMemoryArgs, messageId?: string | null): Promise<SearchResult>;
}

/** Library documents read in full; a person has few, and their bodies are short. */
const MAX_DOCUMENTS = 40;

export function createRecall(o: {
  readonly inbox: Pick<Inbox, 'search'>;
  readonly memory: Pick<Memory, 'search'>;
  readonly artifacts?: Pick<Artifacts, 'list' | 'get'> | null;
  readonly tasks?: Pick<Tasks, 'listGoals'> | null;
  readonly now?: () => Date;
}): Recall {
  const now = o.now ?? (() => new Date());
  return {
    async search(scope, args, messageId = null) {
      const range = {
        from: args.after ? shanghaiDayRange(args.after).from : null,
        to: args.before ? shanghaiDayRange(args.before).to : null,
      };
      const inRange = (iso: string) =>
        (!range.from || Date.parse(iso) >= range.from.getTime()) &&
        (!range.to || Date.parse(iso) < range.to.getTime());
      const [conversation, memory, documents, goals] = await Promise.all([
        o.inbox.search(scope, args.keywords, range, SEARCH_MAX_CONVERSATION_HITS, messageId),
        o.memory.search(scope, args),
        (async (): Promise<OtherHit[]> => {
          if (!o.artifacts) return [];
          const list = (await o.artifacts.list(scope)).slice(0, MAX_DOCUMENTS);
          const out: OtherHit[] = [];
          for (const a of list) {
            if (!inRange(a.updatedAt)) continue;
            const full = await o.artifacts.get(scope, a.id);
            const text = `${a.title}\n${full?.body ?? a.excerpt}`;
            const score = keywordScore(text, args.keywords);
            if (score > 0)
              out.push({
                where: 'document',
                label: `资料库：${a.title}`,
                at: a.updatedAt,
                text: snippet(full?.body ?? a.excerpt, args.keywords, 400),
                score,
              });
          }
          return out;
        })(),
        (async (): Promise<OtherHit[]> => {
          if (!o.tasks) return [];
          return (await o.tasks.listGoals(scope)).flatMap((g) => {
            const text = [g.plan.title, ...g.plan.items.map((i) => i.title)].join('；');
            const score = keywordScore(text, args.keywords);
            return score > 0 && inRange(g.createdAt)
              ? [
                  {
                    where: 'goal' as const,
                    label: `目标：${g.plan.title}（${g.status}，到 ${g.plan.endDate}）`,
                    at: g.createdAt,
                    text: snippet(text, args.keywords, 300),
                    score,
                  },
                ]
              : [];
          });
        })(),
      ]);
      // Muse 1.2: a scoped rule past its last day is history, not a current rule.
      const today = shanghaiDate(now());
      const marked = memory
        .filter((h) => h.score > 0)
        .map((h) => (scopedExpired(h.text, today) ? { ...h, label: `${h.label}（已过期，不再有效）` } : h));
      const other = rankHits([...marked, ...documents, ...goals]).slice(0, SEARCH_MAX_OTHER_HITS);
      return { conversation, other };
    },
  };
}
