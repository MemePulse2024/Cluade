// TUNING STEP 2 — every combination, judged on every token at once (development part only; the vault is cut off).
//   • the hold-while-it-lasts families (research/lib/families.js): ~2,000 settings
//   • the app's 8 AI rules: 300 random combinations of all their settings each, plus the standard ones
// A setting is scored on ALL 12 charts together (6 tokens × priced in dollars and in PLS): how many it makes money
// on, and its typical growth. One setting for everyone is much harder to fluke than a setting picked per chart.
//   node research/tune/combos.js   -> research/results/tune/combos-<tf>.json
const path = require("node:path");
const fs = require("node:fs");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const C = require("../lib/candles.js");
const V = require("../lib/vault.js");
const F = require("../lib/families.js");
const OUT = path.join(__dirname, "..", "results", "tune");
const COST = 0.0029 + 0.003;
const ENGINE_SAMPLES = Number(process.env.SAMPLES || 300);

function series(tf) {
  const plsH = C.candles("PLS", "1h", "usd"), plsHourly = { t: Float64Array.from(plsH, (x) => x.time), c: Float64Array.from(plsH, (x) => x.close) };
  const out = [];
  for (const unit of ["usd", "pls"]) for (const sym of C.SYMS) {
    const all = C.candles(sym, tf, unit);
    if (!all) continue;
    const bars = V.devBars(all);                                   // vault cut off first
    if (bars.length - V.FULL_START < 150) continue;
    out.push({ sym, unit, bars, plsHourly });
  }
  return out;
}

function runFamilies({ tf, part, parts }) {
  const S = series(tf), step = C.TF_SEC[tf], cfgs = F.grid().filter((_, k) => k % parts === part), res = [];
  const views = S.map((s) => { const b = F.view(s.bars); const reg = {}; for (const d of [0, 7, 30, 100]) reg[d] = F.regimeFor(b, s.plsHourly, d, step); return { ...s, b, reg, hold: F.simulate(b, new Uint8Array(b.n).fill(1), V.FULL_START, b.n, COST).ret }; });
  for (const cfg of cfgs) {
    const per = views.map((s) => { const w = F.wantOf(s.b, cfg, s.reg[cfg.regime]); const m = F.simulate(s.b, w, V.FULL_START, s.b.n, COST, cfg.trail); return [+(m.ret * 100).toFixed(2), m.trades, +(m.dd * 100).toFixed(1), +(s.hold * 100).toFixed(1)]; });
    res.push({ id: cfg.id, cfg, per });
  }
  return { keys: views.map((s) => `${s.sym}/${s.unit}`), res };
}

function runEngine({ tf, mk, rule }) {
  const { loadEngine } = require("../lib/engine.js");
  const E = loadEngine(); E.setMarket(mk.wpls, mk.breadth);
  const S = series(tf), costs = E.BT_COSTS.realistic, rng = E.btRng(E.btHash(`${tf}|${rule}|combos`));
  const inds = S.map((s) => ({ ...s, ind: E.btBuildIndicatorsRaw(s.bars, tf) }));
  const gs = [E.BT_DEFAULTS[rule]], seen = new Set([E.btKey(E.btNormalize({ ...E.BT_DEFAULTS[rule] }))]);
  for (let k = 0; gs.length < ENGINE_SAMPLES + 1 && k < 5000; k++) { const g = E.btRandomGenome(rng, rule); const key = E.btKey(g); if (!seen.has(key)) { seen.add(key); gs.push(g); } }
  const res = gs.map((g) => ({ id: E.btKey(g), cfg: { fam: "ENGINE", ...g }, per: inds.map((s) => { const m = E.btSimulate(s.ind, E.btNormalize({ ...g }), costs, E.BT_CFG, V.FULL_START, s.ind.n, false); return [+m.netRet.toFixed(2), m.trades, +m.maxDd.toFixed(1), 0]; }) }));
  return { keys: inds.map((s) => `${s.sym}/${s.unit}`), res };
}

if (!isMainThread) parentPort.postMessage(workerData.rule ? runEngine(workerData) : runFamilies(workerData));
else (async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const mk = require("../lib/market.js").market();
  const tfs = (process.env.TFS || "1D,4h,1h").split(",");
  const RULES = ["PULLBACK", "RECLAIM", "SNAPBACK", "BREAKOUT", "MACD", "SUPERTREND", "STOCH", "SQUEEZE"];
  const jobs = [];
  for (const tf of tfs) { for (let p = 0; p < 4; p++) jobs.push({ tf, part: p, parts: 4 }); for (const rule of RULES) jobs.push({ tf, mk, rule }); }
  const byTf = Object.fromEntries(tfs.map((t) => [t, { keys: null, res: [] }])); let next = 0, done = 0; const t0 = Date.now();
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < jobs.length) {
      const j = jobs[next++];
      const r = await new Promise((res, rej) => { const w = new Worker(__filename, { workerData: j }); w.on("message", res); w.on("error", rej); });
      byTf[j.tf].keys = r.keys; byTf[j.tf].res.push(...r.res);
      console.log(`✔ ${j.tf} ${j.rule || "families " + (j.part + 1) + "/4"} (${++done}/${jobs.length}, ${Math.round((Date.now() - t0) / 1000)}s)`);
    }
  }));
  for (const tf of tfs) fs.writeFileSync(path.join(OUT, `combos-${tf}.json`), JSON.stringify(byTf[tf]));
  console.log("saved");
})();
