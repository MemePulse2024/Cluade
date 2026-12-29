// Makes the two pictures shown when a link to the site is posted (docs/garage369-x.png and docs/garage369-duel.jpg).
// Needs the site served locally: python3 -m http.server 8795 -d . ; then NODE_PATH=$(npm root -g) node tools/link-previews.js
const { chromium, devices } = require('playwright'), base = 'http://127.0.0.1:8795/', docs = require('path').join(__dirname, '../docs/');
const fonts = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@500;600;700&family=Russo+One">';
const css = '*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#0b0c0f;color:#f5f6f8;font-family:Barlow;position:relative;overflow:hidden}.bar{position:absolute;inset:0 0 auto;height:10px;background:#e51d31;z-index:3}h1,.race{font-family:"Russo One";font-style:italic;font-weight:400}';
(async () => {
  const b = await chromium.launch(), shot = async (body, file, opt) => { const p = await b.newPage({ viewport: { width: 1200, height: 630 } }); await p.goto(base + 'about.html'); await p.setContent(fonts + `<style>${css}</style>` + body, { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: docs + file, ...opt }); await p.close(); };
  // a real test on the real site, part-way through its replay
  const c = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' }); await c.addInitScript(() => localStorage.setItem('pulsesignal_welcome', '9'));
  const p = await c.newPage(); await p.goto(base + 'index.html', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(3000); await p.evaluate(() => { location.hash = 'bt=t=HEX&q=pls&tf=1D&d=730&s=tscore&b=100000000'; });
  await p.waitForFunction(() => typeof rp !== 'undefined' && rp.sim && !rp.loading, null, { timeout: 30000 }); await p.waitForTimeout(2500);
  await p.evaluate(() => rpAdvance(420)); await p.waitForTimeout(800);
  const phone = (await p.screenshot()).toString('base64');
  const logo = await p.evaluate(async () => { await cardFonts(); const c = document.createElement('canvas'); c.width = 900; c.height = 160; cardLogo(c.getContext('2d'), 6, 118, 100); return c.toDataURL(); });
  await shot(`<div class="bar"></div><img src="${logo}" style="position:absolute;left:62px;top:52px;width:430px">
    <h1 style="position:absolute;left:66px;top:172px;font-size:74px;line-height:1.08">Test it before<br><span style="color:#ff3b4d">you trade it.</span></h1>
    <p style="position:absolute;left:68px;top:362px;width:600px;font-size:31px;line-height:1.35;font-weight:500;color:#c9cdd5">Backtest PulseChain tokens on their real past prices, with fees. Token checks, charts and alerts too. Free, no sign-up.</p>
    <p style="position:absolute;left:68px;top:535px;font-size:34px;font-weight:700;color:#19e6ff">garage369.win <span style="font-size:24px;font-weight:500;color:#a9aeb9;margin-left:10px">Information only, not financial advice</span></p>
    <div style="position:absolute;left:756px;top:46px;width:380px;height:640px;border:8px solid #2d2f37;border-radius:34px;overflow:hidden"><img src="data:image/png;base64,${phone}" style="width:100%;margin-top:0"></div>`, 'garage369-x.png', {});
  const car = (n, clip, x) => `<div style="position:absolute;inset:0;clip-path:polygon(${clip})"><div style="position:absolute;left:${x}px;top:60px;width:760px;height:380px;overflow:hidden"><img src="${base}icons/dna-cars.webp" style="position:absolute;width:1520px;left:${-(n % 2) * 760}px;top:${-Math.floor(n / 2) * 338}px"></div></div>`;
  await shot(`<div class="bar"></div>${car(1, '0 0,620px 0,540px 100%,0 100%', -90)}${car(4, '632px 0,100% 0,100% 100%,552px 100%', 520)}
    <div style="position:absolute;inset:0;background:linear-gradient(#0b0c0f 12%,#0b0c0f00 30%,#0b0c0f00 52%,#0b0c0f 66%)"></div><img src="${logo}" style="position:absolute;left:36px;top:28px;width:300px">
    <h1 style="position:absolute;left:0;right:0;top:196px;text-align:center;font-size:150px">VS</h1><h1 style="position:absolute;left:0;right:0;top:412px;text-align:center;font-size:76px">Who trades better?</h1>
    <p style="position:absolute;left:0;right:0;top:516px;text-align:center;font-size:30px;font-weight:600">One week. $10,000 of pretend money each. Real PulseChain prices.</p>
    <p style="position:absolute;left:0;right:0;top:564px;text-align:center;font-size:32px;font-weight:700;color:#19e6ff">garage369.win</p>`, 'garage369-duel.jpg', { type: 'jpeg', quality: 86 });
  await b.close();
})();
