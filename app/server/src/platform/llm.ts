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
}

export interface LlmResponse {
  readonly text: string;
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
   */
  readonly extraBody?: Readonly<Record<string, unknown>>;
  readonly fetch?: typeof fetch;
}

const completionSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
  usage: z
    .object({
      prompt_tokens: z.number().int().nonnegative(),
      completion_tokens: z.number().int().nonnegative(),
    })
    .optional(),
});

/** Chat Completions with JSON output (DashScope compatible mode and others). */
export function createOpenAiCompatibleClient(opts: OpenAiCompatibleOptions): LlmClient {
  const doFetch = opts.fetch ?? fetch;
  const url = `${opts.baseUrl.replace(/\/$/, '')}/chat/completions`;
  return {
    model: opts.model,
    async complete(req) {
      let res: Response;
      try {
        res = await doFetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${opts.apiKey}` },
          body: JSON.stringify({
            ...opts.extraBody,
            model: opts.model,
            messages: [
              { role: 'system', content: req.system },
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
            ],
            max_tokens: req.maxOutputTokens,
            temperature: 0,
            response_format: { type: 'json_object' },
          }),
          signal: AbortSignal.timeout(opts.timeoutMs),
        });
      } catch (err) {
        throw new LlmError((err as Error).name === 'TimeoutError' ? 'timeout' : 'network');
      }
      if (!res.ok) throw new LlmError('http', res.status);
      const parsed = completionSchema.safeParse(await res.json().catch(() => null));
      if (!parsed.success) throw new LlmError('bad_response');
      return {
        text: parsed.data.choices[0]?.message.content ?? '',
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
