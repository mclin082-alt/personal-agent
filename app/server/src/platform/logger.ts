import { type DestinationStream, type Logger, type LoggerOptions, pino } from 'pino';

/**
 * Fields that must never reach logs (PRD F03, F11). Logs record only IDs, states and durations.
 * pino's `*.x` matches only one level of nesting, so both the top level and one nested level are listed.
 */
const SENSITIVE_KEYS = [
  'text',
  'content',
  'body',
  'password',
  'passwordHash',
  'credential',
  'credentials',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'apiKey',
  'prompt',
  'messages',
  'pickupCode',
  'phone',
  'email',
  'loginIdentifier',
] as const;

export const REDACT_PATHS: string[] = [
  ...SENSITIVE_KEYS,
  ...SENSITIVE_KEYS.map((k) => `*.${k}`),
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
];

export function loggerOptions(level: LoggerOptions['level'] = 'info'): LoggerOptions {
  return {
    level: level ?? 'info',
    redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
  };
}

export function createLogger(level?: LoggerOptions['level'], destination?: DestinationStream): Logger {
  return destination ? pino(loggerOptions(level), destination) : pino(loggerOptions(level));
}
