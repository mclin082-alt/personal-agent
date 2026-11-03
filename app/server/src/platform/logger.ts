import { type DestinationStream, type Logger, type LoggerOptions, pino } from 'pino';

/**
 * 不得进入日志的字段（PRD F03、F11）。日志只记录 ID、状态与耗时。
 * pino 的 `*.x` 只匹配一层嵌套，因此同时列出顶层与一层嵌套。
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
