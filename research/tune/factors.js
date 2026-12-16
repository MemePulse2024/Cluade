// TUNING STEP 1 — what turns a strategy from bad to good?
// For each of the app's 8 AI rules, on every token, timeframe and unit (US dollars and PLS), change ONE setting at a
// time from the rule's standard settings and measure the effect on the development part of the chart only (the vault
// — the last 25% — is cut off before anything is built). A change only counts as real if it helps in most places:
// a change that helps one token on one timeframe is usually luck.
//   node research/tune/factors.js      -> research/results/tune/factors.json + a printed summary
const path = require("node:path");
const fs = require("node:fs");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const C = require("../lib/candles.js");
const V = require("../lib/vault.js");
const OUT = path.join(__dirname, "..", "results", "tune");

// every setting the engine has, each value it allows, plus two that lift the app's caps
function variants(E) {
  const keys = ["trendLen", "regime", "htf", "adxMin", "volF", "flow", "srRoom", "breadth", "trail", "atrMult", "tp1R", "tp2R", "maxHold", "tp1Frac", "fast", "slow", "rsiHi", "rsiLo", "look", "bbK"];
  const out = [];
  for (const k of keys) for (const v of [...new Set(E.BT_SPACE[k])]) out.push({ id: `${k}=${v}`, key: k, set: { [k]: v } });
  // "nocap": no 21-day / 96-candle hold limit and no 6-20% target cap (lets a trade ride a trend)
  out.push({ id: "nocap", key: "nocap", set: {}, nocap: true });
  // "runner": nocap + sell only a third at TP1, far TP2, trail the rest 1.5R under the high
  out.push({ id: "runner", key: "runner", set: { tp1Frac: 0.33, tp2R: 3, trail: 1.5 }, nocap: true });
  return out;
}
function withCaps(E, nocap, fn) {
  if (!nocap) return fn();
  const h = { ...E.HOLD_CAP }, t = JSON.parse(JSON.stringify(E.TF_CAPS));
  for (const k of Object.keys(E.HOLD_CAP)) E.HOLD_CAP[k] = 100000;
  for (const k of Object.keys(E.TF_CAPS)) E.TF_CAPS[k].tp = 50;
  try { return fn(); } finally { Object.assign(E.HOLD_CAP, h); for (const k of Object.keys(t)) Object.assign(E.TF_CAPS[k], t[k]); }
}

function runJob({ unit, tf, mk }) {
  const { loadEngine } = require("../lib/engine.js");
  const E = loadEngine();
  E.setMarket(mk.wpls, mk.breadth);
  const costs = E.BT_COSTS.realistic, VARS = variants(E), cells = [];
  for (const sym of C.SYMS) {
    const all = C.candles(sym, tf, unit);
    if (!all || all.length < 600) continue;
    const bars = V.devBars(all);                                    // the vault is gone before anything is built
    const ind = E.btBuildIndicatorsRaw(bars, tf), n = bars.length;
    for (const rule of E.BT_RULE_KEYS) {
      const base = E.BT_DEFAULTS[rule];
      const sim = (g, nocap) => withCaps(E, nocap, () => E.btSimulate(ind, E.btNormalize({ ...g }), costs, E.BT_CFG, V.FULL_START, n, false));
      const b = sim(base, false);
      const row = { sym, rule, base: { ret: b.netRet, expR: b.expR, trades: b.trades }, v: {} };
      for (const va of VARS) {
        const g = { ...base, ...va.set };
        if (va.key !== "nocap" && va.key !== "runner" && E.btKey(E.btNormalize({ ...g })) === E.btKey(E.btNormalize({ ...base }))) continue;   // same as standard
        const m = sim(g, va.nocap);
        row.v[va.id] = [+m.netRet.toFixed(2), +m.expR.toFixed(4), m.trades];
      }
      cells.push(row);
    }
  }
  return { unit, tf, cells };
}

if (!isMainThread) parentPort.postMessage(runJob(workerData));
else (async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const mk = require("../lib/market.js").market();
  const jobs = []; for (const unit of ["usd", "pls"]) for (const tf of ["15m", "1h", "4h", "1D"]) jobs.push({ unit, tf, mk });
  const results = []; let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < jobs.length) {
      const j = jobs[next++];
      results.push(await new Promise((res, rej) => { const w = new Worker(__filename, { workerData: j }); w.on("message", res); w.on("error", rej); }));
      console.log(`✔ ${j.unit} ${j.tf}`);
    }
  }));
  fs.writeFileSync(path.join(OUT, "factors.json"), JSON.stringify(results));
  // summary: for each change, in how many places did it improve the result (growth of money, log scale), by how much
  const lg = (r) => Math.log(Math.max(1e-6, 1 + r / 100));
  const agg = new Map();
  for (const job of results) for (const c of job.cells) for (const [id, [ret, expR, tr]] of Object.entries(c.v)) {
    const a = agg.get(id) || { n: 0, up: 0, d: [], byTf: {}, byUnit: {}, trRatio: [] };
    const d = lg(ret) - lg(c.base.ret);
    a.n++; if (d > 0) a.up++; a.d.push(d); a.trRatio.push(c.base.trades ? tr / c.base.trades : 1);
    const t = (a.byTf[job.tf] = a.byTf[job.tf] || { n: 0, up: 0 }); t.n++; if (d > 0) t.up++;
    const u = (a.byUnit[job.unit] = a.byUnit[job.unit] || { n: 0, up: 0 }); u.n++; if (d > 0) u.up++;
    agg.set(id, a);
  }
  const med = (x) => { const s = [...x].sort((p, q) => p - q); return s[s.length >> 1]; };
  const rows = [...agg.entries()].map(([id, a]) => ({ id, n: a.n, up: a.up / a.n, medGain: Math.exp(med(a.d)) - 1, trades: med(a.trRatio), byTf: Object.fromEntries(Object.entries(a.byTf).map(([k, t]) => [k, t.up / t.n])), byUnit: Object.fromEntries(Object.entries(a.byUnit).map(([k, t]) => [k, t.up / t.n])) })).sort((x, y) => y.up - x.up);
  fs.writeFileSync(path.join(OUT, "factors-summary.json"), JSON.stringify(rows, null, 1));
  console.log("\nchange            helps   median effect   trades kept   15m  1h  4h  1D   usd pls");
  for (const r of rows) console.log(`${r.id.padEnd(16)} ${(r.up * 100).toFixed(0).padStart(4)}%   ${((r.medGain) * 100).toFixed(1).padStart(8)}%      ${(r.trades * 100).toFixed(0).padStart(5)}%    ${["15m", "1h", "4h", "1D"].map((t) => ((r.byTf[t] || 0) * 100).toFixed(0).padStart(3)).join(" ")}   ${["usd", "pls"].map((u) => ((r.byUnit[u] || 0) * 100).toFixed(0).padStart(3)).join(" ")}`);
})();
