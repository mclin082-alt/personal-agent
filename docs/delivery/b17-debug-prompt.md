> Language: English. Debug brief for B17 (2026-11-12), written to hand to a second model or another session. The two screenshots from the user are not in the repo (user data); the owner attaches them from the 小红书 group.

# Debug request: random "我没能理解这条消息" and "这份文档没能写成" on a live chat assistant

You are helping debug a production bug. Find the most likely root cause and propose a minimal fix. Rank your hypotheses and say what evidence would confirm or rule out each one. Two screenshots from the affected user are attached.

## The product
A web chat assistant for Chinese students (TypeScript, Node 24, Hono API + a background worker, PostgreSQL). The student types a message; the worker calls a model through an OpenAI-compatible Chat Completions API with **tools** (`propose_task`, `find_my_tasks`, `get_weather`, `web_search`, `write_document`, ...). If the model returns a usable tool call, the student gets a task card or an answer.

- Model route: Alibaba Cloud Bailian (DashScope compatible mode, `https://dashscope.aliyuncs.com/compatible-mode/v1`).
- Text model: `deepseek-v4.1-flash`. Vision model: `qwen3.8-omni-flash` (not involved here).
- `MODEL_EXTRA_BODY={"enable_thinking":false}` is merged into every request body.
- `temperature: 0`, `tool_choice: "auto"`, `max_tokens` = `MODEL_MAX_OUTPUT_TOKENS` (default 800), timeout `MODEL_TIMEOUT_MS` (default 30 s). Documents: separate call, `DOCUMENT_TIMEOUT_MS` 120 s.
- Each typed message: up to **2 attempts** (`MAX_ATTEMPTS = 2`). If both are unusable or throw, the user sees `我没能理解这条消息。请补充细节再发一次，或手动添加任务。`
- Report requests (`write_document`) that fail show `这份文档没能写成，请换个说法再试一次。`

## Symptoms (live server, real user, 2026-11-11 evening and 2026-11-12 ~13:14 Asia/Shanghai)
Screenshot 1:
1. `明天下午2:00到3:00做开题报告` → `我没能理解这条消息` (and this was the user's first message of the session)
2. `【学院通知】各位同学：请于本周五 17:00 前把奖学金申请表交到学院 302 办公室，需本人签字。` → `我没能理解这条消息`
3. The same notice then produced a correct task card (after "重新识别" / a resend).

Screenshot 2:
4. `记一个任务要在11月14号之前把开题报告做完` → worked (card shown; it said due 11-13 23:59, user edited it).
5. `帮我调研一下今年英语六级怎么备考，整理成一份报告` → `这份文档没能写成`
6. `帮我调研一下今年山东事业编怎么备考？整理一份报告` → `这份文档没能写成`
7. Then another `我没能理解这条消息`.

So: **the same input can fail and then succeed**; failures cluster; both the tool-choice call and the document call fail. Locally, with unit tests and a mocked model, everything passes. The owner also saw it on 2026-11-11: first message failed, second worked.

## What was already tried (2026-11-11, both deployed before these failures)
- Fix 1: missing or null confidence scores and missing optional fields no longer reject a `propose_task` reply (they count as unsure).
- Fix 2: an empty `propose_task` (no title and no time) is rejected and retried; tool arguments that are JSON-encoded twice, or wrapped in one extra key, are unwrapped; text typed while a card awaits an answer goes to the normal chat tools.
- Logging: when a reply is unusable, the worker logs `model reply was not usable` with `{attempt, tool, argKeys, hasText, outputTokens}`; when the call throws, `model call failed` with `{attempt, kind: http|timeout|bad_response|network, status}`. Documents log `document writing failed {kind}` or `document body was not usable`. **These log lines have not been read yet** (pending); if the owner pastes them, use them first.

## Key code

### `platform/llm.ts` (the client)
```ts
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
```

### `modules/understanding/service.ts` (retry loop)
```ts
const MAX_ATTEMPTS = 2;

  async function callModel<T>(
    scope: UserScope,
    llm: LlmClient,
    messageId: string,
    req: Omit<LlmRequest, 'maxOutputTokens'>,
    parse: (res: LlmResponse) => T | null,
  ): Promise<T | Limited | null> {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const r = await reserveModelCall(scope, opts.appDb, {
        messageId,
        model: llm.model,
        limits: opts.limits,
        now: now(),
      });
      if (!r.ok) return { limited: r.limit, resetsAt: r.resetsAt };
      try {
        const res = await llm.complete({ ...req, maxOutputTokens: opts.maxOutputTokens });
        await finishModelCall(scope, opts.appDb, r.usageId, {
          images: req.images?.length ?? 0,
          status: 'ok',
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          costFen: estimateCostFen(opts.pricing, res.inputTokens, res.outputTokens),
        });
        const parsed = parse(res);
        if (parsed) return parsed;
        // Shape only, never content: which tool, whether there were words, how long the reply was.
        log.warn(
          {
            messageId,
            attempt,
            tool: res.toolCalls?.[0]?.name ?? null,
            argKeys: toolArgumentKeys(res.toolCalls?.[0]?.arguments),
            hasText: res.text.trim().length > 0,
            outputTokens: res.outputTokens,
          },
          'model reply was not usable',
        );
      } catch (err) {
        await finishModelCall(scope, opts.appDb, r.usageId, {
          images: req.images?.length ?? 0,
          status: 'error',
          inputTokens: 0,
          outputTokens: 0,
          costFen: 0,
        });
        const kind = err instanceof LlmError ? err.kind : 'unknown';
        log.warn(
          { messageId, attempt, kind, status: err instanceof LlmError ? err.status : undefined },
          'model call failed',
        );
      }
    }
```

### `modules/understanding/tools.ts` (parsing the tool reply)
```ts
export function toolArguments(raw: string): Record<string, unknown> | null {
  let a: unknown;
  try {
    a = JSON.parse(raw);
  } catch {
    a = parseJsonReply(raw);
  }
  if (typeof a === 'string') {
    try {
      a = JSON.parse(a);
    } catch {
      a = parseJsonReply(a as string);
    }
  }
  if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
  const o = a as Record<string, unknown>;
  const keys = Object.keys(o);
  const only = keys.length === 1 ? o[keys[0] as string] : undefined;
  if (only && typeof only === 'object' && !Array.isArray(only)) return only as Record<string, unknown>;
  return o;
}

/** Top-level argument names only (never values), for the "not usable" log line. */
export function toolArgumentKeys(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const a: unknown = JSON.parse(raw);
    return a && typeof a === 'object' && !Array.isArray(a) ? Object.keys(a).slice(0, 12) : [typeof a];
  } catch {
    return ['(not json)'];
  }
export function parseToolsReply(res: LlmResponse): ToolsOutcome | null {
  const call = res.toolCalls?.[0];
  if (!call) {
    const text = res.text.trim();
    return text ? { kind: 'words', text: text.slice(0, 600) } : null;
  }
  const args = toolArguments(call.arguments);
  switch (call.name) {
    case 'propose_task': {
      if (!args) return null;
      const r = extractionSchema.safeParse({ ...args, is_task: true, answers_previous: false });
      if (!r.success) return null;
      // A task with no title and no time is an empty card, not a task: retry instead (2026-11-11).
      const x = r.data;
      if (!x.title && !x.due_at && !x.start_at) return null;
      return { kind: 'propose_task', extraction: x };
    }
    case 'propose_goal': {
      const r = proposeGoalArgsSchema.safeParse(args);
      return r.success ? { kind: 'propose_goal', args: r.data } : null;
    }
    case 'find_my_tasks': {
      const r = findMyTasksArgsSchema.safeParse(args);
      return r.success ? { kind: 'find_my_tasks', args: r.data } : null;
    }
    case 'get_weather': {
      const r = weatherArgsSchema.safeParse(args);
      return r.success ? { kind: 'get_weather', args: r.data } : null;
    }
    case 'order_luckin': {
      const r = orderLuckinArgsSchema.safeParse(args);
      return r.success ? { kind: 'order_luckin', args: r.data } : null;
    }
    case 'web_search': {
      const r = webSearchArgsSchema.safeParse(args);
      return r.success ? { kind: 'web_search', args: r.data } : null;
    }
    case 'write_document': {
      const r = writeDocumentArgsSchema.safeParse(args);
      return r.success ? { kind: 'write_document', args: r.data } : null;
    }
    default:
      return null;
  }
}
```

### `modules/understanding/document.ts` (report writing)
```ts
    async write(scope, input) {
      const given = input.sources ?? [];
      const query = input.args.search_query;
      const sources = mergeSources([
        given,
        given.length === 0 && query ? await search(scope, input.messageId, query) : [],
      ]);
      const reserved = await reserveModelCall(scope, o.appDb, {
        messageId: input.messageId,
        model: o.llm.model,
        limits: o.limits,
        now: o.now(),
      });
      if (!reserved.ok) return { kind: 'limited', limit: reserved.limit, resetsAt: reserved.resetsAt };
      let text: string;
      try {
        const res = await o.llm.complete({
          system: DOCUMENT_SYSTEM_PROMPT,
          user: documentUserPrompt({
            title: input.args.title,
            request: input.args.request,
            timeIso: input.timeIso,
            results: sources,
          }),
          maxOutputTokens: o.maxOutputTokens,
        });
        await finishModelCall(scope, o.appDb, reserved.usageId, {
          images: 0,
          status: 'ok',
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          costFen: estimateCostFen(o.pricing, res.inputTokens, res.outputTokens),
        });
        text = res.text;
      } catch (err) {
        await finishModelCall(scope, o.appDb, reserved.usageId, {
          images: 0,
          status: 'error',
          inputTokens: 0,
          outputTokens: 0,
          costFen: 0,
        });
        o.log.warn(
          { messageId: input.messageId, kind: err instanceof LlmError ? err.kind : 'unknown' },
          'document writing failed',
        );
        return { kind: 'failed' };
      }
      const body = cleanDocumentBody(text);
      if (!body) {
        o.log.warn({ messageId: input.messageId }, 'document body was not usable');
        return { kind: 'failed' };
      }
      // Only the results the body can cite (numbers 1..n) are listed; all of them were given.
      const artifact = await o.artifacts.create(scope, {
        messageId: input.messageId,
```

## Questions
1. What is the most likely cause, given that failures are intermittent, affect both the tool call and the document call, and the same input later succeeds?
2. Candidates to weigh (add your own): the 30 s timeout being too short for a long tool prompt on this route; `max_tokens` 800 cutting off the tool-call JSON (`finish_reason: "length"` is not checked); `enable_thinking: false` not valid or ignored for DeepSeek on Bailian, so thinking eats the token budget or time; rate limiting (HTTP 429) on a new key; the model answering with text inside `content` instead of a tool call, or with several tool calls; cold start of the first request; response shape differences (`reasoning_content`, `tool_calls` with `arguments` as an object).
3. For each candidate: what log line or one-off check proves it?
4. Propose the smallest code or config change, and a test that would have caught it.
