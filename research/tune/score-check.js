// Proves the app's Trend Score (js/13c-trend-score.js) is exactly the strategy the Strategy Lab tested:
//   1. the same ~2,600 settings, in the same order, as research/lib/families.js gridRefine
//   2. splitting money across them gives exactly the vault result recorded by tune/vault.js (daily, every chart)
//   3. per setting, the app's positions agree with the research simulator (same return without a stop, same
//      number of trades with one), on every token
//   node research/tune/score-check.js
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const C = require("../lib/candles.js"), V = require("../lib/vault.js"), F = require("../lib/families.js");
const T = require("../../js/13c-trend-score.js");
let checks = 0; const ok = (m) => { checks++; console.log("✔ " + m); };

const strip = (c) => { const { id, ...r } = c; return r; };
assert.deepEqual(T.tsGrid(), F.gridRefine().map(strip));
ok(`same ${T.tsGrid().length} settings, same order`);

const vault = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "results", "tune", "vault.json"), "utf8"));
const plsH = C.candles("PLS", "1h", "usd"), ph = { t: Float64Array.from(plsH, (x) => x.time), c: Float64Array.from(plsH, (x) => x.close) };
for (const sym of C.SYMS) {
  // the vault was judged on the data up to its last candle then (vault.charts["1D"][key].to); the research data has
  // been topped up since, so cut it back there to compare like with like
  const key = `${sym}/usd`, to = vault.charts["1D"] && vault.charts["1D"][key] ? vault.charts["1D"][key].to : Infinity;
  const bars = C.candles(sym, "1D", "usd").filter((x) => x.time <= to), n = bars.length, a = V.devEnd(n);
  const want = vault.candidates["SPLIT-ALL-1D"].per[key];
  if (!want) continue;
  const got = T.tsBacktest(bars, ph, a, n);
  assert.ok(Math.abs(got - want.ret) < 1e-9, `${sym}: app ${got} vs research ${want.ret}`);
  // per setting, against the research simulator
  const b = T.tsView(bars), fb = F.view(bars), step = 86400;
  let compared = 0;
  for (const cfg of T.tsGrid()) {
    const reg = T.tsRegime(b, ph, cfg.regime, step), w = T.tsWant(b, cfg, reg);
    const w2 = F.wantOf(fb, cfg, F.regimeFor(fb, ph, cfg.regime, step));
    assert.deepEqual(w, w2, `${sym} ${JSON.stringify(cfg)} wants differ`);
    const pos = T.tsPositions(b, w, V.FULL_START, cfg.trail);
    const r = F.simulate(fb, w2, V.FULL_START, n, 0.0059, cfg.trail);
    // pos[j] = held at candle j+1's open; every entry ends in exactly one exit (signal, stop or the end of the data)
    let entries = 0, prev = 0; for (let j = V.FULL_START - 1; j <= n - 2; j++) { if (pos[j] && !prev) entries++; prev = pos[j]; }
    if (!cfg.trail) {   // without a stop the return follows from the positions alone
      let eq = 1, held = 0;
      for (let i = V.FULL_START; i < n; i++) {
        const h = pos[i - 1] || 0;
        if (h !== held) { eq *= 1 - 0.0059; held = h; }
        if (held) eq *= (i + 1 < n ? b.o[i + 1] : b.c[i]) / b.o[i];
      }
      if (held) eq *= 1 - 0.0059;
      assert.ok(Math.abs(eq - 1 - r.ret) < 1e-9, `${sym} ${JSON.stringify(cfg)}: ${eq - 1} vs ${r.ret}`);
    }
    assert.equal(entries, r.trades, `${sym} ${JSON.stringify(cfg)}: ${entries} entries vs ${r.trades} trades`);
    compared++;
  }
  const s = T.trendScore(bars, ph);
  ok(`${sym}: vault result identical (${(got * 100).toFixed(2)}%), ${compared} settings agree with the research simulator · score today ${(s.score * 100).toFixed(0)}%`);
}
console.log(`\ntrend score: all ${checks} checks passed`);
