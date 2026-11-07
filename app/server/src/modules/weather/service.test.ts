import { describe, expect, it } from 'vitest';
import { createWeather } from './service.ts';

const GEO = { results: [{ name: '北京', latitude: 39.9, longitude: 116.4 }] };
const FORECAST = {
  daily: {
    time: ['2026-11-04', '2026-11-05', '2026-11-06'],
    weather_code: [0, 63, 3],
    temperature_2m_max: [10, 8, 9],
    temperature_2m_min: [2, 1, 3],
    precipitation_probability_max: [0, 80, 10],
  },
};
const NOW = new Date('2026-11-04T02:00:00Z'); // Wed 10:00 Shanghai

function fakeFetch(handlers: { geo?: unknown; forecast?: unknown; fail?: boolean }) {
  const urls: string[] = [];
  const f = (async (input: string | URL | Request) => {
    const url = String(input);
    urls.push(url);
    if (handlers.fail) return new Response('no', { status: 503 });
    const body = url.includes('geocoding') ? (handlers.geo ?? GEO) : (handlers.forecast ?? FORECAST);
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  return { f, urls };
}

describe('weather service', () => {
  it('returns the requested day and caches by place', async () => {
    const { f, urls } = fakeFetch({});
    const w = createWeather({ fetch: f });
    const r = await w.forecast('北京', 'tomorrow', NOW);
    expect(r).toMatchObject({
      ok: true,
      value: { city: '北京', date: '2026-11-05', code: 63, rainChance: 80 },
    });
    await w.forecast('北京', 'today', NOW);
    expect(urls).toHaveLength(2); // one geocode, one forecast; the second question hit the cache
  });

  it('matches by date, so a stale cache never answers for the wrong day', async () => {
    const { f } = fakeFetch({});
    const w = createWeather({ fetch: f });
    await w.forecast('北京', 'today', NOW);
    const nextDay = new Date(NOW.getTime() + 86_400_000);
    const r = await w.forecast('北京', 'today', nextDay);
    expect(r).toMatchObject({ ok: true, value: { date: '2026-11-05' } });
  });

  it('unknown city and provider failure are reported, never invented', async () => {
    expect(await createWeather({ fetch: fakeFetch({ geo: {} }).f }).forecast('火星', 'today', NOW)).toEqual({
      ok: false,
      error: 'city_unknown',
    });
    expect(
      await createWeather({ fetch: fakeFetch({ fail: true }).f }).forecast('北京', 'today', NOW),
    ).toEqual({
      ok: false,
      error: 'unavailable',
    });
  });

  it('a day beyond the forecast is unavailable', async () => {
    const { f } = fakeFetch({});
    const r = await createWeather({ fetch: f }).forecast(
      '北京',
      'day_after',
      new Date('2026-11-06T02:00:00Z'),
    );
    expect(r).toEqual({ ok: false, error: 'unavailable' });
  });
});
