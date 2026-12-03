// Screen check for N17: seeds the mock-up's sample data, then shoots every screen at four widths.
// Usage (API, worker and web running locally, see docs/delivery/n17-finish-guide.md):
//   node scripts/screen-check/n17-shoot.cjs <outDir> seed chat   first run: new user, sample data, two chat messages (real model)
//   node scripts/screen-check/n17-shoot.cjs <outDir>             later runs: same user, screens only
// Writes <outDir>/<width>-<screen>.png and log.txt (failed steps, console errors, sideways scroll).
const { chromium } = require('playwright');
const fs = require('node:fs');
const BASE = 'http://localhost:5173';
const out = process.argv[2];
const SEED = process.argv.includes('seed');
const CHAT = process.argv.includes('chat');
const STATE = `${out}/state.json`;
fs.mkdirSync(out, { recursive: true });

const at = (d, hm) => `2026-11-${d}T${hm}:00+08:00`;
const ev = (title, d, a, b, location = null, extra = {}) => ({
  type: 'attend', title, startAt: at(d, a), dueAt: at(d, b), location, requirements: null, ...extra,
});
const task = (title, d, hm, location = null, extra = {}) => ({
  type: 'submit', title, startAt: null, dueAt: at(d, hm), location, requirements: null, ...extra,
});
const ITEMS = [
  { type: 'attend', title: '四级报名（最后一天）', startAt: at(16, '00:00'), dueAt: at(16, '23:59'), location: null, requirements: null, allDay: true },
  ev('高等数学', 16, '08:00', '09:40', '教三 201'),
  ev('大学英语', 16, '10:00', '11:40', '外语楼 305'),
  task('取快递', 16, '12:00', '菜鸟驿站'),
  ev('社团例会', 16, '13:00', '14:00'),
  task('填助学金申请表', 15, '18:00'),
  ev('线性代数', 17, '08:00', '09:40', '教二 104'),
  task('交团费', 17, '18:00'),
  ev('大学英语', 18, '14:00', '15:40', '外语楼 305'),
  ev('高等数学', 19, '08:00', '09:40', '教三 201'),
  ev('物理实验', 19, '15:00', '17:00', '实验楼 B'),
  ev('线性代数', 20, '10:00', '11:40', '教二 104'),
  ev('四级模拟考', 21, '09:00', '11:00'),
];

(async () => {
  const browser = await chromium.launch();
  const log = [];
  if (SEED) {
    const ctx = await browser.newContext();
    const r = await ctx.request.post(`${BASE}/api/auth/register`, {
      data: { loginIdentifier: `138${String(Date.now()).slice(-8)}`, password: 'screen-check-1', dataNoticeVersion: '2026-11-14' },
    });
    console.log('register', r.status());
    for (const fields of ITEMS) {
      const p = await ctx.request.post(`${BASE}/api/tasks`, { data: { fields } });
      if (p.status() !== 201) console.log('seed FAILED', fields.title, p.status(), await p.text());
    }
    await ctx.storageState({ path: STATE });
    await ctx.close();
  }
  const sizes = [
    ['phone', 390, 844],
    ['ipad-portrait', 820, 1180],
    ['ipad-landscape', 1180, 820],
    ['computer', 1440, 900],
  ];
  for (const [name, width, height] of sizes) {
    const ctx = await browser.newContext({ storageState: STATE, viewport: { width, height }, deviceScaleFactor: 1, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && log.push(`${name} console: ${m.text()}`));
    page.on('pageerror', (e) => log.push(`${name} pageerror: ${e.message}`));
    const shot = async (label) => {
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${out}/${name}-${label}.png` });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 0) log.push(`${name}-${label}: page scrolls sideways by ${over}px`);
    };
    const step = async (label, fn) => {
      try { await fn(); await shot(label); } catch (e) { log.push(`${name}-${label}: STEP FAILED ${String(e.message).split('\n')[0]}`); await shot(`${label}-FAILED`).catch(() => {}); }
    };
    await page.goto(BASE);
    await page.waitForSelector('.tabbar');
    if (CHAT && name === 'phone') {
      const say = async (text) => {
        await page.locator('textarea').first().fill(text);
        await page.keyboard.press('Enter');
        await page.waitForTimeout(1000);
        await page.waitForFunction(() => !document.querySelector('.typing, .pending, [aria-busy="true"]'), null, { timeout: 90000 }).catch(() => {});
        await page.waitForTimeout(12000);
      };
      await step('chat-1-written', () => say('明早十点健身，周五前交实验报告，周三下午两点开组会'));
      await step('chat-2-edited', () => say('组会改到三点'));
      await page.screenshot({ path: `${out}/${name}-chat-full.png`, fullPage: true });
    }
    await step('chat', async () => { await page.getByRole('tab', { name: '对话' }).click(); });
    await step('todo-open', async () => { await page.locator('.tabbar').getByRole('tab', { name: '待办' }).click(); await page.waitForSelector('.cv-main'); });
    if (name === 'phone') {
      await step('panel-full', () => page.locator('.cv-handle').click());
      await step('panel-folded', () => page.locator('.cv-handle').click());
      await step('panel-open-again', () => page.locator('.cv-handle').click());
    }
    // ADR 0044: Muse's tabs and the assistant's panel.
    for (const [tab, shot] of [['动态', 'feed'], ['目标', 'goals'], ['灵感', 'ideas'], ['搜索', 'search'], ['资料库', 'library']])
      await step(shot, () => page.locator('.tabbar').getByRole('tab', { name: tab }).click());
    await step('system-files', () => page.locator('.lib-side-system').click());
    await step('chat-panel', async () => { await page.getByRole('tab', { name: '对话' }).click(); await page.locator('.chat-face').click(); });
    await page.locator('.agent-close').click().catch(() => {});
    await page.locator('.tabbar').getByRole('tab', { name: '待办' }).click();
    const view = (v) => page.locator('.cv-head .segmented').getByRole('tab', { name: v, exact: true }).click();
    await step('day', () => view('日'));
    if (width >= 700) await step('week', () => view('周'));
    await step('month', async () => { await view('月'); await page.locator('.cv-month-cell', { hasText: /^17$/ }).first().click(); });
    await step('day-back', async () => {
      await view('日');
      // Back to today: the month step picked the 17th.
      const today = page.locator('.cv-today');
      if (await today.count()) await today.click();
      await page.locator('.cv-col').first().evaluate((el) => { el.closest('.cv-scroll').scrollTop = 9.5 * (el.clientHeight / 24); });
    });
    // Existing items: an event, a task.
    await step('form-event-existing', () => page.locator('.cv-event', { hasText: '大学英语' }).first().click());
    await page.getByRole('button', { name: '取消' }).click().catch(() => {});
    await step('form-task-existing', () => page.locator('.cv-task-main', { hasText: '取快递' }).first().click());
    await page.getByRole('button', { name: '取消' }).click().catch(() => {});
    // New by +, then the 待办 side of the switch.
    await step('form-new-event', () => page.locator('.cv-add').click());
    await step('form-new-event-bottom', () => page.locator('.fm').evaluate((el) => { (el.closest('.cv-sheet, .cv-side') || el).scrollTo(0, 99999); window.scrollTo(0, 99999); }));
    await step('form-new-task', () => page.locator('.fm-kind').getByRole('tab', { name: '待办' }).click());
    await step('form-repeat-weekly', async () => { await page.locator('.fm select').filter({ hasText: '永不' }).first().selectOption({ index: 2 }); });
    await page.getByRole('button', { name: '取消' }).click().catch(() => {});
    if (name === 'phone') {
      // Tick a task's circle in the panel, then look at chat and tap 「撤销」 on the first reply.
      await step('tick', () => page.locator('.cv-panel .check').first().click());
      await step('undo', async () => {
        await page.getByRole('tab', { name: '对话' }).click();
        // Wait for the conversation to load before looking for the button.
        await page.getByRole('button', { name: /撤销这/ }).first().click({ timeout: 15000 });
        await page.waitForTimeout(800);
      });
      await page.locator('.tabbar').getByRole('tab', { name: '待办' }).click();
    }
    // Tap an empty slot (15:00 on the shown day).
    await step('slot-tap', async () => {
      const col = page.locator('.cv-col').first();
      await col.evaluate((el) => { el.closest('.cv-scroll').scrollTop = 14 * (el.clientHeight / 24); });
      const box = await col.boundingBox();
      const hour = box.height / 24;
      await page.mouse.click(box.x + box.width / 2, box.y + hour * 16.5);
    });
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(`${out}/log.txt`, log.join('\n'));
  console.log(log.join('\n') || 'no problems logged');
})();
