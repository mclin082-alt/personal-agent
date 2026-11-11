import {
  type ArtifactKind,
  type ArtifactSummary,
  type ArtifactView,
  artifactExcerpt,
  MAX_ARTIFACT_BODY,
  MAX_ARTIFACT_TITLE,
  type WebSearchResult,
} from '@pa/domain';
import { type AppDb, withUserScope } from '../../platform/db.ts';
import type { UserScope } from '../../platform/scope.ts';
import * as repo from './repo.ts';

/**
 * Artifacts (Libraries tab): documents the assistant wrote for the student. The body is written
 * by the model; the source list is appended by the server from the search results, never by the
 * model (ADR 0025). The student can read, download and delete them.
 */
export interface Artifacts {
  create(
    scope: UserScope,
    input: {
      readonly messageId: string | null;
      readonly kind: ArtifactKind;
      readonly title: string;
      readonly body: string;
      readonly sources: readonly WebSearchResult[];
    },
  ): Promise<ArtifactView>;
  get(scope: UserScope, id: string): Promise<ArtifactView | null>;
  list(scope: UserScope): Promise<ArtifactSummary[]>;
  /** Summaries by id, for chat replies that present an artifact. Missing ids are left out. */
  summaries(scope: UserScope, ids: readonly string[]): Promise<Map<string, ArtifactSummary>>;
  remove(scope: UserScope, id: string): Promise<boolean>;
}

const LIST_LIMIT = 200;

function summary(r: repo.ArtifactRow): ArtifactSummary {
  return {
    id: r.id,
    kind: r.kind,
    title: r.title,
    excerpt: artifactExcerpt(r.body),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

const view = (r: repo.ArtifactRow): ArtifactView => ({ ...summary(r), body: r.body });

/** "## 参考来源" with numbered links, matching the [n] markers the writer was told to use. */
export function sourcesSection(sources: readonly WebSearchResult[]): string {
  if (sources.length === 0) return '';
  const clean = (t: string) => t.replace(/[[\]\r\n]/g, ' ').trim();
  const lines = sources.map((s, i) => {
    const label = clean(s.title) || clean(s.site ?? '') || s.url;
    const meta = [s.site, s.date].filter(Boolean).map((t) => clean(t as string));
    const tail = meta.length ? `（${meta.join('，')}）` : '';
    return /^https?:\/\//i.test(s.url)
      ? `${i + 1}. [${label}](${s.url})${tail}`
      : `${i + 1}. ${label}${tail}`;
  });
  return `\n\n## 参考来源\n\n${lines.join('\n')}`;
}

export function createArtifacts(opts: { appDb: AppDb; now?: () => Date }): Artifacts {
  const db = opts.appDb;
  const now = opts.now ?? (() => new Date());
  return {
    async create(scope, input) {
      const at = now();
      const body = (input.body.trim() + sourcesSection(input.sources)).slice(0, MAX_ARTIFACT_BODY);
      const row = await withUserScope(db, scope, (tx) =>
        repo.insertArtifact(scope, tx, {
          messageId: input.messageId,
          kind: input.kind,
          title: input.title.trim().slice(0, MAX_ARTIFACT_TITLE),
          body,
          sources: input.sources,
          createdAt: at,
          updatedAt: at,
        }),
      );
      return view(row);
    },
    async get(scope, id) {
      const row = await withUserScope(db, scope, (tx) => repo.getArtifact(scope, tx, id));
      return row ? view(row) : null;
    },
    async list(scope) {
      const rows = await withUserScope(db, scope, (tx) => repo.listArtifacts(scope, tx, LIST_LIMIT));
      return rows.map(summary);
    },
    async summaries(scope, ids) {
      const rows = await withUserScope(db, scope, (tx) => repo.artifactsByIds(scope, tx, ids));
      return new Map(rows.map((r) => [r.id, summary(r)]));
    },
    remove: (scope, id) => withUserScope(db, scope, (tx) => repo.deleteArtifact(scope, tx, id)),
  };
}
