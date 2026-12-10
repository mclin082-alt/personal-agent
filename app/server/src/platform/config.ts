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
  /**
   * Guest trial (ADR 0038), only with REGISTRATION_MODE=open: messages a visitor can send before
   * signing up. 0 = off.
   */
  GUEST_MESSAGE_LIMIT: z.coerce.number().int().nonnegative().default(20),
  /** New guests per client IP per day (ADR 0038). */
  GUEST_PER_IP_DAILY: z.coerce.number().int().positive().default(50),
  /** New users (guests and accounts) per day for the whole site (ADR 0038). */
  GUEST_DAILY_CAP: z.coerce.number().int().positive().default(300),
  /** Guests who never sign up are deleted after this many days (ADR 0038). */
  GUEST_TTL_DAYS: z.coerce.number().int().positive().default(21),
  /** REGISTRATION_MODE=open: at most this many accounts in total (ADR 0038). */
  SIGNUP_CAP: z.coerce.number().int().positive().default(200),
  /** Secure flag on the session cookie. Browsers accept Secure cookies on http://localhost. */
  COOKIE_SECURE: bool.default(true),
  /** True only behind a reverse proxy (Caddy): Fastify then trusts X-Forwarded-For so per-IP limits see the real client. */
  TRUST_PROXY: bool.default(false),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().max(365).default(30),
  /**
   * How students reach the owner (ADR 0030), shown on the login page and in Settings, e.g.
   * "小红书 @某某（私信）". Empty = a generic line. Public text, not a secret.
   */
  SUPPORT_CONTACT: z
    .string()
    .max(100)
    .optional()
    .transform((v) => v?.trim() || undefined),
  /**
   * Key that seals WeChat connection logins before they are stored (ADR 0031): 32 random bytes,
   * base64 (`openssl rand -base64 32`). Without it the WeChat channel is off. Changing it ends
   * every existing connection (students scan again). Only in the deployment environment.
   */
  CHANNEL_CREDENTIAL_KEY: z
    .string()
    .optional()
    .transform((v) => v?.trim() || undefined)
    .refine((v) => v === undefined || Buffer.from(v, 'base64').length === 32, {
      message: 'must be 32 bytes, base64-encoded',
    }),
  /**
   * Who may use the WeChat channel (launch checklist, 2026-11-11): comma-separated user ids, or
   * `*` for every student. Empty = nobody, even with the key set, so WeChat can be tried on the
   * live host by the owner before students see it.
   */
  WECHAT_USER_IDS: z
    .string()
    .optional()
    .transform((v, ctx): readonly string[] | 'all' => {
      if (v?.trim() === '*') return 'all';
      const ids = (v ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const id of ids) {
        if (!z.uuid().safeParse(id).success) {
          ctx.addIssue({ code: 'custom', message: 'must be * or comma-separated user ids' });
          return z.NEVER;
        }
      }
      return ids;
    }),
  /**
   * Web Push reminders (ADR 0035; first the RM01 part C test): the VAPID private key, 32 random bytes in base64url
   * (deploy/update.sh makes one when empty). The public key is derived from it. Empty = reminders
   * are off. Changing it only means phones subscribe again.
   */
  VAPID_PRIVATE_KEY: z
    .string()
    .optional()
    .transform((v) => v?.trim() || undefined)
    .refine((v) => v === undefined || Buffer.from(v, 'base64url').length === 32, {
      message: 'must be 32 bytes, base64url-encoded',
    }),
  /** Used by the admin CLI to print password-reset links, and in WeChat replies that point to the App. */
  PUBLIC_BASE_URL: z.url().default('http://localhost:5173'),

  // Model (architecture §7, ADR 0052). OpenAI-compatible endpoint; DeepSeek's own API by default.
  // Without MODEL_API_KEY messages are still saved, but understanding replies "unavailable".
  MODEL_BASE_URL: z.url().default('https://api.deepseek.com'),
  MODEL_API_KEY: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  MODEL_NAME: z.string().min(1).default('deepseek-flash'),
  /** Used when a message has images or scanned PDF pages (ADR 0017). deepseek-flash reads images. */
  MODEL_VISION_NAME: z.string().min(1).default('deepseek-flash'),
  /**
   * Optional JSON object merged into every model request, for fields a model needs that this
   * client does not send (N09). Cannot replace model, messages, max_tokens, temperature or
   * response_format. On DeepSeek the client turns thinking off by itself (ADR 0052).
   */
  MODEL_EXTRA_BODY: z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (!v?.trim()) return undefined;
      let parsed: unknown;
      try {
        parsed = JSON.parse(v);
      } catch {
        ctx.addIssue({ code: 'custom', message: 'must be a JSON object' });
        return z.NEVER;
      }
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        ctx.addIssue({ code: 'custom', message: 'must be a JSON object' });
        return z.NEVER;
      }
      return parsed as Record<string, unknown>;
    }),
  MODEL_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  /** Chat reply cap. 800 cut off a five-item write_items call (N17, 2026-11-16); up to 10 items fit in 2500. */
  MODEL_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().max(4000).default(2500),
  /**
   * Price in fen per million tokens, for the cost estimate. Defaults: deepseek-flash at peak,
   * cache miss ($0.30 in, $1.20 out, at about ¥7.2 per $); off-peak and cache hits cost less.
   */
  MODEL_PRICE_INPUT_FEN_PER_MTOK: z.coerce.number().nonnegative().default(220),
  MODEL_PRICE_OUTPUT_FEN_PER_MTOK: z.coerce.number().nonnegative().default(860),

  /** Local directory for uploaded files (S3). Deployment: an encrypted volume or private object storage (S7). */
  STORAGE_DIR: z.string().min(1).default('./data/uploads'),

  // Usage limits (ADR 0014, F13). Model-processed messages per student.
  LLM_DAILY_LIMIT: z.coerce.number().int().positive().default(15),
  LLM_WEEKLY_LIMIT: z.coerce.number().int().positive().default(50),
  /** Global monthly breaker in fen (¥3,000 for the pilot). */
  LLM_MONTHLY_BUDGET_FEN: z.coerce.number().int().positive().default(300_000),

  // Web search for the `web_search` chat tool (N15). Without a key the tool is not offered.
  /** DeepSeek API key (platform.deepseek.com). Secret: only in .env or the deployment. */
  WEB_SEARCH_API_KEY: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  WEB_SEARCH_BASE_URL: z.url().default('https://api.deepseek.com'),
  /** Searches per student per day. */
  WEB_SEARCH_DAILY_LIMIT: z.coerce.number().int().nonnegative().default(10),
  /** Estimated fee per search in fen ($0.75 per 1,000 ≈ 0.55 fen), counted in the monthly budget. */
  WEB_SEARCH_COST_FEN: z.coerce.number().nonnegative().default(0.55),

  /** Libraries documents (write_document): on unless set to false. */
  DOCUMENTS_ENABLED: bool.default(true),
  /** The writing call gets a larger output budget and a longer timeout than chat replies. */
  DOCUMENT_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().max(8000).default(3000),
  DOCUMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),

  // Luckin ordering (experiment LK01). Without a token or users the tool is not offered.
  LUCKIN_MCP_URL: z.url().default('https://gwmcp.lkcoffee.com/order/user/mcp'),
  /** The owner's personal Luckin token (about 30 days). Secret: only in .env or the deployment. */
  LUCKIN_MCP_TOKEN: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  /** Comma-separated user ids allowed to order (LK01: the owner only). */
  LUCKIN_USER_IDS: z
    .string()
    .optional()
    .transform((v, ctx) => {
      const ids = (v ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const id of ids) {
        if (!z.uuid().safeParse(id).success) {
          ctx.addIssue({ code: 'custom', message: 'must be comma-separated user ids' });
          return z.NEVER;
        }
      }
      return ids;
    }),
  /**
   * Comma-separated user ids whose typed messages go to the agent runtime (ADR 0028). Empty =
   * the one-call chat for everyone.
   */
  AGENT_RUNTIME_USER_IDS: z
    .string()
    .optional()
    .transform((v, ctx) => {
      const ids = (v ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const id of ids) {
        if (!z.uuid().safeParse(id).success) {
          ctx.addIssue({ code: 'custom', message: 'must be comma-separated user ids' });
          return z.NEVER;
        }
      }
      return ids;
    }),
  /**
   * Comma-separated user ids who get the proactive loop and `remember` (ADR 0041). Empty = nobody.
   */
  PROACTIVE_USER_IDS: z
    .string()
    .optional()
    .transform((v, ctx) => {
      const ids = (v ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const id of ids) {
        if (!z.uuid().safeParse(id).success) {
          ctx.addIssue({ code: 'custom', message: 'must be comma-separated user ids' });
          return z.NEVER;
        }
      }
      return ids;
    }),
  /** "longitude,latitude" used to find stores and required by createOrder, e.g. "116.31,39.99". */
  LUCKIN_LOCATION: z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (!v?.trim()) return undefined;
      const [lng, lat, ...rest] = v.split(',').map((s) => Number(s.trim()));
      if (rest.length > 0 || !Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat as number) > 90) {
        ctx.addIssue({ code: 'custom', message: 'must be "longitude,latitude"' });
        return z.NEVER;
      }
      return { longitude: lng as number, latitude: lat as number };
    }),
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
