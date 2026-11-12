const { chromium } = require('playwright');
const path = require('path');
const D = __dirname;
const shot = (file, y0, y1, w) => {
  const s = w / 1170, h = Math.round((y1 - y0) * s);
  return `<div class="phone" style="width:${w}px;height:${h}px;background-image:url(data:image/png;base64,${require('fs').readFileSync(path.join(D,file)).toString('base64')});background-size:${w}px auto;background-position:0 ${-Math.round(y0*s)}px"></div>`;
};
const page = (title, sub, body, n) => `
<section class="p"><div class="tag">Personal Agent · 私人 AI 助理</div>
<h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}<div class="body">${body}</div><div class="n">${n}/6</div></section>`;
const pages = [
  `<section class="p cover"><div class="tag">Personal Agent · 私人 AI 助理</div>
   <div class="count">距六级还有 <b>30</b> 天</div>
   <h1 class="big">我的 AI 助理<br>把它排成了每一天</h1>
   <div class="pill">一句话说目标 → 每天做什么 → 做完打勾看进度</div>
   <div class="body">${shot('cal1full.png', 470, 1470, 820)}</div></section>`,
  page('一句话说目标', '它先问清楚：哪部分最弱？几点方便？', shot('chatall.png', 200, 1290, 880), 2),
  page('拆成每天具体做的事', '弱项多排，按你给的时间来', shot('chatall.png', 1830, 2900, 900), 3),
  page('排进日历，每晚几点做什么', '工作日晚上 7–9 点，周末留空', shot('cal2full.png', 3640, 5230, 720), 4),
  page('做完点一下，进度看得见', '本周完成几次、下一步做什么', '<div style="display:flex;flex-direction:column;gap:36px;align-items:center">'+shot('done.png', 370, 845, 920)+shot('done.png', 1800, 2300, 920)+'</div>', 5),
  `<section class="p"><div class="tag">Personal Agent · 私人 AI 助理</div>
   <h1>它现在还能做什么</h1>
   <ul class="list">
     <li><b>📌 群通知 / 截图 → 待办</b><span>自动拆出做什么、几点截止，DDL 不再漏</span></li>
     <li><b>📅 约时间 → 日历</b><span>「明天下午 2 点到 2 点半和导师 coffee chat」</span></li>
     <li><b>🎯 目标 → 每天的计划</b><span>六级、期末、考研，做完打勾看进度</span></li>
     <li><b>🔎 联网查资料 · 写调研报告</b><span>可下载 Word / PDF</span></li>
   </ul>
   <div class="note">接下来：微信里直接转发、到点提醒、帮你跟进（在做）</div>
   <div class="join"><b>怎么用</b><span>① 手机浏览器打开网址（不用下载）<br>② 点「注册」，填注册码<br>③ 在「对话」里说出你的目标</span><em>网址和注册码在评论区置顶 · 首批 100 个名额 · 免费</em></div>
   <div class="n">6/6</div></section>`,
];
const css = `
*{box-sizing:border-box;margin:0}
body{font-family:"PingFang SC","Noto Sans CJK SC","WenQuanYi Zen Hei",sans-serif;color:#0f172a}
.p{width:1080px;height:1440px;position:relative;overflow:hidden;padding:70px 80px 0;
 background:linear-gradient(180deg,#ffffff 0%,#eef4ff 55%,#dbe7ff 100%)}
.tag{display:inline-block;font-size:26px;color:#2563eb;background:#e0ebff;border-radius:999px;padding:10px 24px;font-weight:600}
h1{font-size:68px;line-height:1.25;margin-top:34px;font-weight:800;letter-spacing:1px}
.sub{font-size:34px;color:#475569;margin-top:16px}
.body{display:flex;justify-content:center;margin-top:44px}
.phone{border-radius:36px;box-shadow:0 20px 60px rgba(37,99,235,.18),0 2px 8px rgba(15,23,42,.08);background-repeat:no-repeat;background-color:#fff;border:1px solid #e2e8f0}
.n{position:absolute;right:50px;bottom:36px;font-size:24px;color:#94a3b8}
.cover .count{font-size:64px;font-weight:800;margin-top:44px;color:#0f172a}
.cover .count b{font-size:150px;color:#e5484d;vertical-align:-12px;margin:0 8px}
.cover h1.big{font-size:72px;margin-top:14px}
.pill{display:inline-block;margin-top:26px;font-size:30px;background:#2563eb;color:#fff;border-radius:999px;padding:14px 30px;font-weight:600}
.cover .body{margin-top:40px}
.list{list-style:none;padding:0;margin-top:40px}
.list li{background:#fff;border-radius:28px;padding:26px 34px;margin-bottom:20px;box-shadow:0 6px 24px rgba(37,99,235,.08)}
.list b{display:block;font-size:38px}.list span{display:block;font-size:28px;color:#64748b;margin-top:8px}
.note{font-size:28px;color:#475569;margin:6px 6px 0}
.join{margin-top:28px;background:#2563eb;color:#fff;border-radius:28px;padding:28px 34px}
.join b{font-size:36px;display:block}.join span{display:block;font-size:30px;line-height:1.6;margin-top:8px}
.join em{display:block;font-style:normal;font-size:26px;margin-top:12px;opacity:.9}
`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1440 }, deviceScaleFactor: 1 });
  for (let i = 0; i < pages.length; i++) {
    await p.setContent(`<html><head><style>${css}</style></head><body>${pages[i]}</body></html>`);
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(D, `out-0${i + 1}.png`) });
  }
  await b.close();
})();
