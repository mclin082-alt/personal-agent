import { z } from 'zod';

const pgUrl = z.url({ protocol: /^postgres(ql)?$/ });
const bool = z.enum(['true', 'false']).transform((v) => v === 'true');

/**
 * Runtime configuration for the api and worker processes.
 * Three database URLs, one per role (ADR 0015):
 * - DATABASE_URL: table owner; migrations and the job queue only (the queue manages its own schema).
 * - APP_DATABASE_URL: pa_app; every user-scoped request; RLS always applies.
 * - SYSTEM_DATABASE_URL: pa_system; only the allowlisted cross-user / pre-login paths.
 */
const configSchema = z.object({
  DATABASE_URL: pgUrl,
  APP_DATABASE_URL: pgUrl,
  SYSTEM_DATABASE_URL: pgUrl,
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** If the heartbeat is older than this many seconds, the health check reports the worker as stale. */
  WORKER_STALE_AFTER_SECONDS: z.coerce.number().int().positive().default(180),
  /** `invite` during the pilot (ADR 0013); `open` switches registration on without a code change. */
  REGISTRATION_MODE: z.enum(['invite', 'open']).default('invite'),
  /** Secure flag on the session cookie. Browsers accept Secure cookies on http://localhost. */
  COOKIE_SECURE: bool.default(true),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().max(365).default(30),
  /** Used by the admin CLI to print password-reset links. */
  PUBLIC_BASE_URL: z.url().default('http://localhost:5173'),
});

export type Config = z.infer<typeof configSchema>;

export class ConfigError extends Error {
  override readonly name = 'ConfigError';
}

/** Validates environment variables at startup; throws when any is missing or invalid, and the process must refuse to start. Error messages contain variable names only, never values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = configSchema.safeParse(env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new ConfigError(`Invalid configuration: ${fields}`);
  }
  return parsed.data;
}
