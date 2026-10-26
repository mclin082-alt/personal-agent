import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./', import.meta.url));
const config = Object.fromEntries(readFileSync(`${root}.env`, 'utf8').trim().split('\n').map(line => line.split(/=(.*)/s).slice(0, 2)));
if (!config.MODEL_API_KEY || !config.MODEL_BASE_URL) {
  console.error('Model authorization is not configured.');
  process.exit(2);
}
const url = new URL(config.MODEL_BASE_URL);
if (url.protocol !== 'https:' || !url.hostname.endsWith('.aliyuncs.com') || url.username || url.password || url.search || url.hash) throw new Error('Expected official Qwen endpoint');
const results = [];
const messages = [{ role: 'user', content: '请用一句简短中文介绍你能帮我做什么。' }];
for (let turn = 0; turn < 2; turn++) {
  const started = Date.now();
  try {
    const response = await fetch(`${config.MODEL_BASE_URL}/chat/completions`, {
      method: 'POST', headers: { Authorization: `Bearer ${config.MODEL_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: config.MODEL_NAME, messages, stream: false, max_tokens: 128, enable_thinking: false }),
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) {
      results.push({ turn: turn + 1, result: 'FAIL', status: response.status() });
      process.exitCode = 1;
      break;
    }
    const body = await response.json();
    const content = body.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new Error('Empty completion');
    results.push({ turn: turn + 1, result: 'PASS', latencyMs: Date.now() - started, nonemptyReply: true });
    messages.push({ role: 'assistant', content }, { role: 'user', content: '把刚才的回答再简短一点。' });
  } catch {
    results.push({ turn: turn + 1, result: 'FAIL', reason: 'network-or-response-failure' });
    process.exitCode = 1;
    break;
  }
}
const evidence = `${root}../../docs/delivery/evidence/c01/`;
mkdirSync(evidence, { recursive: true });
writeFileSync(`${evidence}qwen-check.json`, JSON.stringify({ date: new Date().toISOString(), provider: 'Qwen', model: config.MODEL_NAME, results }, null, 2));
console.log(JSON.stringify({ provider: 'Qwen', results }));
