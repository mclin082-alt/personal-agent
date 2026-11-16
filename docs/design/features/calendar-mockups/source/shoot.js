const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const [srcDir, outDir] = process.argv.slice(2);
const runtime = fs.readFileSync(path.join(__dirname, 'mini-dc.js'), 'utf8');
const shots = [['Main', 390, 844], ['Month', 390, 844], ['NewEvent', 390, 844], ['NewTask', 390, 844], ['Chat', 390, 844], ['Wide', 1180, 820]];
(async () => {
  const browser = await chromium.launch();
  for (const [name, w, h] of shots) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    let html = fs.readFileSync(path.join(srcDir, name + '.dc.html'), 'utf8');
    html = html.replace('<script src="./support.js"></script>', '<script>' + runtime + '</script>');
    await page.setContent(html, { waitUntil: 'load' });
    await page.waitForSelector('body[data-ready="1"]');
    await page.screenshot({ path: path.join(outDir, name + '.png'), clip: { x: 0, y: 0, width: w, height: h } });
    await page.close();
  }
  await browser.close();
})();
