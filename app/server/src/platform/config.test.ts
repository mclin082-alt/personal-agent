import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config.ts';

const urls = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  APP_DATABASE_URL: 'postgres://pa_app:p@localhost:5432/db',
  SYSTEM_DATABASE_URL: 'postgres://pa_system:p@localhost:5432/db',
};

describe('loadConfig', () => {
  it('applies defaults when only the database URLs are set', () => {
    const c = loadConfig(urls);
    expect(c.PORT).toBe(3000);
    expect(c.LOG_LEVEL).toBe('info');
    expect(c.WORKER_STALE_AFTER_SECONDS).toBe(180);
    expect(c.REGISTRATION_MODE).toBe('invite');
    expect(c.GUEST_MESSAGE_LIMIT).toBe(20);
    expect(c.GUEST_PER_IP_DAILY).toBe(50);
    expect(c.GUEST_TTL_DAYS).toBe(21);
    expect(c.COOKIE_SECURE).toBe(true);
    expect(c.SESSION_TTL_DAYS).toBe(30);
  });

  it('refuses to start without DATABASE_URL', () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });

  it('refuses to start without the pa_app and pa_system URLs', () => {
    expect(() => loadConfig({ DATABASE_URL: urls.DATABASE_URL })).toThrow(/APP_DATABASE_URL/);
    expect(() => loadConfig({ DATABASE_URL: urls.DATABASE_URL })).toThrow(/SYSTEM_DATABASE_URL/);
  });

  it('parses COOKIE_SECURE and REGISTRATION_MODE', () => {
    const c = loadConfig({ ...urls, COOKIE_SECURE: 'false', REGISTRATION_MODE: 'open' });
    expect(c.COOKIE_SECURE).toBe(false);
    expect(c.REGISTRATION_MODE).toBe('open');
    expect(() => loadConfig({ ...urls, REGISTRATION_MODE: 'public' })).toThrow(/REGISTRATION_MODE/);
  });

  it('rejects invalid values without echoing them', () => {
    try {
      loadConfig({ ...urls, DATABASE_URL: 'mysql://secret-host/db', PORT: '99999' });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      const msg = (err as Error).message;
      expect(msg).toMatch(/DATABASE_URL/);
      expect(msg).toMatch(/PORT/);
      expect(msg).not.toContain('secret-host');
    }
  });

  it('parses MODEL_EXTRA_BODY as a JSON object and rejects anything else', () => {
    expect(loadConfig(urls).MODEL_EXTRA_BODY).toBeUndefined();
    expect(loadConfig({ ...urls, MODEL_EXTRA_BODY: '' }).MODEL_EXTRA_BODY).toBeUndefined();
    expect(loadConfig({ ...urls, MODEL_EXTRA_BODY: '{"enable_thinking":false}' }).MODEL_EXTRA_BODY).toEqual({
      enable_thinking: false,
    });
    expect(() => loadConfig({ ...urls, MODEL_EXTRA_BODY: '[1]' })).toThrow(/MODEL_EXTRA_BODY/);
    expect(() => loadConfig({ ...urls, MODEL_EXTRA_BODY: 'not json' })).toThrow(/MODEL_EXTRA_BODY/);
  });

  it('treats an empty MODEL_API_KEY as not set (Compose passes empty strings)', () => {
    expect(loadConfig({ ...urls, MODEL_API_KEY: '' }).MODEL_API_KEY).toBeUndefined();
    expect(loadConfig({ ...urls, MODEL_API_KEY: 'k' }).MODEL_API_KEY).toBe('k');
    expect(loadConfig(urls).LLM_DAILY_LIMIT).toBe(15);
  });
});
