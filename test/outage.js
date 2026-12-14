// Outage test: blocks each data source in turn (and then all of them) and reports how the app copes.
// Needs Playwright (npm i playwright). Run: node test/outage.js
const { chromium } = require("playwright");
(async () => {
  const cases = [["DexScreener down", /dexscreener/], ["GeckoTerminal down", /geckoterminal/], ["PulseX subgraph down", /graph\.pulsechain/], ["Chain RPC down", /rpc\.pulsechain|publicnode/], ["Explorer down", /scan\.pulsechain/], ["Everything offline", /^https?:\/\/(?!fonts)/]];
  const b = await chromium.launch({ ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY }, args: ["--ignore-certificate-errors"] } : {}) });
  for (const [name, re] of cases) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
    await ctx.addInitScript(() => localStorage.setItem("pulsesignal_welcome", "9"));
    await ctx.route("**/*", (r) => (re.test(r.request().url()) ? r.abort("internetdisconnected") : r.continue()));
    const p = await ctx.newPage();
    const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("file://" + require("path").resolve(__dirname, "..", "PulseSignal.html") + "");
    await p.waitForTimeout(45000);
    const s = await p.evaluate(() => ({
      src: document.getElementById("src-health")?.innerText.replace(/\s+/g, " ").slice(0, 200),
      price: document.getElementById("selected-spot-main")?.innerText, trust: document.getElementById("price-trust")?.innerText,
      chart: document.getElementById("chart-source-badge")?.innerText.slice(0, 90),
      wl: document.querySelectorAll("#watchlist-container .watchlist-item").length,
      banner: document.getElementById("net-blocked-banner")?.innerText.slice(0, 80) || "",
      fatal: document.getElementById("fatal-bar")?.innerText.slice(0, 120) || "",
      shield: (document.getElementById("shield-card")?.innerText.match(/Uptrend|Downtrend|loading[^\n]*/g) || []).slice(0, 2).join(","),
      token: document.getElementById("contract-card")?.innerText.split("\n").slice(1, 3).join(" / ").slice(0, 120),
    }));
    console.log(`== ${name}\n   sources: ${s.src}\n   price: ${s.price} (${s.trust}) · chart: ${s.chart}\n   watchlist rows ${s.wl} · shield: ${s.shield} · token check: ${s.token}\n   banner: ${s.banner} · fatal: ${s.fatal} · page errors: ${errs.length ? errs.join(" | ").slice(0, 200) : "none"}`);
        await ctx.close();
  }
  await b.close();
})();
