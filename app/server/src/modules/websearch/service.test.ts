import { describe, expect, it } from 'vitest';
import { createDeepSeekSearch } from './service.ts';

function scripted(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { calls, fetchFn };
}

describe('DeepSeek search client', () => {
  it('posts the query and maps results', async () => {
    const { calls, fetchFn } = scripted(200, {
      results: [
        {
          title: '2026年考研报名公告',
          url: 'https://example.edu.cn/a',
          site_name: 'example.edu.cn',
          summary: '网上报名时间为10月16日至27日',
          snippet: '短',
          date: '2026-01-22T16:00:00+00:00',
        },
        { title: 'no text', url: 'https://example.com/b', summary: '', snippet: '' },
        { title: 'bad url', url: 'javascript:alert(1)', summary: 'x' },
      ],
    });
    const search = createDeepSeekSearch({ apiKey: 'k', fetch: fetchFn });
    const out = await search.search('考研报名时间');
    expect(calls[0]?.url).toBe('https://api.deepseek.com/v1/tools/search');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ query: '考研报名时间', count: 6 });
    expect(out).toEqual({
      ok: true,
      results: [
        {
          title: '2026年考研报名公告',
          url: 'https://example.edu.cn/a',
          site: 'example.edu.cn',
          text: '网上报名时间为10月16日至27日',
          date: '2026-01-23',
        },
      ],
    });
  });

  it('reports failures without throwing', async () => {
    const http = createDeepSeekSearch({ apiKey: 'k', fetch: scripted(402, {}).fetchFn });
    expect(await http.search('q')).toEqual({ ok: false, error: 'unavailable' });
    const bad = createDeepSeekSearch({ apiKey: 'k', fetch: scripted(200, { results: 'nope' }).fetchFn });
    expect(await bad.search('q')).toEqual({ ok: false, error: 'unavailable' });
    const down = createDeepSeekSearch({
      apiKey: 'k',
      fetch: (async () => {
        throw new TypeError('network');
      }) as unknown as typeof fetch,
    });
    expect(await down.search('q')).toEqual({ ok: false, error: 'unavailable' });
  });
});
