// Uses only a synthetic QA identity in a private file. Never use a human password.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./', import.meta.url));
const account = JSON.parse(readFileSync(`${root}private/qa-account.json`, 'utf8'));
assert.ok(account.email.endsWith('@example.test'));
const restore = process.argv.includes('--restore');
const base = 'https://chat.47.76.111.236.sslip.io';
const founderConversation = '6d0b05ac-e79d-54d7-b04e-9f932900d78b';
const require = createRequire(process.env.FOUNDATION_NODE_MODULES ? `${process.env.FOUNDATION_NODE_MODULES}/` : '/Users/lll/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/');
const browser = await require('playwright').chromium.launch({ channel: 'chrome', headless: true });
const results = [];
let stage = 'login';
const pass = check => { results.push({ check, result: 'PASS' }); console.log(`PASS ${check}`); };
try {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 } });
  const login = await context.request.post(`${base}/api/auth/login`, { data: { email: account.email, password: account.password } });
  assert.equal(login.status(), 200);
  const { token } = await login.json();
  assert.ok(token);
  const headers = { Authorization: `Bearer ${token}` };
  pass('Independent QA identity logs in over public HTTPS');
  stage = 'configured model';
  const modelResponse = await context.request.get(`${base}/api/models`, { headers });
  assert.equal(modelResponse.status(), 200);
  assert.deepEqual((await modelResponse.json()).Qwen, ['qwen-plus']);
  pass('Cloud UI model list contains actual qwen-plus');
  const page = await context.newPage();
  let checkpoint;
  if (restore) {
    checkpoint = JSON.parse(readFileSync(`${root}private/qa-checkpoint.json`, 'utf8'));
    await page.goto(`${base}/c/${checkpoint.conversationId}`);
  } else {
    await page.goto(`${base}/c/new`);
    await page.getByTestId('text-input').waitFor();
    assert.ok(await page.getByTestId('text-input').isEnabled());
    const prompt = `C01 QA ${Date.now()}：请只回复数字，1+1等于几？`;
    await page.getByTestId('text-input').fill(prompt);
    await page.getByTestId('text-input').press('Enter');
    stage = 'real model response';
    await page.waitForURL(/\/c\/(?!new)[^/]+$/);
    checkpoint = { prompt, conversationId: new URL(page.url()).pathname.split('/').pop() };
    let replied = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      const response = await context.request.get(`${base}/api/messages?conversationId=${checkpoint.conversationId}`, { headers });
      if (response.ok()) {
        const body = await response.json();
        replied = body.messages?.some(message => message.isCreatedByUser === false &&
          (message.text?.trim() || message.content?.some(part => part.text?.trim())));
        if (replied) break;
      }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    assert.ok(replied);
    writeFileSync(`${root}private/qa-checkpoint.json`, JSON.stringify(checkpoint), { mode: 0o600 });
    pass('Public cloud chat UI receives and persists a real Qwen response');
  }
  stage = 'refresh history';
  await page.reload();
  await page.getByText(checkpoint.prompt, { exact: true }).first().waitFor();
  assert.ok(await page.getByTestId('text-input').isEnabled());
  pass(restore ? 'Fresh login after API and Mongo restart restores original conversation' : 'Refresh restores cloud chat and leaves input enabled');
  stage = 'cross-owner access';
  for (const path of [`/api/convos/${founderConversation}`, `/api/messages?conversationId=${founderConversation}`]) {
    const response = await context.request.get(base + path, { headers });
    assert.equal(response.status(), 404);
  }
  const listing = await context.request.get(`${base}/api/convos`, { headers });
  assert.equal(listing.status(), 200);
  assert.ok(!(await listing.text()).includes(founderConversation));
  pass('QA account cannot read founder conversation or find it in its history');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId('text-input').waitFor();
  await page.screenshot({ path: `${root}../../docs/delivery/evidence/c01/cloud-qa-mobile${restore ? '-restored' : ''}.png` });
  pass('Cloud chat renders at phone viewport width; real-phone acceptance still pending');
} catch (error) {
  results.push({ check: stage, result: 'FAIL', type: error.name });
  console.error(`FAIL ${stage} (${error.name}); raw request and credentials withheld.`);
  process.exitCode = 1;
} finally {
  writeFileSync(`${root}../../docs/delivery/evidence/c01/cloud-check${restore ? '-restored' : ''}.json`, JSON.stringify({ date: new Date().toISOString(), environment: 'real ECS, public HTTPS, synthetic QA identity, real Qwen', results }, null, 2));
  await browser.close();
}
