import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const require = createRequire(process.env.FOUNDATION_NODE_MODULES
  ? `${process.env.FOUNDATION_NODE_MODULES}/`
  : '/Users/lll/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/');
const { chromium } = require('playwright');
const base = 'http://localhost:3080';
const evidence = fileURLToPath(new URL('../../docs/delivery/evidence/d01/', import.meta.url));
const upstream = fileURLToPath(new URL('../../work/LibreChat/', import.meta.url));
mkdirSync(evidence, { recursive: true });
const results = [];
const pass = (check) => { results.push({ check, result: 'PASS' }); console.log(`PASS ${check}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 } });
await context.route('**/*', (route) => {
  const url = new URL(route.request().url());
  return ['localhost', '127.0.0.1'].includes(url.hostname) || ['data:', 'blob:'].includes(url.protocol)
    ? route.continue() : route.abort();
});
const page = await context.newPage();
page.setDefaultTimeout(30000);
const email = `foundation-${Date.now()}@example.test`;
const password = randomBytes(24).toString('base64url');
const prompt = `D01 smoke ${Date.now()}`;
try {
  assert.equal((await fetch(`${base}/health`)).status, 200);
  pass('HTTP health');
  await page.goto(`${base}/login`);
  await page.locator('input[name="email"]').waitFor();
  await page.screenshot({ path: `${evidence}login.png` });
  pass('Login page rendered');
  await page.goto(`${base}/register`);
  for (const [id, value] of Object.entries({ name: 'Foundation Tester', username: `foundation${Date.now()}`, email, password, confirm_password: password })) {
    await page.getByTestId(id).fill(value);
  }
  const registration = page.waitForResponse((r) => r.url().endsWith('/api/auth/register') && r.request().method() === 'POST');
  await page.locator('button[type="submit"]').click();
  assert.ok((await registration).ok(), 'Registration failed');
  pass('Registration through UI');
  await page.goto(`${base}/login`);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.getByTestId('text-input').waitFor();
  pass('Login through UI');
  await page.getByTestId('text-input').fill(prompt);
  await page.getByTestId('text-input').press('Enter');
  await page.getByText('Foundation smoke response. Local mock only; no model inference.', { exact: false }).first().waitFor();
  await page.waitForURL(/\/c\/(?!new)[^/]+$/);
  const conversation = page.url();
  await page.screenshot({ path: `${evidence}chat.png` });
  pass('Chat send and streamed mock response');
  await page.reload();
  await page.getByText(prompt, { exact: true }).first().waitFor();
  await page.getByText('Foundation smoke response.', { exact: false }).first().waitFor();
  pass('Refresh restores conversation');
  await page.getByTestId('nav-user').click();
  await page.getByRole('menuitem', { name: /log out/i }).click();
  await page.waitForURL(/\/login/);
  await page.goto(conversation);
  await page.waitForURL(/\/login/);
  pass('Logout redirects protected UI to login');
  execFileSync('docker', ['compose', '-p', 'personal-agent-foundation', '-f', 'docker-compose.yml', '-f', '../../scripts/foundation/compose.override.yaml', 'restart', 'mongodb', 'api'], { cwd: upstream, stdio: 'ignore' });
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${base}/health`)).ok) { ready = true; break; } } catch {}
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  assert.ok(ready, 'Restart health timeout');
  await page.goto(`${base}/login`);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.getByTestId('text-input').waitFor();
  await page.goto(conversation);
  await page.getByText(prompt, { exact: true }).first().waitFor();
  await page.getByText('Foundation smoke response.', { exact: false }).first().waitFor();
  await page.screenshot({ path: `${evidence}restored.png` });
  pass('API and database restart then login restores conversation');
  await page.setViewportSize({ width: 390, height: 844 });
  // Allow responsive layout transitions to settle before capturing evidence.
  await page.waitForTimeout(1000);
  await page.getByTestId('text-input').waitFor();
  await page.screenshot({ path: `${evidence}mobile.png` });
  pass('Mobile viewport screenshot captured (visual review required)');
} catch (error) {
  results.push({ check: 'Smoke execution', result: 'FAIL', error: error.name });
  console.error(`${error.name}: ${error.message.replaceAll(password, '[REDACTED]')}`);
  process.exitCode = 1;
} finally {
  writeFileSync(`${evidence}smoke-results.json`, JSON.stringify({ date: new Date().toISOString(), provider: 'local mock; no inference', results }, null, 2));
  await browser.close();
}
