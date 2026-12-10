import { z } from 'zod';

/**
 * Model access (architecture §7, ADR 0014 per-call limits). The client only moves text; it
 * never sees a user id. Metering and limits are applied by the caller around each call
 * (platform/usage.ts, platform/llm-budget.ts).
 */
export interface LlmRequest {
  readonly system: string;
  readonly user: string;
  /** JPEG images (already downscaled), sent as data URLs after the text. */
  readonly images?: readonly Buffer[];
  readonly maxOutputTokens: number;
  /**
   * Tools the model may call (tool calling, docs/design/agent/tools.md). With tools the reply is
   * either words or `toolCalls`, so JSON-only output is not requested.
   */
  readonly tools?: readonly ToolDefinition[];
  /**
   * Without tools the reply is requested as a JSON object, unless this is `text` (a Markdown
   * document). B17: the document call was sent in JSON mode with a prompt that asks for
   * Markdown and never says "JSON", and the live provider rejected every one with HTTP 400.
   */
  readonly output?: 'json' | 'text';
  /**
   * A whole conversation (agent runtime, ADR 0028). When given it replaces the single `user`
   * message; `system` still comes first. Tool results follow the assistant turn that asked for them.
   */
  readonly messages?: readonly LlmMessage[];
}

export type LlmMessage =
  | { readonly role: 'user'; readonly content: string }
  | {
      readonly role: 'assistant';
      readonly content: string;
      readonly toolCalls: readonly {
        readonly id: string;
        readonly name: string;
        readonly arguments: string;
      }[];
    }
  | { readonly role: 'tool'; readonly toolCallId: string; readonly content: string };

/** Chat Completions wire format for a stored conversation. */
export function toWireMessages(messages: readonly LlmMessage[]): object[] {
  return messages.map((m) => {
    if (m.role === 'tool') return { role: 'tool', tool_call_id: m.toolCallId, content: m.content };
    if (m.role === 'user') return { role: 'user', content: m.content };
    return {
      role: 'assistant',
      content: m.content,
      ...(m.toolCalls.length
        ? {
            tool_calls: m.toolCalls.map((c) => ({
              id: c.id,
              type: 'function',
              function: { name: c.name, arguments: c.arguments },
            })),
          }
        : {}),
    };
  });
}

export interface ToolDefinition {
  readonly name: string;
  readonly description: string;
  /** JSON Schema of the arguments. */
  readonly parameters: Record<string, unknown>;
}

export interface ToolCall {
  readonly name: string;
  /** Raw JSON text as the model wrote it; the caller validates it. */
  readonly arguments: string;
}

export interface LlmResponse {
  readonly text: string;
  readonly toolCalls?: readonly ToolCall[];
  readonly inputTokens: number;
  readonly outputTokens: number;
}

export interface LlmClient {
  readonly model: string;
  complete(req: LlmRequest): Promise<LlmResponse>;
}

export class LlmError extends Error {
  override readonly name = 'LlmError';
  constructor(
    readonly kind: 'http' | 'timeout' | 'bad_response' | 'network',
    readonly status?: number,
  ) {
    super(`model call failed: ${kind}${status ? ` ${status}` : ''}`);
  }
}

export interface OpenAiCompatibleOptions {
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly model: string;
  readonly timeoutMs: number;
  /**
   * Extra top-level request fields some models need (for example `enable_thinking: false` on
   * Qwen3). Applied first, so it can never replace the fields this client sets itself.
   * On DeepSeek's API, `thinking` is set to disabled unless this object sets it (ADR 0052).
   */
  readonly extraBody?: Readonly<Record<string, unknown>>;
  readonly fetch?: typeof fetch;
}

const completionSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullish(),
          tool_calls: z
            .array(z.object({ function: z.object({ name: z.string(), arguments: z.string() }) }))
            .nullish(),
        }),
      }),
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number().int().nonnegative(),
      completion_tokens: z.number().int().nonnegative(),
    })
    .optional(),
});

/**
 * DeepSeek turns thinking on by default, and then a request with tools fails with 400 unless every
 * earlier `reasoning_content` is sent back, which this client does not keep (ADR 0052).
 */
const DEEPSEEK_THINKING_OFF = { thinking: { type: 'disabled' } } as const;

function isDeepSeek(baseUrl: string): boolean {
  try {
    return new URL(baseUrl).hostname === 'api.deepseek.com';
  } catch {
    return false;
  }
}

/** Chat Completions with JSON output (DeepSeek, DashScope compatible mode and others). */
export function createOpenAiCompatibleClient(opts: OpenAiCompatibleOptions): LlmClient {
  const doFetch = opts.fetch ?? fetch;
  const url = `${opts.baseUrl.replace(/\/$/, '')}/chat/completions`;
  const extraBody =
    isDeepSeek(opts.baseUrl) && !(opts.extraBody && 'thinking' in opts.extraBody)
      ? { ...opts.extraBody, ...DEEPSEEK_THINKING_OFF }
      : opts.extraBody;
  return {
    model: opts.model,
    async complete(req) {
      let res: Response;
      try {
        res = await doFetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${opts.apiKey}` },
          body: JSON.stringify({
            ...extraBody,
            model: opts.model,
            messages: [
              { role: 'system', content: req.system },
              ...(req.messages
                ? toWireMessages(req.messages)
                : [
                    {
                      role: 'user',
                      content: req.images?.length
                        ? [
                            { type: 'text', text: req.user },
                            ...req.images.map((img) => ({
                              type: 'image_url',
                              image_url: { url: `data:image/jpeg;base64,${img.toString('base64')}` },
                            })),
                          ]
                        : req.user,
                    },
                  ]),
            ],
            max_tokens: req.maxOutputTokens,
            temperature: 0,
            ...(req.tools?.length
              ? {
                  tools: req.tools.map((t) => ({
                    type: 'function',
                    function: { name: t.name, description: t.description, parameters: t.parameters },
                  })),
                  tool_choice: 'auto',
                }
              : req.output === 'text'
                ? {}
                : { response_format: { type: 'json_object' } }),
          }),
          signal: AbortSignal.timeout(opts.timeoutMs),
        });
      } catch (err) {
        throw new LlmError((err as Error).name === 'TimeoutError' ? 'timeout' : 'network');
      }
      if (!res.ok) throw new LlmError('http', res.status);
      const parsed = completionSchema.safeParse(await res.json().catch(() => null));
      if (!parsed.success) throw new LlmError('bad_response');
      const message = parsed.data.choices[0]?.message;
      const toolCalls = message?.tool_calls?.map((c) => ({
        name: c.function.name,
        arguments: c.function.arguments,
      }));
      return {
        text: message?.content ?? '',
        ...(toolCalls?.length ? { toolCalls } : {}),
        inputTokens: parsed.data.usage?.prompt_tokens ?? 0,
        outputTokens: parsed.data.usage?.completion_tokens ?? 0,
      };
    },
  };
}

export interface ModelPricing {
  readonly inputFenPerMTok: number;
  readonly outputFenPerMTok: number;
}

export function estimateCostFen(p: ModelPricing, inputTokens: number, outputTokens: number): number {
  return (inputTokens * p.inputFenPerMTok + outputTokens * p.outputFenPerMTok) / 1_000_000;
}
