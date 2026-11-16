const { chromium, devices } = require('playwright');
const out = process.argv[2]; const BASE = 'http://localhost:5173';
(async () => {
  const browser = await chromium.launch({ args: ['--lang=zh-CN'], env: { ...process.env, LANG: 'zh_CN.UTF-8', LANGUAGE: 'zh_CN' } }); const d = devices['iPhone 15 Pro'];
  const ctx = await browser.newContext({ storageState: `${out}/state.json`, userAgent: d.userAgent, viewport: { width: 393, height: 759 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
  const page = await ctx.newPage();
  await page.goto(BASE); await page.waitForSelector('.tabbar'); await page.waitForTimeout(1500);
  await page.locator('.ir-item.task .ir-open').last().click({ timeout: 8000 });
  await page.waitForTimeout(600);
  await page.locator('.fm select').first().selectOption({ label: '提前 10 分钟' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/form.png` });
  await browser.close();
})();
