// usage: node topdf.cjs [--footer "<text before page numbers>"] [--no-footer] [--margin <mm>] in.html:out.pdf ...
// Needs the Playwright that is preinstalled in cloud sessions, and Noto Sans CJK fonts.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const argv = process.argv.slice(2);
  let footer = '';
  const fi = argv.indexOf('--footer');
  if (fi >= 0) { footer = argv[fi + 1]; argv.splice(fi, 2); }
  const nf = argv.indexOf('--no-footer');
  const showFooter = nf < 0; if (nf >= 0) argv.splice(nf, 1);
  let mm = 16;
  const mi = argv.indexOf('--margin');
  if (mi >= 0) { mm = Number(argv[mi + 1]); argv.splice(mi, 2); }
  const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const b = await chromium.launch();
  for (const [src, out] of argv.map(a => a.split(':'))) {
    const p = await b.newPage();
    await p.goto('file://' + path.resolve(src));
    await p.waitForFunction(() => document.body.dataset.ready, null, { timeout: 30000 });
    console.log(src, await p.evaluate(() => document.body.dataset.ready));
    await p.pdf({ path: out, format: 'A4', printBackground: true, displayHeaderFooter: showFooter,
      headerTemplate: '<span></span>',
      footerTemplate: `<div style="font-size:8px;color:#888;width:100%;text-align:center;font-family:Noto Sans CJK SC">${footer ? esc(footer) + ' · ' : ''}<span class="pageNumber"></span> / <span class="totalPages"></span></div>`,
      margin: { top: mm + 'mm', bottom: (showFooter ? mm + 2 : mm) + 'mm', left: mm + 'mm', right: mm + 'mm' } });
  }
  await b.close();
})();
