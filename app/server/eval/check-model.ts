/**
 * Model connection check (N09). Run this before `pnpm eval` with a real key:
 *
 *   pnpm model:check
 *
 * It answers, with about 3 tiny calls (a few fen): is the key accepted by this endpoint, do the
 * configured model names exist, does JSON mode work, and does the model reply with a thinking
 * block that would break JSON parsing. It never prints the key or any reply body beyond a short
 * preview of a synthetic prompt.
 */
import { loadConfig } from '../src/platform/config.ts';
import { createOpenAiCompatibleClient, type LlmError } from '../src/platform/llm.ts';

const config = loadConfig();
if (!config.MODEL_API_KEY) {
  console.error('MODEL_API_KEY is not set. Put it in the untracked .env first.');
  process.exit(2);
}
const base = config.MODEL_BASE_URL.replace(/\/$/, '');
console.log(`endpoint: ${base}`);
console.log(`extra body: ${config.MODEL_EXTRA_BODY ? JSON.stringify(config.MODEL_EXTRA_BODY) : '(none)'}`);

// 1. Which models does this key see? (Not every provider implements the listing.)
try {
  const res = await fetch(`${base}/models`, {
    headers: { authorization: `Bearer ${config.MODEL_API_KEY}` },
    signal: AbortSignal.timeout(config.MODEL_TIMEOUT_MS),
  });
  if (!res.ok) {
    console.log(`models listing: HTTP ${res.status} (skipped; the calls below still test the names)`);
  } else {
    const body = (await res.json()) as { data?: { id?: string }[] };
    const ids = new Set((body.data ?? []).map((m) => m.id).filter((x): x is string => !!x));
    for (const [role, name] of [
      ['text', config.MODEL_NAME],
      ['vision', config.MODEL_VISION_NAME],
    ] as const) {
      console.log(`models listing: ${role} model "${name}" ${ids.has(name) ? 'is listed' : 'is NOT listed'}`);
    }
    const similar = [...ids].filter((id) => /qwen.*(flash|plus|vl)/i.test(id)).slice(0, 15);
    if (similar.length) console.log(`similar names offered: ${similar.join(', ')}`);
  }
} catch (err) {
  console.log(`models listing: ${(err as Error).name} (network or timeout)`);
}

// 2. One tiny JSON-mode call per model.
let failed = false;
for (const [role, name] of [
  ['text', config.MODEL_NAME],
  ['vision', config.MODEL_VISION_NAME],
] as const) {
  const client = createOpenAiCompatibleClient({
    baseUrl: config.MODEL_BASE_URL,
    apiKey: config.MODEL_API_KEY,
    model: name,
    timeoutMs: config.MODEL_TIMEOUT_MS,
    ...(config.MODEL_EXTRA_BODY ? { extraBody: config.MODEL_EXTRA_BODY } : {}),
  });
  const started = Date.now();
  try {
    const res = await client.complete({
      system: 'Reply with a JSON object only.',
      user: 'Return {"ok": true} and nothing else.',
      maxOutputTokens: 50,
    });
    const ms = Date.now() - started;
    let json = false;
    try {
      json = typeof JSON.parse(res.text) === 'object';
    } catch {
      json = false;
    }
    const thinking = /<think>/i.test(res.text);
    console.log(
      `${role} "${name}": reply ok in ${ms} ms, tokens in/out ${res.inputTokens}/${res.outputTokens}, ` +
        `strict JSON ${json ? 'yes' : 'NO'}${thinking ? ', contains <think> block' : ''}`,
    );
    if (!json) {
      failed = true;
      console.log(`  preview: ${JSON.stringify(res.text.slice(0, 120))}`);
    }
  } catch (err) {
    failed = true;
    const e = err as LlmError;
    console.log(`${role} "${name}": FAILED ${e.kind ?? e.name}${e.status ? ` HTTP ${e.status}` : ''}`);
    if (e.status === 400)
      console.log(
        '  400 usually means a parameter this model rejects (on DeepSeek, thinking left on; elsewhere try MODEL_EXTRA_BODY={"enable_thinking":false}) or JSON mode unsupported.',
      );
    if (e.status === 401)
      console.log('  401: the key does not match this endpoint (mainland vs international).');
    if (e.status === 404) console.log('  404: model name not found on this endpoint.');
  }
}
process.exit(failed ? 1 : 0);
