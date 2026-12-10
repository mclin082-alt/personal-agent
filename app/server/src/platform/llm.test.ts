import { describe, expect, it } from 'vitest';
import { createOpenAiCompatibleClient, estimateCostFen, LlmError } from './llm.ts';

function recorder(response: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return response();
  }) as unknown as typeof fetch;
  return { calls, fetchFn };
}

const ok = (body: object) => new Response(JSON.stringify(body), { status: 200 });

describe('OpenAI-compatible client tools', () => {
  const tool = {
    name: 'get_weather',
    description: 'weather',
    parameters: { type: 'object', properties: {} },
  };
  const mk = (r: ReturnType<typeof recorder>) =>
    createOpenAiCompatibleClient({
      baseUrl: 'https://example.test/v1',
      apiKey: 'k',
      model: 'm',
      timeoutMs: 1_000,
      fetch: r.fetchFn,
    });

  it('sends tools without JSON mode and reads tool calls', async () => {
    const r = recorder(() =>
      ok({
        choices: [
          {
            message: {
              content: null,
              tool_calls: [{ function: { name: 'get_weather', arguments: '{"city":"北京"}' } }],
            },
          },
        ],
        usage: { prompt_tokens: 20, completion_tokens: 8 },
      }),
    );
    const res = await mk(r).complete({ system: 's', user: 'u', maxOutputTokens: 100, tools: [tool] });
    expect(res.toolCalls).toEqual([{ name: 'get_weather', arguments: '{"city":"北京"}' }]);
    expect(res.text).toBe('');
    const body = JSON.parse(String(r.calls[0]?.init.body));
    expect(body.tools[0]).toEqual({
      type: 'function',
      function: { name: 'get_weather', description: 'weather', parameters: tool.parameters },
    });
    expect(body.tool_choice).toBe('auto');
    expect(body.response_format).toBeUndefined();
  });

  it('without tools it still asks for JSON output', async () => {
    const r = recorder(() => ok({ choices: [{ message: { content: '{}' } }] }));
    await mk(r).complete({ system: 's', user: 'u', maxOutputTokens: 100 });
    const body = JSON.parse(String(r.calls[0]?.init.body));
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.tools).toBeUndefined();
  });

  it('asks for plain text when the caller writes a Markdown document (B17)', async () => {
    const r = recorder(() => ok({ choices: [{ message: { content: '# 标题' } }] }));
    await mk(r).complete({ system: 's', user: 'u', maxOutputTokens: 100, output: 'text' });
    const body = JSON.parse(String(r.calls[0]?.init.body));
    expect(body.response_format).toBeUndefined();
  });
});

describe('OpenAI-compatible client', () => {
  it('sends a JSON-mode chat completion with the key in the header and reads usage', async () => {
    const r = recorder(() =>
      ok({
        choices: [{ message: { content: '{"is_task":false}' } }],
        usage: { prompt_tokens: 12, completion_tokens: 5 },
      }),
    );
    const client = createOpenAiCompatibleClient({
      baseUrl: 'https://example.test/v1/',
      apiKey: 'sk-test',
      model: 'qwen-test',
      timeoutMs: 1_000,
      fetch: r.fetchFn,
    });
    const res = await client.complete({ system: 'sys', user: 'notice', maxOutputTokens: 800 });
    expect(res).toEqual({ text: '{"is_task":false}', inputTokens: 12, outputTokens: 5 });
    expect(r.calls[0]?.url).toBe('https://example.test/v1/chat/completions');
    expect((r.calls[0]?.init.headers as Record<string, string> | undefined)?.authorization).toBe(
      'Bearer sk-test',
    );
    expect(JSON.parse(String(r.calls[0]?.init.body))).toEqual({
      model: 'qwen-test',
      messages: [
        { role: 'system', content: 'sys' },
        { role: 'user', content: 'notice' },
      ],
      max_tokens: 800,
      temperature: 0,
      response_format: { type: 'json_object' },
    });
  });

  it('maps HTTP errors, malformed bodies and network failures to LlmError without the key', async () => {
    const cases: [() => Response, string][] = [
      [() => new Response('quota', { status: 429 }), 'http'],
      [() => ok({ nothing: true }), 'bad_response'],
      [
        () => {
          throw new TypeError('fetch failed');
        },
        'network',
      ],
    ];
    for (const [response, kind] of cases) {
      const r = recorder(response);
      const client = createOpenAiCompatibleClient({
        baseUrl: 'https://example.test/v1',
        apiKey: 'sk-secret',
        model: 'm',
        timeoutMs: 1_000,
        fetch: r.fetchFn,
      });
      const err = await client.complete({ system: 's', user: 'u', maxOutputTokens: 10 }).catch((e) => e);
      expect(err).toBeInstanceOf(LlmError);
      expect(err.kind).toBe(kind);
      expect(err.message).not.toContain('sk-secret');
    }
  });

  it('sends images as data URLs after the text', async () => {
    const r = recorder(() => ok({ choices: [{ message: { content: '{}' } }] }));
    const client = createOpenAiCompatibleClient({
      baseUrl: 'https://example.test/v1',
      apiKey: 'k',
      model: 'vl',
      timeoutMs: 1_000,
      fetch: r.fetchFn,
    });
    const res = await client.complete({
      system: 's',
      user: 'u',
      images: [Buffer.from([1, 2, 3])],
      maxOutputTokens: 5,
    });
    expect(res.inputTokens).toBe(0); // no usage in the reply
    const body = JSON.parse(String(r.calls[0]?.init.body));
    expect(body.model).toBe('vl');
    expect(body.messages[1].content).toEqual([
      { type: 'text', text: 'u' },
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AQID' } },
    ]);
  });

  it('merges extraBody but never lets it replace the fields the client sets', async () => {
    const r = recorder(() => ok({ choices: [{ message: { content: '{}' } }] }));
    const client = createOpenAiCompatibleClient({
      baseUrl: 'https://example.test/v1',
      apiKey: 'k',
      model: 'real-model',
      timeoutMs: 1_000,
      extraBody: { enable_thinking: false, model: 'other', temperature: 1 },
      fetch: r.fetchFn,
    });
    await client.complete({ system: 's', user: 'u', maxOutputTokens: 5 });
    const body = JSON.parse(String(r.calls[0]?.init.body));
    expect(body.enable_thinking).toBe(false);
    expect(body.model).toBe('real-model');
    expect(body.temperature).toBe(0);
  });

  it('turns thinking off on DeepSeek unless extraBody sets it (ADR 0052)', async () => {
    const bodyFor = async (baseUrl: string, extraBody?: Record<string, unknown>) => {
      const r = recorder(() => ok({ choices: [{ message: { content: '{}' } }] }));
      const client = createOpenAiCompatibleClient({
        baseUrl,
        apiKey: 'k',
        model: 'deepseek-flash',
        timeoutMs: 1_000,
        ...(extraBody ? { extraBody } : {}),
        fetch: r.fetchFn,
      });
      await client.complete({ system: 's', user: 'u', maxOutputTokens: 5 });
      return JSON.parse(String(r.calls[0]?.init.body));
    };
    const off = { type: 'disabled' };
    expect((await bodyFor('https://api.deepseek.com')).thinking).toEqual(off);
    // A leftover DashScope setting does not stop it.
    const leftover = await bodyFor('https://api.deepseek.com/', { enable_thinking: false });
    expect(leftover.thinking).toEqual(off);
    expect(leftover.enable_thinking).toBe(false);
    // An explicit choice wins.
    const on = { type: 'enabled' };
    expect((await bodyFor('https://api.deepseek.com', { thinking: on })).thinking).toEqual(on);
    // Other providers get nothing added.
    expect((await bodyFor('https://example.test/v1')).thinking).toBeUndefined();
  });

  it('estimates cost in fen', () => {
    expect(estimateCostFen({ inputFenPerMTok: 600, outputFenPerMTok: 2000 }, 3000, 400)).toBeCloseTo(2.6);
  });
});
