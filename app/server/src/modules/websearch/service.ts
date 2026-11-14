import { shanghaiDate, type WebSearchResult } from '@pa/domain';
import { z } from 'zod';

/**
 * Web search for the `web_search` chat tool (N15, docs/design/agent/tools.md). Provider: DeepSeek
 * Search API, chosen by the owner as the cheapest (docs/research/web-search-apis-2026-11.md); it
 * sits behind this interface so another provider is one new client. Nothing here sees a user id,
 * and the query is never logged: it can say what a student is looking for.
 */
export type WebSearchOutcome =
  | { readonly ok: true; readonly results: readonly WebSearchResult[] }
  | { readonly ok: false; readonly error: 'unavailable' };

export interface WebSearch {
  /** Provider name, recorded in usage rows. */
  readonly provider: string;
  search(query: string): Promise<WebSearchOutcome>;
}

export interface DeepSeekSearchOptions {
  readonly apiKey: string;
  readonly baseUrl?: string;
  readonly count?: number;
  readonly timeoutMs?: number;
  readonly fetch?: typeof fetch;
}

const MAX_TEXT = 500;

const responseSchema = z.object({
  results: z
    .array(
      z.object({
        title: z.string().nullish(),
        url: z.string(),
        site_name: z.string().nullish(),
        summary: z.string().nullish(),
        snippet: z.string().nullish(),
        date: z.string().nullish(),
      }),
    )
    .default([]),
});

function toDate(s: string | null | undefined): string | null {
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : shanghaiDate(new Date(t));
}

/** DeepSeek Search: POST {baseUrl}/v1/tools/search with {query, count}. Billed only for non-empty results. */
export function createDeepSeekSearch(opts: DeepSeekSearchOptions): WebSearch {
  const doFetch = opts.fetch ?? fetch;
  const url = `${(opts.baseUrl ?? 'https://api.deepseek.com').replace(/\/$/, '')}/v1/tools/search`;
  const count = opts.count ?? 6;
  const timeoutMs = opts.timeoutMs ?? 10_000;
  return {
    provider: 'deepseek-search',
    async search(query) {
      try {
        const res = await doFetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${opts.apiKey}` },
          body: JSON.stringify({ query: query.slice(0, 128), count }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) return { ok: false, error: 'unavailable' };
        const parsed = responseSchema.safeParse(await res.json().catch(() => null));
        if (!parsed.success) return { ok: false, error: 'unavailable' };
        const results = parsed.data.results
          .filter((r) => /^https?:\/\//.test(r.url))
          .map((r) => ({
            title: (r.title ?? r.site_name ?? r.url).trim(),
            url: r.url,
            site: r.site_name?.trim() || null,
            text: (r.summary || r.snippet || '').trim().slice(0, MAX_TEXT),
            date: toDate(r.date),
          }))
          .filter((r) => r.text);
        return { ok: true, results };
      } catch {
        return { ok: false, error: 'unavailable' };
      }
    },
  };
}
