import { shanghaiDate, type WeatherDay, type WeatherResult } from '@pa/domain';
import { z } from 'zod';

/**
 * Weather lookup (chat tool `get_weather`, docs/design/agent/tools.md). Pilot provider: Open-Meteo
 * (no key). Its free tier is for non-commercial use and reachability from mainland China is not
 * verified, so the provider sits behind this interface and can be replaced without touching callers.
 * Weather is not personal data: nothing here sees a user id, and the cache is shared.
 */
export type WeatherOutcome =
  | { readonly ok: true; readonly value: WeatherResult }
  | { readonly ok: false; readonly error: 'city_unknown' | 'unavailable' };

export interface Weather {
  forecast(city: string, day: WeatherDay, now: Date): Promise<WeatherOutcome>;
}

export interface WeatherOptions {
  readonly geocodeUrl?: string;
  readonly forecastUrl?: string;
  readonly timeoutMs?: number;
  readonly fetch?: typeof fetch;
}

const SOURCE = 'Open-Meteo';
const FORECAST_TTL_MS = 30 * 60_000;
const GEOCODE_TTL_MS = 24 * 3_600_000;
const MAX_CACHE = 500;

const geocodeSchema = z.object({
  results: z.array(z.object({ name: z.string(), latitude: z.number(), longitude: z.number() })).optional(),
});
const forecastSchema = z.object({
  daily: z.object({
    time: z.array(z.string()),
    weather_code: z.array(z.number().nullable()),
    temperature_2m_max: z.array(z.number().nullable()),
    temperature_2m_min: z.array(z.number().nullable()),
    precipitation_probability_max: z.array(z.number().nullable()).optional(),
  }),
});

const DAY_INDEX: Record<WeatherDay, number> = { today: 0, tomorrow: 1, day_after: 2 };

class Cache<V> {
  private readonly m = new Map<string, { v: V; at: number }>();
  constructor(private readonly ttlMs: number) {}
  get(key: string, now: number): V | undefined {
    const e = this.m.get(key);
    return e && now - e.at < this.ttlMs ? e.v : undefined;
  }
  set(key: string, v: V, now: number): void {
    if (this.m.size >= MAX_CACHE) this.m.clear();
    this.m.set(key, { v, at: now });
  }
}

interface Place {
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
}

export function createWeather(opts: WeatherOptions = {}): Weather {
  const doFetch = opts.fetch ?? fetch;
  const geocodeUrl = opts.geocodeUrl ?? 'https://geocoding-api.open-meteo.com/v1/search';
  const forecastUrl = opts.forecastUrl ?? 'https://api.open-meteo.com/v1/forecast';
  const timeoutMs = opts.timeoutMs ?? 5000;
  const places = new Cache<Place | null>(GEOCODE_TTL_MS);
  const forecasts = new Cache<WeatherResult[]>(FORECAST_TTL_MS);

  async function getJson(url: string): Promise<unknown> {
    const res = await doFetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`weather http ${res.status}`);
    return res.json();
  }

  async function locate(city: string, now: number): Promise<Place | null> {
    const key = city.toLowerCase();
    const hit = places.get(key, now);
    if (hit !== undefined) return hit;
    const q = new URLSearchParams({ name: city, count: '1', language: 'zh', format: 'json' });
    const parsed = geocodeSchema.parse(await getJson(`${geocodeUrl}?${q}`));
    const first = parsed.results?.[0] ?? null;
    places.set(key, first, now);
    return first;
  }

  async function days(place: Place, now: number): Promise<WeatherResult[]> {
    const key = `${place.latitude.toFixed(2)},${place.longitude.toFixed(2)}`;
    const hit = forecasts.get(key, now);
    if (hit) return hit;
    const q = new URLSearchParams({
      latitude: String(place.latitude),
      longitude: String(place.longitude),
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
      timezone: 'Asia/Shanghai',
      forecast_days: '3',
    });
    const d = forecastSchema.parse(await getJson(`${forecastUrl}?${q}`)).daily;
    const out: WeatherResult[] = [];
    d.time.forEach((date, i) => {
      const code = d.weather_code[i];
      const max = d.temperature_2m_max[i];
      const min = d.temperature_2m_min[i];
      if (code == null || max == null || min == null) return;
      out[i] = {
        city: place.name,
        date,
        code,
        tempMax: max,
        tempMin: min,
        rainChance: d.precipitation_probability_max?.[i] ?? null,
        fetchedAt: new Date(now),
        source: SOURCE,
      };
    });
    forecasts.set(key, out, now);
    return out;
  }

  return {
    async forecast(city, day, now) {
      try {
        const place = await locate(city.trim(), now.getTime());
        if (!place) return { ok: false, error: 'city_unknown' };
        // Match by date, so a forecast cached before midnight never answers for the wrong day.
        const target = shanghaiDate(new Date(now.getTime() + DAY_INDEX[day] * 86_400_000));
        const value = (await days(place, now.getTime())).find((w) => w?.date === target);
        return value ? { ok: true, value } : { ok: false, error: 'unavailable' };
      } catch {
        // Never log the city: it can reveal where the student is.
        return { ok: false, error: 'unavailable' };
      }
    },
  };
}
