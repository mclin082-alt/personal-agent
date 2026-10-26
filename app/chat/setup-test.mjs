import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./', import.meta.url));
const temporary = mkdtempSync(join(tmpdir(), 'c01-setup-'));
const path = join(temporary, '.env');
writeFileSync(path, 'MODEL_API_KEY=\nMODEL_BASE_URL=\nMODEL_NAME=qwen-plus\n', { mode: 0o600 });
const child = spawn(process.execPath, ['setup.mjs'], {
  cwd: root, env: { ...process.env, CHAT_SETUP_ENV: path, CHAT_SETUP_PORT: '3091' }, stdio: ['ignore', 'pipe', 'pipe'],
});
const require = createRequire(process.env.FOUNDATION_NODE_MODULES ? `${process.env.FOUNDATION_NODE_MODULES}/` : '/Users/lll/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/');
let browser;
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Setup start timeout')), 10000);
    child.stdout.on('data', data => { if (data.toString().includes('ready at')) { clearTimeout(timer); resolve(); } });
    child.on('exit', code => { clearTimeout(timer); reject(new Error(`Setup exited ${code}`)); });
  });
  browser = await require('playwright').chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('http://localhost:3091');
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  const synthetic = { base: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', key: 'synthetic-key-for-test-only', csrf };
  for (const [label, headers, form] of [
    ['cross-origin', { Origin: 'https://example.test' }, synthetic],
    ['missing-origin', {}, synthetic],
    ['invalid-CSRF', { Origin: 'http://localhost:3091' }, { ...synthetic, csrf: 'incorrect' }],
  ]) {
    const response = await context.request.post('http://localhost:3091/save', { headers, form });
    assert.equal(response.status(), 403, label);
  }
  console.log('PASS Setup rejects cross-origin, missing-origin and invalid-CSRF submissions');
  assert.equal(await page.locator('#base').inputValue(), synthetic.base);
  assert.equal(await page.locator('#model').inputValue(), synthetic.model);
  const normalized = await context.request.post('http://localhost:3091/save', {
    headers: { Origin: 'http://localhost:3091' },
    form: { ...synthetic, base: synthetic.base + '/chat/completions/', model: 'invalid model' },
  });
  assert.equal(normalized.status(), 400);
  assert.ok((await normalized.json()).message.startsWith('模型名称'));
  await page.locator('#key').fill('short-key');
  await page.getByRole('button', { name: '安全保存' }).click();
  await page.getByRole('status').filter({ hasText: 'API key 格式不正确' }).waitFor();
  assert.equal(await page.locator('#key').inputValue(), 'short-key');
  assert.equal(page.url(), 'http://localhost:3091/');
  console.log('PASS Defaults are ready, full endpoint URLs normalize, and field errors preserve the form');
  await page.locator('#key').fill(synthetic.key);
  const saving = page.waitForResponse(response => response.url().endsWith('/save'));
  await page.getByRole('button', { name: '安全保存' }).click();
  assert.equal((await saving).status(), 200);
  await page.getByRole('heading', { name: '已安全保存' }).waitFor();
  assert.ok(readFileSync(path, 'utf8').includes(`MODEL_API_KEY=${synthetic.key}`));
  assert.ok(!(await page.content()).includes(synthetic.key));
  console.log('PASS Real browser form saves synthetic key and clears it from result page');
} finally {
  await browser?.close();
  child.kill('SIGTERM');
  rmSync(temporary, { recursive: true, force: true });
}
