// Post 03 screens: real app (local copy of main), real model, iPhone 15 Pro size.
// Usage: node shoot.cjs <outDir> [seed] [chat]
const { chromium, devices } = require('playwright');
const fs = require('node:fs');
const BASE = 'http://localhost:5173';
const out = process.argv[2];
const SEED = process.argv.includes('seed');
const CHAT = process.argv.includes('chat');
const STATE = `${out}/state.json`;
fs.mkdirSync(out, { recursive: true });
const at = (d, hm) => `2026-11-${d}T${hm}:00+08:00`;
const ev = (title, d, a, b, location = null) => ({ type: 'attend', title, startAt: at(d, a), dueAt: at(d, b), location, requirements: null });
const task = (title, d, hm, location = null) => ({ type: 'submit', title, startAt: null, dueAt: at(d, hm), location, requirements: null });
const ITEMS = [
  ev('高等数学', 17, '08:00', '09:40', '教三 201'),
  ev('大学英语', 18, '14:00', '15:40', '外语楼 305'),
  ev('物理实验', 19, '15:00', '17:00', '实验楼 B'),
  ev('线性代数', 20, '10:00', '11:40', '教二 104'),
  ev('大学英语', 20, '14:00', '15:40', '外语楼 305'),
  task('交团费', 18, '18:00'),
  ev('四级模拟考', 21, '09:00', '11:00'),
];
const NOTICE = '【重要通知】综合测评自评表请于本周五（11月20日）18:00 前交，电子版发到班长邮箱，文件命名为“学号+姓名”。逾期视为自动放弃，请互相转告！';
(async () => {
  const browser = await chromium.launch();
  if (SEED) {
    const ctx = await browser.newContext();
    const r = await ctx.request.post(`${BASE}/api/auth/register`, { data: { loginIdentifier: `139${String(Date.now()).slice(-8)}`, password: 'post-03-screens', dataNoticeVersion: '2026-11-14' } });
    console.log('register', r.status());
    for (const fields of ITEMS) { const p = await ctx.request.post(`${BASE}/api/tasks`, { data: { fields } }); if (p.status() !== 201) console.log('seed FAILED', fields.title, p.status(), await p.text()); }
    await ctx.storageState({ path: STATE }); await ctx.close();
  }
  const d = devices['iPhone 15 Pro'];
  const ctx = await browser.newContext({ storageState: STATE, userAgent: d.userAgent, viewport: { width: 393, height: 759 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  const shot = async (label, full = false) => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${label}.png`, fullPage: full }); };
  await page.goto(BASE); await page.waitForSelector('.tabbar');
  const say = async (text) => {
    await page.locator('textarea').first().fill(text);
    await page.getByRole('button', { name: 'Send' }).first().click().catch(async () => { await page.keyboard.press('Enter'); });
    await page.waitForTimeout(15000);
  };
  const step = async (l, fn) => { try { await fn(); await shot(l); } catch (e) { console.log(l, 'FAILED', String(e.message).split('\n')[0]); await shot(l + '-FAILED'); } };
  if (CHAT) {
    await say(NOTICE); await shot('chat-1');
    await step('form', () => page.locator('.ir-new, [class*=new]').filter({ hasText: '综合测评' }).first().click());
    await page.getByRole('button', { name: /取消|关闭/ }).first().click().catch(() => page.locator('.fm button').first().click());
    await page.waitForTimeout(500);
    await say('这个提前一天提醒我'); await shot('chat-2');
  }
  await step('todo', async () => { await page.locator('.tabbar').getByRole('tab', { name: '待办' }).click(); await page.waitForSelector('.cv-main'); });
  await page.locator('button').first().click(); await page.getByText('设置').first().click(); await page.waitForTimeout(800);
  await shot('settings-full', true);
  console.log(await page.evaluate(() => [...document.querySelectorAll('.bubble, [class*=bubble], h3, strong')].map(e => e.innerText).join(' | ').slice(0, 800)));
  await browser.close();
})();
