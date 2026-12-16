// TUNING STEP 3 — refine around what worked, and TEST THE PICKING ITSELF (development part only; vault cut off).
// Picking "the best settings" always looks good on the data it was picked on. So inside the development part:
// pick using only the candles before a moment, trade the next stretch with the pick, move on (4 stretches).
// If picking works, the picks beat holding and beat the plain "only while PLS is rising" filter on candles they
// were not picked on. Two ways of picking are tested:
//   ONE FOR ALL: the setting profitable on the most charts (then the best typical growth)
//   PER TOKEN:   among settings profitable on 80%+ of charts, the best one on that token's own chart
//   node research/tune/refine.js   -> research/results/tune/refine-<tf>.json
const path = require("node:path");
const fs = require("node:fs");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const C = require("../lib/candles.js");
const V = require("../lib/vault.js");
const F = require("../lib/families.js");
const OUT = path.join(__dirname, "..", "results", "tune");
const COST = 0.0029 + 0.003;
const CUTS = [0.5, 0.625, 0.75, 0.875, 1];      // of the development part: pick on [start, cut k), trade [cut k, cut k+1)

function windows(n) {
  const a = V.FULL_START, at = (f) => a + Math.floor((n - a) * f);
  const w = [];
  for (let k = 0; k < 4; k++) w.push([a, at(CUTS[k])]);                          // 0-3: picking windows
  for (let k = 0; k < 4; k++) w.push([at(CUTS[k]), at(CUTS[k + 1])]);            // 4-7: trading windows
  w.push([a, n]);                                                                 // 8: whole development part
  return w;
}
function seriesList(tf) {
  const plsH = C.candles("PLS", "1h", "usd"), ph = { t: Float64Array.from(plsH, (x) => x.time), c: Float64Array.from(plsH, (x) => x.close) };
  const out = [];
  for (const unit of ["usd", "pls"]) for (const sym of C.SYMS) {
    const all = C.candles(sym, tf, unit); if (!all) continue;
    const bars = V.devBars(all); if (bars.length - V.FULL_START < 150) continue;
    out.push({ key: `${sym}/${unit}`, bars, ph });
  }
  return out;
}
function runPart({ tf, part, parts }) {
  const step = C.TF_SEC[tf], S = seriesList(tf);
  const views = S.map((s) => { const b = F.view(s.bars), reg = {}; for (const d of [14, 21, 30, 45, 60]) reg[d] = F.regimeFor(b, s.ph, d, step); return { key: s.key, b, reg, W: windows(b.n) }; });
  const cfgs = F.gridRefine().filter((_, k) => k % parts === part);
  const rows = cfgs.map((cfg) => ({ id: cfg.id, cfg, r: views.map((v) => { const w = F.wantOf(v.b, cfg, v.reg[cfg.regime]); return v.W.map(([i0, i1]) => { const m = F.simulate(v.b, w, i0, i1, COST, cfg.trail); return [+(m.ret * 100).toFixed(3), m.trades]; }); }) }));
  let base = null;
  if (part === 0) base = views.map((v) => ({
    hold: v.W.map(([i0, i1]) => +(F.simulate(v.b, new Uint8Array(v.b.n).fill(1), i0, i1, COST).ret * 100).toFixed(3)),
    plsOnly: v.W.map(([i0, i1]) => +(F.simulate(v.b, v.reg[30], i0, i1, COST).ret * 100).toFixed(3)),
  }));
  return { keys: views.map((v) => v.key), rows, base };
}

const lg = (r) => Math.log(Math.max(1e-6, 1 + r / 100));
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
// how a setting scores on window w across all charts
const sc = (row, w) => { const per = row.r.map((x) => x[w]); return { pos: per.filter(([r, t]) => r > 0 && t >= 2).length, med: med(per.map(([r]) => lg(r))) }; };
const better = (a, b) => a.pos - b.pos || a.med - b.med;

function analyse(tf, data) {
  const { keys, rows, base } = data, N = keys.length;
  const picks = { one: [], per: [] };
  const grow = { ensAll: keys.map(() => 0), ensPool: keys.map(() => 0), one: keys.map(() => 0), per: keys.map(() => 0), hold: keys.map(() => 0), plsOnly: keys.map(() => 0), medianSetting: keys.map(() => 0) };
  for (let k = 0; k < 4; k++) {
    const pw = k, tw = 4 + k;
    const scored = rows.map((r) => ({ r, s: sc(r, pw) })).sort((a, b) => better(b.s, a.s));
    const one = scored[0].r; picks.one.push(one.cfg);
    let pool = scored.filter((x) => x.s.pos >= Math.ceil(0.8 * N)).map((x) => x.r); if (pool.length < 20) pool = scored.slice(0, 50).map((x) => x.r);
    picks.per.push(keys.map((_, i) => { let b = pool[0]; for (const r of pool) if (r.r[i][pw][0] > b.r[i][pw][0]) b = r; return b.cfg; }));
    for (let i = 0; i < N; i++) {
      grow.one[i] += lg(one.r[i][tw][0]);
      const pr = rows.find((r) => r.id === picks.per[k][i].id); grow.per[i] += lg(pr.r[i][tw][0]);
      grow.hold[i] += lg(base[i].hold[tw]); grow.plsOnly[i] += lg(base[i].plsOnly[tw]);
      grow.medianSetting[i] += med(rows.map((r) => lg(r.r[i][tw][0])));
      // money split evenly across settings at the start of the stretch (no rebalancing): the average of their returns
      const avg = (list) => list.reduce((a, r) => a + r.r[i][tw][0], 0) / list.length;
      grow.ensAll[i] += lg(avg(rows)); grow.ensPool[i] += lg(avg(pool));
    }
  }
  const pct = (x) => (Math.exp(x) - 1) * 100;
  const summary = Object.fromEntries(Object.entries(grow).map(([k, g]) => [k, { perChart: Object.fromEntries(keys.map((key, i) => [key, +pct(g[i]).toFixed(1)])), profitable: g.filter((x) => x > 0).length, median: +pct(med(g)).toFixed(1) }]));
  return { tf, keys, picksOne: picks.one.map((c) => F.describe(c)), summary };
}

function report(tf, data) {
  const a = analyse(tf, data);
  fs.writeFileSync(path.join(OUT, `pickcheck-${tf}.json`), JSON.stringify(a, null, 1));
  console.log(`\n=== ${tf}: ${data.rows.length} settings. Picked on the past, traded on the next stretch (4 stretches, last 50% of the development part):`);
  for (const [k, label] of [["ensAll", "SPLIT across ALL settings (no picking)"], ["ensPool", "SPLIT across settings good on 80%+ of charts"], ["one", "ONE FOR ALL pick"], ["per", "PER TOKEN pick"], ["plsOnly", "plain filter: hold only while PLS > 30-day avg"], ["medianSetting", "a typical setting (median of all)"], ["hold", "just holding"]]) {
    const s = a.summary[k];
    console.log(`  ${label.padEnd(48)} profitable on ${s.profitable}/${a.keys.length} · median ${s.median}% · ${a.keys.map((x) => `${x} ${s.perChart[x]}%`).join(", ")}`);
  }
  console.log("  ONE FOR ALL picks per stretch:\n   - " + a.picksOne.join("\n   - "));
}
if (!isMainThread) parentPort.postMessage(runPart(workerData));
else if (process.env.REUSE) {   // re-analyse saved runs
  for (const tf of (process.env.TFS || "4h,1D").split(",")) report(tf, JSON.parse(fs.readFileSync(path.join(OUT, `refine-${tf}.json`), "utf8")));
} else (async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const tf of (process.env.TFS || "4h,1D").split(",")) {
    const parts = 4, out = await Promise.all(Array.from({ length: parts }, (_, part) => new Promise((res, rej) => { const w = new Worker(__filename, { workerData: { tf, part, parts } }); w.on("message", res); w.on("error", rej); })));
    const data = { keys: out[0].keys, rows: out.flatMap((o) => o.rows), base: out[0].base };
    fs.writeFileSync(path.join(OUT, `refine-${tf}.json`), JSON.stringify(data));
    report(tf, data);
  }
})();
