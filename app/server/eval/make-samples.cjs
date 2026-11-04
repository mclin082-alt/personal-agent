// Generates the synthetic eval samples and the test fixtures from samples.json.
// Dev tool: needs the Playwright + Chromium that the dev container provides (not a project dependency).
// Run from app/server:  node eval/make-samples.cjs
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const here = __dirname;
const out = path.join(here, 'samples');
const fixtures = path.join(here, '..', 'test', 'fixtures');
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(fixtures, { recursive: true });
const { samples } = JSON.parse(fs.readFileSync(path.join(here, 'samples.json'), 'utf8'));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>');

const chatHtml = (text) => `<body style="margin:0;background:#ededed;font-family:'WenQuanYi Zen Hei',sans-serif">
  <div style="padding:10px 14px;background:#f7f7f7;border-bottom:1px solid #ddd;font-size:17px;text-align:center">2024级计算机1班(58)</div>
  <div style="padding:16px;display:flex;gap:10px"><div style="width:40px;height:40px;background:#7aa3cc;border-radius:4px"></div>
  <div style="background:#fff;border-radius:6px;padding:10px 12px;font-size:16px;line-height:1.5;max-width:300px">${esc(text)}</div></div>
  <div style="padding:0 16px 16px;display:flex;gap:10px;justify-content:flex-end">
  <div style="background:#95ec69;border-radius:6px;padding:10px 12px;font-size:16px">收到</div><div style="width:40px;height:40px;background:#c9a"></div></div></body>`;
const docHtml = (text) => `<body style="font-family:'WenQuanYi Zen Hei',sans-serif;padding:40px;font-size:18px;line-height:1.8">${esc(text)}</body>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 300 }, deviceScaleFactor: 2 });
  async function screenshot(text, file) {
    await page.setContent(chatHtml(text));
    await page.screenshot({ path: file, fullPage: true });
  }
  async function pdf(html, file) {
    await page.setContent(html);
    await page.pdf({ path: file, format: 'A5' });
  }
  async function scannedPdf(text, file) {
    await page.setContent(docHtml(text));
    const png = await page.screenshot({ fullPage: true });
    await pdf(`<body style="margin:0"><img style="width:100%" src="data:image/png;base64,${png.toString('base64')}"></body>`, file);
  }
  for (const s of samples) {
    if (s.input === 'image') await screenshot(s.text, path.join(out, `${s.id}.png`));
    if (s.input === 'pdf-text') await pdf(docHtml(s.text), path.join(out, `${s.id}.pdf`));
    if (s.input === 'pdf-scan') await scannedPdf(s.text, path.join(out, `${s.id}.pdf`));
  }
  // Test fixtures: one of each kind, plus a 6-page PDF.
  fs.copyFileSync(path.join(out, 'i02.png'), path.join(fixtures, 'notice.png'));
  fs.copyFileSync(path.join(out, 'p01.pdf'), path.join(fixtures, 'notice-text.pdf'));
  fs.copyFileSync(path.join(out, 's01.pdf'), path.join(fixtures, 'notice-scan.pdf'));
  const six = Array.from({ length: 6 }, (_, i) => `<div style="page-break-after:always">第 ${i + 1} 页</div>`).join('');
  await pdf(`<body>${six}</body>`, path.join(fixtures, 'six-pages.pdf'));
  // A 3-page scanned PDF (each page only an image), for the 4-image cap.
  await page.setContent(docHtml('扫描页'));
  const png = (await page.screenshot()).toString('base64');
  const pages = Array.from({ length: 3 }, () => `<div style="page-break-after:always"><img style="width:100%" src="data:image/png;base64,${png}"></div>`).join('');
  await pdf(`<body style="margin:0">${pages}</body>`, path.join(fixtures, 'scan-3-pages.pdf'));
  await browser.close();
  console.log('samples and fixtures written');
})();
