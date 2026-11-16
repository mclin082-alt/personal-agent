// Post 03 pages: lays the real app screens (this folder) into six 1080×1440 images.
// Usage: node compose.cjs   → writes ../01.png … ../06.png
// The lock screen, the group chat and the phone frame are drawn here; the app screens are screenshots.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const D = __dirname;
const b64 = (f) => fs.readFileSync(path.join(D, f)).toString('base64');
const SRC_W = 1179;
// A crop of a screenshot, y0..y1 in source pixels, shown w wide.
const crop = (file, y0, y1, w, x0 = 0, x1 = SRC_W) => {
  const s = w / (x1 - x0);
  return `<div class="crop" style="width:${w}px;height:${Math.round((y1 - y0) * s)}px;background-image:url(data:image/png;base64,${b64(file)});background-size:${Math.round(SRC_W * s)}px auto;background-position:${-Math.round(x0 * s)}px ${-Math.round(y0 * s)}px"></div>`;
};
const statusBar = (w, color = '#0f172a', time = '9:41') => {
  const u = w / 393;
  return `<div class="sb" style="height:${54 * u}px;color:${color};font-size:${16 * u}px;padding:${6 * u}px ${30 * u}px 0 ${44 * u}px">
    <span>${time}</span><i class="island" style="width:${112 * u}px;height:${32 * u}px;top:${11 * u}px"></i>
    <svg width="${70 * u}" height="${13 * u}" viewBox="0 0 70 13" fill="${color}"><rect x="0" y="8" width="3" height="5" rx="1"/><rect x="5" y="6" width="3" height="7" rx="1"/><rect x="10" y="3" width="3" height="10" rx="1"/><rect x="15" y="0" width="3" height="13" rx="1"/>
    <path d="M25 5a9 9 0 0 1 13 0l-1.6 1.7a6.7 6.7 0 0 0-9.8 0zM28.2 8.3a4.6 4.6 0 0 1 6.6 0L31.5 12z"/>
    <rect x="44" y="0.5" width="22" height="12" rx="3.5" fill="none" stroke="${color}" opacity=".45"/><rect x="45.8" y="2.3" width="15" height="8.4" rx="2"/><rect x="67.2" y="4.2" width="1.6" height="4.6" rx=".8" opacity=".5"/></svg></div>`;
};
// An iPhone with an app screen: status bar drawn on the screen's own background, then the crop.
const phone = (file, y0, y1, w, bg = '#ffffff') =>
  `<div class="phone" style="width:${w + 28}px"><div class="screen" style="background:${bg}">${statusBar(w)}${crop(file, y0, y1, w)}</div></div>`;
const ICON = `<svg class="ic" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#2563eb"/><path d="M150 268l70 70 142-162" fill="none" stroke="#fff" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const notif = (body, when = '现在') => `<div class="notif">${ICON}<div><b>交综合测评自评表</b><span>${body}</span></div><em>${when}</em></div>`;
// A drawn lock screen (not a screenshot): the notification text is what the server sends.
const lock = (w, h, body, clock) => {
  const u = w / 393;
  return `<div class="phone" style="width:${w + 28}px"><div class="screen lock" style="height:${h}px;--u:${u}px">${statusBar(w, '#fff', '')}
    <div class="ldate">11月20日 星期五</div><div class="ltime">${clock}</div>${notif(body)}</div></div>`;
};
const badge = (t) => `<div class="badge">${t}</div>`;
const N = (n) => `<div class="n">${n} / 6</div>`;
const BR = 'Personal Agent · AI 助理';

const pages = [
  // 1 cover
  `<section class="p">${badge(BR)}
    <h1 class="xl">不是没看到通知<br><mark>是到点没想起来</mark></h1>
    <p class="sub">群通知丢给它，到点提醒你</p>
    <div class="stage" style="margin-top:64px">${lock(640, 900, '今天 下午 6:00 截止 · 还有 1 小时', '17:00')}</div></section>`,
  // 2 the pain
  `<section class="p">${badge('先说一个场景')}
    <h1>这种事，<mark>你也有过吧</mark></h1>
    <div class="group"><div class="gname">2024 级 3 班通知群（46）</div>
      <div class="gday">周三 09:12</div>
      <div class="grow"><i class="av a1">班</i><div><small>班长</small><p class="gb">【重要通知】综合测评自评表请于本周五（11月20日）18:00 前交，电子版发到班长邮箱，文件命名为“学号+姓名”。逾期视为自动放弃，请互相转告！</p></div></div>
      <div class="grow me"><div><p class="gb mine">收到</p></div><i class="av a3">我</i></div>
    </div>
    <div class="tl">
      <div><b>周三</b><span>看到通知<br>回了「收到」</span></div><u></u>
      <div><b>周五 18:00</b><span>截止</span></div><u></u>
      <div class="bad"><b>周五 21:00</b><span>才想起来 😵</span></div>
    </div>
    <p class="quote">不是不重要，<br>是<mark>没人在那个时间提醒你</mark></p>${N(2)}</section>`,
  // 3 hand it over
  `<section class="p">${badge('第 1 步')}
    <h1>把通知<mark>丢给它</mark></h1>
    <p class="sub">文字、截图都行，直接写进日历<br>写错了点开改，或一键撤销</p>
    <div class="stage" style="margin-top:48px">${phone('chat-1.png', 0, 1440, 660)}</div>${N(3)}</section>`,
  // 4 it reminds you
  `<section class="p">${badge('第 2 步')}
    <h1>到点，<mark>它提醒你</mark></h1>
    <p class="sub">默认提前 10 分钟，点开就是这件事</p>
    <div class="solo">${notif('今天 下午 6:00 截止 · 还有 10 分钟')}</div>
    <div class="tap">👇 点开</div>
    <div class="stage" style="margin-top:22px">${phone('form.png', 0, 1260, 560, '#f1f2f4')}</div>${N(4)}</section>`,
  // 5 it listens
  `<section class="p">${badge('第 3 步')}
    <h1>想早点知道，<br><mark>说一句就行</mark></h1>
    <div class="card" style="margin-top:44px">${crop('chat-2.png', 640, 1225, 860)}</div>
    <p class="sub" style="margin-top:36px">还可以这样说</p>
    <div class="chips"><span>这个不用提醒了</span><span>以后默认提前 20 分钟提醒</span></div>
    <p class="sub" style="margin-top:36px">也可以在设置里改默认时间</p>
    <div class="card" style="margin-top:24px">${crop('settings-full.png', 1712, 1912, 860, 50, 1129)}</div>${N(5)}</section>`,
  // 6 how to start
  `<section class="p">${badge('不用注册 · 先试 3 条')}
    <h1>怎么开始用</h1>
    <ol class="steps">
      <li><i>1</i><div><b>网址在<mark>评论区置顶</mark></b><span>手机浏览器打开，点「开始试用」<br>不用注册，先试 3 条</span></div></li>
      <li><i>2</i><div><b>想继续用再注册</b><span>手机号或邮箱 + 密码，试过的内容都还在</span></div></li>
      <li><i>3</i><div><b>要收到提醒（iPhone / iPad）</b><span>Safari 打开 → 分享 → 添加到主屏幕<br>→ 从主屏幕打开 → 注册 → 开启提醒</span></div></li>
    </ol>
    <div class="box">· 免费<br>· 安卓暂时收不到提醒，只能自己点开看<br>· 只处理你主动发给它的内容<br>· 想删号说一声，账号和数据一起删</div>
    <div class="foot"><span>一个人做的 AI 助理，在认真改</span><span>进群 👉 笔记下方群聊</span></div></section>`,
];
const css = `
*{box-sizing:border-box;margin:0}
body{font-family:"Inter","Noto Sans CJK SC","Noto Color Emoji",sans-serif;color:#141414}
.p{width:1080px;height:1440px;position:relative;overflow:hidden;padding:84px 80px 0;background:#faf7f0}
.badge{display:inline-block;background:#141414;color:#ffd84d;font-size:32px;font-weight:700;border-radius:14px;padding:14px 24px;letter-spacing:1px}
h1{font-size:92px;line-height:1.22;font-weight:900;margin-top:44px;letter-spacing:1px}
h1.xl{font-size:104px}
mark{background:linear-gradient(transparent 58%,#ffe066 58%);color:inherit;padding:0 4px}
.sub{font-size:38px;line-height:1.5;color:#55524c;margin-top:26px}
.stage{display:flex;justify-content:center}
.n{position:absolute;right:56px;bottom:40px;font-size:26px;color:#a8a39a}
.phone{background:#111;border-radius:78px;padding:14px;box-shadow:0 30px 80px rgba(20,20,20,.22)}
.screen{border-radius:64px;overflow:hidden;position:relative}
.sb{display:flex;justify-content:space-between;align-items:center;font-weight:600;position:relative}
.island{position:absolute;left:50%;transform:translateX(-50%);background:#000;border-radius:999px}
.crop{background-repeat:no-repeat}
.card{border-radius:36px;overflow:hidden;box-shadow:0 16px 50px rgba(20,20,20,.12);background:#fff;width:fit-content;margin-left:auto;margin-right:auto;border:1px solid #ebe6da}
.lock .notif{gap:18px;padding:24px 22px}.lock .notif span{font-size:26px}.lock .notif b{font-size:32px}.lock .notif .ic{width:76px;height:76px}
.lock{background:linear-gradient(165deg,#1e3a8a 0%,#4338ca 45%,#7c3aed 100%);color:#fff;text-align:center}
.ldate{font-size:calc(22*var(--u));font-weight:600;margin-top:calc(34*var(--u));opacity:.92}
.ltime{font-size:calc(96*var(--u));font-weight:700;line-height:1.1;letter-spacing:-2px}
.notif{display:flex;align-items:center;gap:22px;text-align:left;background:rgba(255,255,255,.88);color:#141414;border-radius:40px;padding:26px 28px;margin:70px 22px 0;position:relative}
.notif .ic{width:84px;height:84px;flex:none;border-radius:20px}
.notif b{display:block;font-size:34px;font-weight:700}
.notif span{display:block;font-size:30px;white-space:nowrap;color:#3c3c43;margin-top:6px}
.notif em{position:absolute;right:30px;top:24px;font-style:normal;font-size:24px;color:#6b6b70}
.solo .notif{margin:44px 0 0;background:#fff;box-shadow:0 14px 44px rgba(20,20,20,.14);border:1px solid #ebe6da}
.tap{text-align:center;font-size:32px;color:#55524c;margin-top:22px;font-weight:600}
.group{background:#ededed;border-radius:36px;margin-top:50px;padding:0 30px 34px;overflow:hidden}
.gname{background:#e2e2e2;margin:0 -30px;padding:22px 0;text-align:center;font-size:30px;font-weight:600}
.gday{text-align:center;color:#9a9a9a;font-size:24px;margin:22px 0 6px}
.grow{display:flex;gap:18px;margin-top:20px;align-items:flex-start}
.grow.me{justify-content:flex-end}
.av{flex:none;width:76px;height:76px;border-radius:14px;color:#fff;font-style:normal;font-size:34px;font-weight:700;display:flex;align-items:center;justify-content:center}
.a1{background:#e58b4a}.a2{background:#5b8def}.a3{background:#141414;color:#ffd84d}
.grow small{font-size:22px;color:#8a8a8a;display:block;margin-bottom:6px}
.gb{background:#fff;border-radius:16px;padding:18px 22px;font-size:30px;line-height:1.5;max-width:720px}
.gb.mine{background:#ffe066}
.chips{display:flex;flex-wrap:wrap;gap:18px;margin-top:22px}.chips span{background:#dbe7ff;border-radius:999px;padding:16px 30px;font-size:34px;color:#141414}
.tl{display:flex;align-items:flex-start;justify-content:space-between;margin-top:54px}
.tl div{flex:none;width:250px;text-align:center}
.tl b{display:inline-block;background:#141414;color:#fff;font-size:30px;border-radius:999px;padding:10px 24px}
.tl span{display:block;font-size:30px;color:#55524c;margin-top:14px;line-height:1.4}
.tl u{flex:1;height:4px;background:#141414;margin-top:28px;border-radius:2px;opacity:.25}
.tl .bad b{background:#e5484d}.tl .bad span{color:#e5484d;font-weight:700}
.quote{font-size:50px;font-weight:900;line-height:1.45;margin-top:52px}
.steps{list-style:none;padding:0;margin-top:70px}
.steps li{display:flex;gap:30px;margin-bottom:52px;align-items:flex-start}
.steps i{flex:none;width:68px;height:68px;border-radius:50%;background:#141414;color:#ffd84d;font-style:normal;font-weight:800;font-size:36px;display:flex;align-items:center;justify-content:center;margin-top:6px}
.steps b{display:block;font-size:46px;font-weight:800}
.steps span{display:block;font-size:32px;color:#6b665d;margin-top:10px;line-height:1.5}
.box{border:3px dashed #ddd6c6;background:#fff;border-radius:28px;padding:36px 44px;font-size:32px;line-height:1.75;color:#3d3a35;margin-top:10px}
.foot{position:absolute;left:80px;right:80px;bottom:56px;display:flex;justify-content:space-between;font-size:28px;color:#8f8a80}
`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1440 }, deviceScaleFactor: 1 });
  for (let i = 0; i < pages.length; i++) {
    await p.setContent(`<html><head><style>${css}</style></head><body>${pages[i]}</body></html>`);
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(D, '..', `0${i + 1}.png`) });
  }
  await b.close();
})();
