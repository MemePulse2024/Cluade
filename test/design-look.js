// Measures the look in a real browser with the internet switched off, in about 20 seconds: header buttons of one height, the Menu button
// in the middle of its bar, one corner size on buttons, leaderboard rows of one height, nothing wider than the screen.
// Needs playwright, like full-check.js. Run: node test/design-look.js [page.html]
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'PulseSignal.html'), 'utf8');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), bad = [];
  const check = (name, fn) => { try { fn(); console.log('ok    ' + name); } catch (e) { bad.push(name); console.log('WRONG ' + name + ': ' + e.message.split('\n')[0]); } };
  try {
    for (const width of [320, 390, 820, 1440]) {
      const c = await b.newContext({ viewport: { width, height: 844 }, isMobile: width < 1024, hasTouch: width < 1024, serviceWorkers: 'block', reducedMotion: 'reduce' });
      await c.route('**/*', (r) => (r.request().url() === 'http://design.test/' ? r.fulfill({ body: html, contentType: 'text/html' }) : r.abort()));
      await c.addInitScript(() => localStorage.setItem('pulsesignal_welcome', '9'));
      const p = await c.newPage(); await p.goto('http://design.test/', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200);
      const head = await p.evaluate(() => { const bar = document.querySelector('header').getBoundingClientRect(); return [...document.querySelectorAll('.hdr-m, #menu-btn')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 1).map((r) => ({ h: Math.round(r.height), off: Math.abs((r.top + r.bottom - bar.top - bar.bottom) / 2) })); });
      check(`${width}: header buttons are one height and in the middle of the bar`, () => { assert.ok(head.length, 'no header buttons found'); assert.equal(new Set(head.map((x) => x.h)).size, 1, 'heights ' + head.map((x) => x.h)); assert.ok(head.every((x) => x.off <= 2.5), 'off centre by ' + head.map((x) => x.off.toFixed(1))); });
      for (const tab of ['trade', 'markets', 'wallet']) {
        await p.evaluate((t) => setMobileTab(t), tab); await p.waitForTimeout(150);
        const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        check(`${width}: ${tab} is no wider than the screen`, () => assert.ok(wide <= 1, `${wide}px too wide`));
      }
      // made-up rows in the app's own markup: with and without the challenge button, a short and a long name
      const row = (r, n, duel) => `<div class="lg-brow ${r === 2 ? 'me' : ''}"><span class="rk">#${r}</span><span class="nm"><b>${n}</b>${duel ? '<button class="lg-duel-btn">x</button>' : ''}<i>7 trades · worst drop 2.4%</i></span><span class="lg-spark"></span><span class="rt"><b>+5.00%</b><i>score 3.80</i></span></div>`;
      const look = await p.evaluate((rows) => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:9999'; d.innerHTML = rows + '<button class="wm-sec">a</button><button class="wm-pri">b</button>'; document.body.append(d); const h = [...d.querySelectorAll('.lg-brow')].map((e) => Math.round(e.getBoundingClientRect().height)), duel = d.querySelector('.lg-duel-btn').getBoundingClientRect(), rad = [...d.querySelectorAll('button')].map((e) => getComputedStyle(e).borderTopLeftRadius); d.remove(); return { h, duel: [duel.width, duel.height], rad }; }, row(1, 'NightOwl', 1) + row(2, 'NightOwl', 0));
      check(`${width}: leaderboard rows are one height, the challenge button is 44px`, () => { assert.equal(new Set(look.h).size, 1, 'heights ' + look.h); assert.ok(Math.min(...look.duel) >= 44, 'button ' + look.duel); });
      check(`${width}: one corner size on buttons`, () => assert.deepEqual([...new Set(look.rad)], ['6px']));
      await c.close();
    }
  } finally { await b.close(); }
  console.log(bad.length ? `${bad.length} wrong` : 'Look measured: all fine'); process.exitCode = bad.length ? 1 : 0;
})();
