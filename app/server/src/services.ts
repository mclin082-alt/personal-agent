import { DEFAULT_RUN_LIMITS, type RunLimits } from '@pa/domain';
import type { Logger } from 'pino';
import { type Agent, createAgent } from './modules/agent/index.ts';
import { type Artifacts, createArtifacts } from './modules/artifacts/index.ts';
import {
  type Channels,
  type ChannelsSystemRepo,
  createChannels,
  createChannelsSystemRepo,
  createSealer,
  createWechatClient,
  type WechatClient,
} from './modules/channels/index.ts';
import { createDreaming, type Dreaming } from './modules/dreaming/index.ts';
import {
  createIdentity,
  createIdentitySystemRepo,
  type Identity,
  type IdentityRateLimits,
  purgeOldGuests,
} from './modules/identity/index.ts';
import { createInbox, type Inbox } from './modules/inbox/index.ts';
import { createLuckin, createLuckinClient, type Luckin, type LuckinClient } from './modules/luckin/index.ts';
import { createMemory, type Memory } from './modules/memory/index.ts';
import { createProactive, type Proactive } from './modules/proactive/index.ts';
import { createPush, type PushSend, vapidKeys } from './modules/push/index.ts';
import {
  createReminders,
  createRemindersSystemRepo,
  defaultAlertMinutes,
  type Reminders,
} from './modules/reminders/index.ts';
import { createTasks, type Tasks } from './modules/tasks/index.ts';
import {
  createChatAgentHost,
  createDocumentWriter,
  createRecall,
  createUnderstanding,
  type Understanding,
} from './modules/understanding/index.ts';
import { createUpkeep, type Upkeep } from './modules/upkeep/index.ts';
import { createWeather, type Weather } from './modules/weather/index.ts';
import { createDeepSeekSearch, type WebSearch } from './modules/websearch/index.ts';
import type { Config } from './platform/config.ts';
import type { AppDb } from './platform/db.ts';
import type { SystemDb } from './platform/db-system.ts';
import type { JobSender } from './platform/jobs.ts';
import { createOpenAiCompatibleClient, type LlmClient } from './platform/llm.ts';
import { type BudgetGuard, createBudgetGuard } from './platform/llm-budget.ts';
import { createLocalStorage, type Storage } from './platform/storage.ts';
import type { UsageLimits } from './platform/usage.ts';

/** Composition root shared by the api and worker processes (and tests). */
export type ServiceConfig = Pick<
  Config,
  | 'REGISTRATION_MODE'
  | 'SESSION_TTL_DAYS'
  | 'MODEL_BASE_URL'
  | 'MODEL_NAME'
  | 'MODEL_VISION_NAME'
  | 'STORAGE_DIR'
  | 'MODEL_TIMEOUT_MS'
  | 'MODEL_MAX_OUTPUT_TOKENS'
  | 'MODEL_PRICE_INPUT_FEN_PER_MTOK'
  | 'MODEL_PRICE_OUTPUT_FEN_PER_MTOK'
  | 'LLM_DAILY_LIMIT'
  | 'LLM_WEEKLY_LIMIT'
  | 'LLM_MONTHLY_BUDGET_FEN'
> & {
  readonly GUEST_MESSAGE_LIMIT?: number | undefined;
  readonly GUEST_PER_IP_DAILY?: number | undefined;
  readonly GUEST_DAILY_CAP?: number | undefined;
  readonly GUEST_TTL_DAYS?: number | undefined;
  readonly SIGNUP_CAP?: number | undefined;
  readonly WEB_SEARCH_API_KEY?: string | undefined;
  readonly WEB_SEARCH_BASE_URL?: string | undefined;
  readonly WEB_SEARCH_DAILY_LIMIT?: number | undefined;
  readonly WEB_SEARCH_COST_FEN?: number | undefined;
  readonly MODEL_API_KEY?: string | undefined;
  readonly MODEL_EXTRA_BODY?: Readonly<Record<string, unknown>> | undefined;
  readonly LUCKIN_MCP_URL?: string | undefined;
  readonly LUCKIN_MCP_TOKEN?: string | undefined;
  readonly LUCKIN_USER_IDS?: readonly string[] | undefined;
  readonly LUCKIN_LOCATION?: { readonly longitude: number; readonly latitude: number } | undefined;
  readonly AGENT_RUNTIME_USER_IDS?: readonly string[] | undefined;
  readonly PROACTIVE_USER_IDS?: readonly string[] | undefined;
  readonly CHANNEL_CREDENTIAL_KEY?: string | undefined;
  readonly WECHAT_USER_IDS?: readonly string[] | 'all' | undefined;
  readonly PUBLIC_BASE_URL?: string | undefined;
  readonly VAPID_PRIVATE_KEY?: string | undefined;
  readonly DOCUMENTS_ENABLED?: boolean | undefined;
  readonly DOCUMENT_MAX_OUTPUT_TOKENS?: number | undefined;
  readonly DOCUMENT_TIMEOUT_MS?: number | undefined;
};

export interface ServiceDeps {
  readonly config: ServiceConfig;
  readonly appDb: AppDb;
  readonly systemDb: SystemDb;
  readonly jobs: JobSender;
  readonly log: Pick<Logger, 'info' | 'warn' | 'error'>;
  /** Tests pass a scripted client; otherwise built from MODEL_* config (null without a key). */
  readonly llm?: LlmClient | null;
  /** Vision model; defaults to `llm` in tests when only one is given. */
  readonly visionLlm?: LlmClient | null;
  readonly storage?: Storage;
  /** Tests pass a scripted weather service; production uses the Open-Meteo pilot. */
  readonly weather?: Weather | null;
  /** Tests pass a scripted search; otherwise built from WEB_SEARCH_* config (null without a key). */
  readonly webSearch?: WebSearch | null;
  /** Tests pass a scripted Luckin client; otherwise built from LUCKIN_* config (null without a token). */
  readonly luckinClient?: LuckinClient | null;
  /** Tests pass a scripted WeChat client; production talks to WeChat's AI-contact channel. */
  readonly wechatClient?: WechatClient;
  readonly budget?: BudgetGuard;
  readonly now?: () => Date;
  readonly rateLimits?: IdentityRateLimits;
  /** Caps for one agent run; tests lower them. */
  readonly runLimits?: RunLimits;
  /** Web Push sender; tests pass a recorder. */
  readonly pushSend?: PushSend;
}

export interface Services {
  readonly identity: Identity;
  readonly inbox: Inbox;
  readonly tasks: Tasks;
  readonly understanding: Understanding;
  /** Agent runtime (ADR 0028); null without a model key. */
  readonly agent: Agent | null;
  readonly luckin: Luckin;
  readonly memory: Memory;
  /** WeChat channel (ADR 0031); off without CHANNEL_CREDENTIAL_KEY. */
  readonly channels: Channels;
  readonly channelsSystemRepo: ChannelsSystemRepo;
  readonly artifacts: Artifacts;
  /** Reminders by Web Push (ADR 0035); off without VAPID keys. */
  readonly reminders: Reminders;
  /** The proactive loop (ADR 0041); only for `PROACTIVE_USER_IDS`. */
  readonly proactive: Proactive;
  /** The memory upkeep pass (ADR 0046); only for `PROACTIVE_USER_IDS`. */
  readonly upkeep: Upkeep;
  /** Nightly dreaming (ADR 0048); only for `PROACTIVE_USER_IDS`. */
  readonly dreaming: Dreaming;
  readonly limits: UsageLimits;
  readonly appDb: AppDb;
  readonly now: () => Date;
  /** Daily worker job: deletes guests who never signed up (ADR 0038). Returns how many. */
  readonly purgeGuests: () => Promise<number>;
}

export function createServices(deps: ServiceDeps): Services {
  const { config } = deps;
  const now = deps.now ?? (() => new Date());
  const timeOpt = deps.now ? { now: deps.now } : {};
  const client = (model: string, timeoutMs = config.MODEL_TIMEOUT_MS) =>
    config.MODEL_API_KEY
      ? createOpenAiCompatibleClient({
          baseUrl: config.MODEL_BASE_URL,
          apiKey: config.MODEL_API_KEY,
          model,
          timeoutMs,
          ...(config.MODEL_EXTRA_BODY ? { extraBody: config.MODEL_EXTRA_BODY } : {}),
        })
      : null;
  const llm = deps.llm !== undefined ? deps.llm : client(config.MODEL_NAME);
  const visionLlm =
    deps.visionLlm !== undefined
      ? deps.visionLlm
      : deps.llm !== undefined
        ? deps.llm
        : client(config.MODEL_VISION_NAME);
  const storage = deps.storage ?? createLocalStorage(config.STORAGE_DIR);
  const limits = { daily: config.LLM_DAILY_LIMIT, weekly: config.LLM_WEEKLY_LIMIT };
  const identitySystemRepo = createIdentitySystemRepo(deps.systemDb);
  const guestMessages = config.GUEST_MESSAGE_LIMIT ?? 20;
  const identity = createIdentity({
    appDb: deps.appDb,
    systemRepo: identitySystemRepo,
    registrationMode: config.REGISTRATION_MODE,
    sessionTtlDays: config.SESSION_TTL_DAYS,
    guestTrial:
      guestMessages > 0
        ? {
            messageLimit: guestMessages,
            perIpDaily: config.GUEST_PER_IP_DAILY ?? 50,
            dailyCap: config.GUEST_DAILY_CAP ?? 300,
          }
        : null,
    accountCap: config.SIGNUP_CAP ?? 200,
    ...timeOpt,
    ...(deps.rateLimits ? { rateLimits: deps.rateLimits } : {}),
  });
  const tasks = createTasks({ appDb: deps.appDb, defaultAlert: defaultAlertMinutes, ...timeOpt });
  const reminders = createReminders({
    appDb: deps.appDb,
    systemRepo: createRemindersSystemRepo(deps.systemDb),
    push: createPush(
      config.VAPID_PRIVATE_KEY
        ? vapidKeys(config.VAPID_PRIVATE_KEY, config.PUBLIC_BASE_URL ?? 'http://localhost:5173')
        : null,
      deps.pushSend,
    ),
    log: deps.log,
    ...timeOpt,
  });
  const artifacts = createArtifacts({ appDb: deps.appDb, ...timeOpt });
  const inbox = createInbox({ appDb: deps.appDb, tasks, artifacts, jobs: deps.jobs, storage, ...timeOpt });
  const luckinClient =
    deps.luckinClient !== undefined
      ? deps.luckinClient
      : config.LUCKIN_MCP_TOKEN
        ? createLuckinClient({
            url: config.LUCKIN_MCP_URL ?? 'https://gwmcp.lkcoffee.com/order/user/mcp',
            token: config.LUCKIN_MCP_TOKEN,
          })
        : null;
  const memory = createMemory({ appDb: deps.appDb, ...timeOpt });
  // search_memory (ADR 0048): the person's conversation, memory, pages and workspace.
  const recall = createRecall({ inbox, memory, artifacts, tasks, ...timeOpt });
  const luckin = createLuckin({
    appDb: deps.appDb,
    memory,
    client: luckinClient,
    userIds: new Set(config.LUCKIN_USER_IDS ?? []),
    location: config.LUCKIN_LOCATION ?? null,
    log: deps.log,
    ...timeOpt,
  });
  const weather = deps.weather !== undefined ? deps.weather : createWeather();
  const webSearch =
    deps.webSearch !== undefined
      ? deps.webSearch
      : config.WEB_SEARCH_API_KEY
        ? createDeepSeekSearch({
            apiKey: config.WEB_SEARCH_API_KEY,
            baseUrl: config.WEB_SEARCH_BASE_URL ?? 'https://api.deepseek.com',
          })
        : null;
  const webSearchDailyLimit = config.WEB_SEARCH_DAILY_LIMIT ?? 10;
  const webSearchCostFen = config.WEB_SEARCH_COST_FEN ?? 0.55;
  const budget = deps.budget ?? createBudgetGuard(deps.systemDb, config.LLM_MONTHLY_BUDGET_FEN, deps.log);
  const pricing = {
    inputFenPerMTok: config.MODEL_PRICE_INPUT_FEN_PER_MTOK,
    outputFenPerMTok: config.MODEL_PRICE_OUTPUT_FEN_PER_MTOK,
  };
  // Libraries documents: the writing call uses the text model with a longer timeout (tests: `llm`).
  const writerLlm =
    deps.llm !== undefined ? deps.llm : client(config.MODEL_NAME, config.DOCUMENT_TIMEOUT_MS ?? 120_000);
  const documents =
    writerLlm && config.DOCUMENTS_ENABLED !== false
      ? createDocumentWriter({
          appDb: deps.appDb,
          llm: writerLlm,
          artifacts,
          webSearch,
          webSearchDailyLimit,
          webSearchCostFen,
          limits,
          pricing,
          maxOutputTokens: config.DOCUMENT_MAX_OUTPUT_TOKENS ?? 3000,
          log: deps.log,
          now,
        })
      : null;
  // The brain is generic; the chat's tools are handed in as its first hands (ADR 0028).
  const agent = llm
    ? createAgent({
        appDb: deps.appDb,
        jobs: deps.jobs,
        llm,
        host: createChatAgentHost({
          reminders,
          appDb: deps.appDb,
          inbox,
          tasks,
          weather,
          webSearch,
          webSearchDailyLimit,
          webSearchCostFen,
          luckin,
          memory,
          documents,
          limits,
          backgroundUserIds: new Set(config.PROACTIVE_USER_IDS ?? []),
          recall,
          log: deps.log,
        }),
        budget,
        usageLimits: limits,
        pricing,
        maxOutputTokens: config.MODEL_MAX_OUTPUT_TOKENS,
        runLimits: deps.runLimits ?? DEFAULT_RUN_LIMITS,
        log: deps.log,
        ...timeOpt,
      })
    : null;
  const understanding = createUnderstanding({
    reminders,
    appDb: deps.appDb,
    inbox,
    tasks,
    weather,
    webSearch,
    webSearchDailyLimit,
    webSearchCostFen,
    luckin,
    memory,
    recall,
    llm,
    visionLlm,
    budget,
    limits,
    pricing,
    maxOutputTokens: config.MODEL_MAX_OUTPUT_TOKENS,
    agent,
    agentUserIds: new Set(config.AGENT_RUNTIME_USER_IDS ?? []),
    rememberUserIds: new Set(config.PROACTIVE_USER_IDS ?? []),
    isGuest: async (scope) => (await identity.guestState(scope)).guest,
    documents,
    log: deps.log,
    ...timeOpt,
  });
  const proactive = createProactive({
    appDb: deps.appDb,
    inbox,
    tasks,
    memory,
    reminders,
    jobs: deps.jobs,
    llm,
    budget,
    pricing,
    userIds: new Set(config.PROACTIVE_USER_IDS ?? []),
    log: deps.log,
    ...timeOpt,
  });
  const upkeep = createUpkeep({
    appDb: deps.appDb,
    inbox,
    memory,
    llm,
    budget,
    pricing,
    userIds: new Set(config.PROACTIVE_USER_IDS ?? []),
    log: deps.log,
    ...timeOpt,
  });
  const dreaming = createDreaming({
    appDb: deps.appDb,
    inbox,
    memory,
    llm,
    budget,
    pricing,
    userIds: new Set(config.PROACTIVE_USER_IDS ?? []),
    log: deps.log,
    ...timeOpt,
  });
  const channels = createChannels({
    appDb: deps.appDb,
    inbox,
    sealer: config.CHANNEL_CREDENTIAL_KEY ? createSealer(config.CHANNEL_CREDENTIAL_KEY) : null,
    allowed: wechatAllowed(config.WECHAT_USER_IDS),
    client: deps.wechatClient ?? createWechatClient(),
    publicBaseUrl: config.PUBLIC_BASE_URL ?? 'http://localhost:5173',
    log: deps.log,
    ...timeOpt,
  });
  return {
    identity,
    inbox,
    tasks,
    understanding,
    agent,
    luckin,
    memory,
    channels,
    channelsSystemRepo: createChannelsSystemRepo(deps.systemDb),
    artifacts,
    reminders,
    proactive,
    upkeep,
    dreaming,
    limits,
    appDb: deps.appDb,
    now,
    purgeGuests: () => purgeOldGuests(identitySystemRepo, storage, config.GUEST_TTL_DAYS ?? 21, now()),
  };
}

/** WECHAT_USER_IDS: `*` = every student; a list = only those; unset or empty = nobody. */
function wechatAllowed(ids: readonly string[] | 'all' | undefined): (userId: string) => boolean {
  if (ids === 'all') return () => true;
  const set = new Set(ids ?? []);
  return (userId) => set.has(userId);
}
