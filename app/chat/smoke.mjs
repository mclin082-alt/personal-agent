import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { compose, createInvite } from './ops.mjs';

const require = createRequire(process.env.FOUNDATION_NODE_MODULES
  ? `${process.env.FOUNDATION_NODE_MODULES}/`
  : '/Users/lll/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/');
const { chromium } = require('playwright');
const base = 'http://localhost:3081';
const evidence = fileURLToPath(new URL('../../docs/delivery/evidence/c01/', import.meta.url));
mkdirSync(evidence, { recursive: true });
const results = [];
const pass = check => { results.push({ check, result: 'PASS' }); console.log(`PASS ${check}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const users = ['a', 'b'].map(label => ({
  email: `c01-${label}-${Date.now()}@example.test`,
  username: `c01${label}${Date.now()}`,
  password: randomBytes(24).toString('base64url'),
}));
const contexts = [];
let stage = 'initial registration';
const json = async response => { assert.ok(response.ok(), `HTTP ${response.status()}`); return response.json(); };
try {
  for (const user of users) {
    const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 } });
    contexts.push(context);
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      return ['localhost', '127.0.0.1'].includes(url.hostname) || ['data:', 'blob:'].includes(url.protocol)
        ? route.continue() : route.abort();
    });
    user.context = context;
    const registration = { name: 'Chat Tester', username: user.username, email: user.email, password: user.password, confirm_password: user.password };
    const denied = await context.request.post(`${base}/api/auth/register`, { data: registration });
    stage = 'registration without invitation';
    assert.equal(denied.status(), 403);
    const token = createInvite('smoke', user.email);
    const wrongEmail = await context.request.post(`${base}/api/auth/register`, { data: { ...registration, email: `wrong-${user.email}`, token } });
    stage = 'invitation email binding';
    assert.ok(wrongEmail.status() >= 400);
    const registered = await context.request.post(`${base}/api/auth/register`, { data: { ...registration, token } });
    stage = `invited registration HTTP ${registered.status()}`;
    assert.ok(registered.ok(), `Invited registration HTTP ${registered.status()}`);
    const replay = await context.request.post(`${base}/api/auth/register`, { data: { ...registration, token } });
    stage = 'invitation replay';
    assert.ok(replay.status() >= 400);
    const login = await json(await context.request.post(`${base}/api/auth/login`, { data: { email: user.email, password: user.password } }));
    stage = 'API login';
    user.token = login.token;
    assert.ok(user.token);
    user.headers = { Authorization: `Bearer ${user.token}` };
    // API login sets a refresh cookie; clear it so the next check actually
    // exercises the login form instead of immediately redirecting to chat.
    await context.clearCookies();
  }
  pass('Closed registration, email-bound single-use invitations and independent logins');
  stage = 'model name and client configuration';
  const modelList = await json(await users[0].context.request.get(`${base}/api/models`, { headers: users[0].headers }));
  assert.deepEqual(modelList.Qwen, ['foundation-smoke']);
  const endpointConfig = await json(await users[0].context.request.get(`${base}/api/endpoints`, { headers: users[0].headers }));
  assert.ok(!JSON.stringify(endpointConfig).includes('synthetic-local-fixture'));
  pass('Resolved model name reaches UI and provider key is absent from client endpoint config');

  for (const user of users) {
    const page = await user.context.newPage();
    user.page = page;
    stage = 'UI login page';
    await page.goto(`${base}/login`);
    await page.locator('input[name="email"]').fill(user.email);
    await page.locator('input[name="password"]').fill(user.password);
    await page.locator('button[type="submit"]').click();
    stage = 'UI login redirect';
    await page.getByTestId('text-input').waitFor();
    user.prompt = `C01 private ${user.username}`;
    await page.getByTestId('text-input').fill(user.prompt);
    await page.getByTestId('text-input').press('Enter');
    stage = 'UI mock reply';
    await page.getByText('Foundation smoke response.', { exact: false }).first().waitFor();
    await page.waitForURL(/\/c\/(?!new)[^/]+$/);
    stage = 'own message read';
    user.conversationId = new URL(page.url()).pathname.split('/').pop();
    const messages = await json(await user.context.request.get(`${base}/api/messages?conversationId=${user.conversationId}`, { headers: user.headers }));
    assert.ok(JSON.stringify(messages).includes(user.prompt));
    user.messageId = messages.messages.find(message => message.text?.includes(user.prompt))?.messageId;
    assert.ok(user.messageId);
  }
  pass('Both users send messages through UI and restore their own saved messages');

  for (const [owner, other] of [[users[0], users[1]], [users[1], users[0]]]) {
    for (const path of [
      `/api/convos/${owner.conversationId}`,
      `/api/messages?conversationId=${owner.conversationId}`,
      `/api/messages?conversationId=${owner.conversationId}&messageId=${owner.messageId}`,
    ]) {
      const response = await other.context.request.get(base + path, { headers: other.headers });
      assert.ok([403, 404].includes(response.status()), `Cross-owner read HTTP ${response.status()}`);
    }
    const listing = await json(await other.context.request.get(`${base}/api/convos`, { headers: other.headers }));
    assert.ok(!JSON.stringify(listing).includes(owner.conversationId));
  }
  pass('Cross-user conversation, message ID and history list access denied in both directions');
  const anonymous = await browser.newContext();
  contexts.push(anonymous);
  assert.equal((await anonymous.request.get(`${base}/api/convos/${users[0].conversationId}`)).status(), 401);
  pass('Anonymous history access denied');

  const page = users[0].page;
  await page.reload();
  await page.getByText(users[0].prompt, { exact: true }).first().waitFor();
  pass('Refresh restores conversation');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId('text-input').waitFor();
  assert.ok(await page.getByTestId('text-input').isVisible());
  await page.screenshot({ path: `${evidence}mobile.png` });
  pass('Phone viewport input visible (screenshot needs visual review)');
  stage = 'mobile logout';
  await page.getByRole('button', { name: 'Open sidebar', exact: true }).click();
  await page.getByTestId('nav-user').click();
  await page.getByRole('menuitem', { name: /log out/i }).click();
  await page.waitForURL(/\/login/);
  await page.goto(`${base}/c/${users[0].conversationId}`);
  await page.waitForURL(/\/login/);
  const refresh = await users[0].context.request.post(`${base}/api/auth/refresh`);
  assert.equal(await refresh.text(), 'Refresh token not provided');
  assert.ok(!(await users[0].context.cookies()).some(value => value.name === 'refreshToken'));
  pass('Logout removes browser session and refresh cannot restore it');

  compose('smoke', ['restart', 'mongodb', 'api']);
  stage = 'restart recovery';
  let healthy = false;
  for (let i = 0; i < 90; i++) {
    try { if ((await fetch(`${base}/health`)).ok) { healthy = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert.ok(healthy, 'Restart health timeout');
  for (const user of users) {
    await user.context.clearCookies();
    await user.page.goto(`${base}/login`);
    await user.page.locator('input[name="email"]').fill(user.email);
    await user.page.locator('input[name="password"]').fill(user.password);
    await user.page.locator('button[type="submit"]').click();
    await user.page.getByTestId('text-input').waitFor();
    await user.page.goto(`${base}/c/${user.conversationId}`);
    await user.page.getByText(user.prompt, { exact: true }).first().waitFor();
    await user.page.getByText('Foundation smoke response.', { exact: false }).first().waitFor();
  }
  pass('API and database restart preserves both users and chat histories');
} catch (error) {
  for (let i = 0; i < users.length; i++) {
    if (users[i].page) await users[i].page.screenshot({ path: `${evidence}failure-${i}.png` }).catch(() => {});
  }
  results.push({ check: 'Smoke execution', result: 'FAIL', type: error.name });
  // Assertion messages can embed private requests or locator values. Keep those off stdout.
  console.error(`FAIL ${error.name}; stage=${stage}; actual=${typeof error.actual === 'number' ? error.actual : 'withheld'}`);
  process.exitCode = 1;
} finally {
  writeFileSync(`${evidence}smoke-results.json`, JSON.stringify({ date: new Date().toISOString(), environment: 'local isolated containers', provider: 'synthetic mock; no real inference', results }, null, 2));
  await browser.close();
}
