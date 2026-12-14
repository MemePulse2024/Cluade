// Scroll stress test: 40s of non-stop scrolling (mouse wheel or finger swipes) while the app loads, CPU slowed 4x.
// Needs Playwright (npm i playwright). Run: node test/scroll-stress.js "$PWD/PulseSignal.html" phone new
//                                     or: node test/scroll-stress.js "$PWD/PulseSignal.html" desktop new
const { chromium, devices } = require("playwright");
(async () => {
  const [file, mode, label] = [process.argv[2], process.argv[3], process.argv[4]];
  const b = await chromium.launch({ ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY }, args: ["--ignore-certificate-errors"] } : {}) });
  const ctx = await b.newContext(mode === "phone" ? { ...devices["iPhone 13"] } : { viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem("pulsesignal_welcome", "99"); } catch (_) {} });   // a returning visitor: the first-visit notice would lock scrolling
  await ctx.addInitScript(() => {
    window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push([e.startTime, e.duration]); }).observe({ type: "longtask", buffered: true });
    window.__frames = []; let last = 0; const f = (t) => { if (last) window.__frames.push([t, t - last]); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
  });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  if (process.env.PROF) { await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 500 }); await cdp.send("Profiler.start"); }
  await p.goto("file://" + file);
  await p.waitForTimeout(5000);
  const t0 = await p.evaluate(() => performance.now());
  const end = Date.now() + 40000;
  let dir = 1, moved = 0;
  while (Date.now() < end) {
    const y0 = await p.evaluate(() => scrollY), max = await p.evaluate(() => document.scrollingElement.scrollHeight - innerHeight);
    if (y0 >= max - 5) dir = -1; if (y0 <= 5) dir = 1;
    if (mode === "phone") {
      const sx = 150, sy = dir > 0 ? 500 : 200;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: sx, y: sy }] });
      for (let i = 1; i <= 16; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: sx, y: sy - dir * i * 16 }] }); await p.waitForTimeout(16); }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      for (let i = 0; i < 10; i++) { await p.mouse.move(700, 450); await p.mouse.wheel(0, dir * 100); await p.waitForTimeout(16); }
    }
    moved += Math.abs((await p.evaluate(() => scrollY)) - y0);
  }
  const r = await p.evaluate((t0) => {
    const fr = window.__frames.filter(([t]) => t > t0).map(([, d]) => d).sort((a, b) => a - b);
    const lt = window.__long.filter(([t]) => t > t0);
    return { frames: fr.length, janky: fr.filter((d) => d > 34).length, bad: fr.filter((d) => d > 100).length, p99: fr[Math.floor(fr.length * 0.99)].toFixed(0), worst: fr[fr.length - 1].toFixed(0), long: lt.length, longMs: Math.round(lt.reduce((a, [, d]) => a + d, 0)), worstLong: Math.round(Math.max(0, ...lt.map(([, d]) => d))) };
  }, t0);
  if (process.env.PROF) require("fs").writeFileSync(process.env.PROF, JSON.stringify((await cdp.send("Profiler.stop")).profile));
  console.log(`${label.padEnd(5)} ${mode.padEnd(7)} 40s non-stop scrolling: moved ${moved}px · frames ${r.frames} · janky ${r.janky} (${(100 * r.janky / r.frames).toFixed(1)}%) · visible hitches >100ms ${r.bad} · 99% of frames under ${r.p99}ms · freezes ${r.long} (${r.longMs}ms, worst ${r.worstLong}ms)`);
  await b.close();
})();
