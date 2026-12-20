const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), ROOT = '/home/user/Cluade';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 693 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route('https://pulsesignal.test/**', (r) => { const f = path.join(ROOT, new URL(r.request().url()).pathname); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  await ctx.addInitScript(() => localStorage.setItem('pulsesignal_welcome', '9'));
  const p = await ctx.newPage(); let t0 = Date.now(); const mark = {};
  const frames = []; let cdp;
  await p.goto('https://pulsesignal.test/index.html'); await p.waitForTimeout(10000);
  await p.evaluate(() => { const t = document.getElementById('toast-banner'); if (t) t.style.display = 'none'; openBacktestMachine('pair'); });
  for (let i = 0; i < 60; i++) { await p.waitForTimeout(500); if (await p.evaluate(() => !!rp.sim && !rp.loading)) break; }
  // music: the app's own race soundtrack, rendered offline, exported as WAV
  const wav = await p.evaluate(async () => {
    const P = raceVideoPlan({ ...raceReportData(), whale: null, whales: [], sell: null, pls: null, rpm: null, flowIn: [], flowOut: [], bridge: null });
    const buf = await raceMusic(P); if (!buf) return null;
    const ch = buf.getChannelData(0), n = ch.length, dv = new DataView(new ArrayBuffer(44 + n * 2));
    const w = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, buf.sampleRate, true); dv.setUint32(28, buf.sampleRate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, ch[i])) * 32767, true);
    let s = ''; const u = new Uint8Array(dv.buffer); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s);
  });
  if (wav) fs.writeFileSync('vid/music.wav', Buffer.from(wav, 'base64'));
  // capture from here on: the browser's screencast at full device pixels
  cdp = await ctx.newCDPSession(p);
  const snap = async () => { const r = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 88, clip: { x: 0, y: 0, width: 390, height: 693, scale: 2 } }); frames.push({ d: r.data }); };
  await p.evaluate(() => { const t = document.getElementById('toast-banner'); if (t) t.style.display = 'none'; rpPause(); document.querySelector('[data-rpa="restart"]')?.click(); });
  await p.waitForTimeout(600);
  await p.evaluate(() => { const c = document.getElementById('rp-canvas'), m = document.getElementById('rp-modal'); m.scrollTop += c.getBoundingClientRect().top - 90; });
  await p.waitForTimeout(400);
  for (let i = 0; i < 12; i++) await snap();                                   // a short hold on the empty chart
  const total = await p.evaluate(() => rp.sim.b.c.length);
  const steps = 420, per = Math.max(1, Math.ceil(total / steps));               // ~14 s of replay at 30 fps
  for (let k = 0; k < steps; k++) {
    const done = await p.evaluate((n) => { rpAdvance(n); return rp.sim.i >= rp.sim.b.c.length - 1; }, per);
    await p.waitForTimeout(25); await snap(); if (done) break;
  }
  for (let i = 0; i < 24; i++) await snap();                                   // finish flag
  // glide down to the scoreboard
  const dist = await p.evaluate(() => { const e = document.getElementById('rp-endbox') || document.getElementById('rp-end'); const m = document.getElementById('rp-modal'); return e ? e.getBoundingClientRect().top - 20 : 0; });
  for (let i = 1; i <= 36; i++) { await p.evaluate(([d, f]) => { const m = document.getElementById('rp-modal'); m.__base ??= m.scrollTop; m.scrollTop = m.__base + d * (1 - Math.pow(1 - f, 3)); }, [dist, i / 36]); await snap(); }
  for (let i = 0; i < 120; i++) frames.push(frames[frames.length - 1]);        // hold the result 4 s

  frames.forEach((f, i) => fs.writeFileSync(`vid/frames/${String(i).padStart(5, '0')}.jpg`, Buffer.from(f.d, 'base64')));
  console.log('frames', frames.length, 'music', !!wav); await ctx.close(); await b.close();
})();
