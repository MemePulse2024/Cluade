// Soak test: leaves the app open for N minutes (default 15), reporting memory, page size, freezes and errors each minute.
// Needs Playwright (npm i playwright). Run: node test/soak.js 15
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY }, args: ["--ignore-certificate-errors"] } : {}) });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { localStorage.setItem("pulsesignal_welcome", "9"); window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(e.duration); }).observe({ type: "longtask", buffered: true }); });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Performance.enable");
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && !/Failed to load|CORS|429/.test(m.text()) && errs.push("console: " + m.text().slice(0, 120)));
  await p.goto("file://" + require("path").resolve(__dirname, "..", "PulseSignal.html") + "");
  const mins = Number(process.argv[2] || 15);
  for (let m = 1; m <= mins; m++) {
    await p.waitForTimeout(60000);
    if (m === 5) await p.click('.tf-btn[data-tf="1h"]').catch(() => {});      // a bit of use along the way
    if (m === 8) await p.evaluate(() => selectCoin(HEX_ADDR));
    if (m === 11) await p.click('.tf-btn[data-tf="15m"]').catch(() => {});
    const met = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
    const lt = await p.evaluate(() => { const a = window.__long.splice(0); return [a.length, Math.round(a.reduce((x, y) => x + y, 0)), Math.round(Math.max(0, ...a))]; });
    console.log(`min ${String(m).padStart(2)}: memory ${(met.JSHeapUsedSize / 1048576).toFixed(0)} MB · page elements ${met.Nodes} · listeners ${met.JSEventListeners} · freezes ${lt[0]} (${lt[1]}ms, worst ${lt[2]}ms) · errors so far ${errs.length}`);
  }
  if (errs.length) console.log("ERRORS:\n" + [...new Set(errs)].slice(0, 10).join("\n"));
  await b.close();
})();
