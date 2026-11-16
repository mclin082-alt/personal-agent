// continues with the account in state.json: form (before edit), edit, calendar, settings
const { chromium, devices } = require('playwright');
const out = process.argv[2]; const BASE = 'http://localhost:5173';
(async () => {
  const browser = await chromium.launch(); const d = devices['iPhone 15 Pro'];
  const ctx = await browser.newContext({ storageState: `${out}/state.json`, userAgent: d.userAgent, viewport: { width: 393, height: 759 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
  const page = await ctx.newPage();
  const shot = async (l, full=false) => { await page.waitForTimeout(600); await page.screenshot({ path: `${out}/${l}.png`, fullPage: full }); };
  const step = async (l, fn) => { try { await fn(); await shot(l); } catch (e) { console.log(l, 'FAILED', String(e.message).split('\n')[0]); await shot(l + '-FAILED'); } };
  const say = async (text) => { await page.locator('textarea').first().fill(text); await page.getByRole('button', { name: 'Send' }).first().click(); await page.waitForTimeout(15000); };
  await page.goto(BASE); await page.waitForSelector('.tabbar'); await page.waitForTimeout(1500);
  await shot('chat-1b');
  console.log('titles:', await page.locator('.ir-title').allInnerTexts());
  await step('form', () => page.locator('.ir-item.task .ir-open').first().click({ timeout: 8000 }));
  await page.locator('.cv-sheet button').first().click({ timeout: 5000 }).catch((e) => console.log('close failed'));
  await page.waitForTimeout(600);
  await say('这个提前一天提醒我'); await shot('chat-2');
  await step('todo', async () => { await page.locator('.tabbar').getByRole('tab', { name: '待办' }).click(); await page.waitForSelector('.cv-main'); });
  await page.locator('button').first().click(); await page.getByText('设置').first().click(); await page.waitForTimeout(800);
  await shot('settings-full', true);
  await browser.close();
})();
