// OPENING THE VAULT — the last 25% of every chart, which no tuning ever saw. Judges ONLY what was written down in
// research/results/tune/preregistered.json (committed before this ran). Each candidate, on each chart:
//   • result on the vault (0.29% fee + 0.3% slippage per side), and with 1% slippage
//   • luck check: the same holdings slid to 300 random times inside the vault (same time invested, same trade
//     lengths, random timing). Beating 97.5% of those = the timing itself mattered.
//   node research/tune/vault.js   -> research/results/tune/vault.json
const fs = require("node:fs"), path = require("node:path");
const C = require("../lib/candles.js");
const V = require("../lib/vault.js");
const F = require("../lib/families.js");
const DIR = path.join(__dirname, "..", "results", "tune");
const COST = 0.0029 + 0.003, HARSH = 0.0029 + 0.01, RUNS = 300;
const pre = JSON.parse(fs.readFileSync(path.join(DIR, "preregistered.json"), "utf8"));
const lg = (r) => Math.log(Math.max(1e-9, 1 + r));
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
// the same holdings, slid by `off` candles inside the window (wrapping round): same exposure, random timing
function slide(want, a, b, off) { const w = Uint8Array.from(want), L = b - a; for (let i = 0; i < L; i++) w[a - 1 + ((i + off) % L)] = want[a - 1 + i]; return w; }
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

const plsH = C.candles("PLS", "1h", "usd"), ph = { t: Float64Array.from(plsH, (x) => x.time), c: Float64Array.from(plsH, (x) => x.close) };
const result = { opened: new Date().toISOString(), charts: {}, candidates: {} };
for (const tf of ["4h", "1D"]) {
  for (const unit of ["usd", "pls"]) for (const sym of C.SYMS) {
    const bars = C.candles(sym, tf, unit); if (!bars) continue;
    const key = `${sym}/${unit}`, n = bars.length, a = V.devEnd(n), b = n;
    if (V.devBars(bars).length - V.FULL_START < 150) continue;                          // as in tuning
    const view = F.view(bars), reg = {}, step = C.TF_SEC[tf];
    const R = (d) => (reg[d] = reg[d] || F.regimeFor(view, ph, d, step));
    const sim = (w, cost, trail) => F.simulate(view, w, a, b, cost, trail).ret;
    const hold = sim(new Uint8Array(n).fill(1), COST, 0), plsOnly = sim(R(30), COST, 0);
    (result.charts[tf] = result.charts[tf] || {})[key] = { from: bars[a].time, to: bars[n - 1].time, candles: b - a, hold, plsOnly };
    for (const c of pre.candidates.filter((x) => x.tf === tf)) {
      const cfgs = c.kind === "per" ? [c.perChart[key]].filter(Boolean) : c.cfgs;
      if (!cfgs.length) continue;
      const wants = cfgs.map((cfg) => F.wantOf(view, cfg, R(cfg.regime)));
      const avg = (cost, ws) => ws.reduce((s, w, k) => s + sim(w, cost, cfgs[k].trail), 0) / ws.length;   // equal money in each
      const ret = avg(COST, wants), harsh = avg(HARSH, wants);
      // luck: each run slides every holding pattern by its own random offset (a sample of up to 150 settings for splits)
      const idx = cfgs.length > 150 ? Array.from({ length: 150 }, () => Math.floor(rnd() * cfgs.length)) : cfgs.map((_, k) => k);
      const sampleRet = idx.reduce((s, k) => s + sim(wants[k], COST, cfgs[k].trail), 0) / idx.length;
      const rand = [];
      for (let r = 0; r < RUNS; r++) rand.push(idx.reduce((s, k) => s + sim(slide(wants[k], a, b, 1 + Math.floor(rnd() * (b - a - 1))), COST, cfgs[k].trail), 0) / idx.length);
      const beat = rand.filter((x) => x < sampleRet).length / RUNS;
      ((result.candidates[c.name] = result.candidates[c.name] || { what: c.what, tf, per: {} }).per)[key] = { ret, harsh, beat, hold, plsOnly };
    }
    process.stdout.write(`${tf} ${key} `);
  }
}
console.log("\n");
for (const [name, c] of Object.entries(result.candidates)) {
  const v = Object.values(c.per), ks = Object.keys(c.per);
  c.summary = { profitable: v.filter((x) => x.ret > 0).length, charts: v.length, beatHold: v.filter((x) => x.ret > x.hold).length, beatLuck: v.filter((x) => x.beat >= 0.975).length,
    median: med(v.map((x) => x.ret)), medianHarsh: med(v.map((x) => x.harsh)), medianHold: med(v.map((x) => x.hold)), medianBeat: med(v.map((x) => x.beat)) };
  const s = c.summary, p = (x) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;
  console.log(`${name.padEnd(14)} profitable ${s.profitable}/${s.charts} · beat holding ${s.beatHold}/${s.charts} · median ${p(s.median)} (1% slippage ${p(s.medianHarsh)}) vs holding ${p(s.medianHold)} · beat random timing (97.5%) on ${s.beatLuck}/${s.charts}, typical ${(s.medianBeat * 100).toFixed(0)}%`);
  console.log("     " + ks.map((k) => `${k} ${p(c.per[k].ret)} (hold ${p(c.per[k].hold)}, luck ${(c.per[k].beat * 100).toFixed(0)}%)`).join(" · "));
}
fs.writeFileSync(path.join(DIR, "vault.json"), JSON.stringify(result, null, 1));
