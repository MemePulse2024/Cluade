// How often does "Find a strategy" (js/08g) pass something when the prices are pure chance, and how often does it find a real pattern?
// Made-up prices only (the same kinds as research/trust-check.js).   node research/finder-check.js [histories per case, default 150] [first seed] [candles]
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const D = require('../js/08c-bt-data.js'), M = require('../js/08b-backtest-machine.js'); Object.assign(globalThis, D, M);
Object.assign(globalThis, require('../js/08e-bt-insights.js'));
const F = require('../js/08g-bt-finder.js');
const VOL = 0.055, rng = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const WORLDS = { 'chance, flat': {}, 'chance, falling': { drift: -0.002 }, 'chance, rising': { drift: 0.002 }, 'trend, weak': { trend: 0.006 }, 'trend, clear': { trend: 0.012 }, 'trend, strong': { trend: 0.02 }, 'dips recover, clear': { pull: 0.1 } };
function makeBars(W, seed, N) {
  const r = rng(seed), n = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()), v = VOL / 2, bars = []; let level = 0, x = 0, up = r() < 0.5 ? 1 : -1, close = 1;
  for (let i = 0; i < N; i++) {
    if (W.trend && r() < 1 / 45) up = -up; const open = close; let high = open, low = open;
    for (let k = 0; k < 4; k++) { const z = n() * v; if (W.pull) { level += n() * v * 0.3 - (v * 0.3) ** 2 / 2; x += z - (W.pull / 4) * x; close = Math.exp(level + x); } else close *= Math.exp(z - v * v / 2 + ((W.drift || 0) + (W.trend ? up * W.trend : 0)) / 4); high = Math.max(high, close); low = Math.min(low, close); }
    bars.push({ time: 1577836800 + i * 86400, open, high, low, close, volume: 1 });
  }
  return bars;
}
function one(w, seed, N, drop) {
  const bars = makeBars(WORLDS[w], seed, N), cfg = { unit: 'usd', startBal: 1000, tfSec: 86400 }, first = 155, cut = F.fdCut(N, first), seen = bars.slice(0, cut);
  const tries = F.FD_PLAN.filter(([s, p]) => s !== 'trend' || !p.regime).map(([strat, params]) => ({ strat, params, ...F.fdMarks(F.fdRun(seen, cfg, strat, params, first), drop, F.FD_MIN.search) }));   // no PLS here, so no PLS filter
  const x = F.fdPick(tries), e = x && F.fdExam(bars, cfg, x, cut, drop); return { w, pick: !!x, met: !!e && e.met === 4, luck: e ? e.luck : null, held: !!e && e.held };
}
if (!isMainThread) for (const j of workerData) parentPort.postMessage(one(...j));
else (async () => {
  const runs = +process.argv[2] || 150, first = +process.argv[3] || 1, N = +process.argv[4] || 1300, drop = +process.argv[5] || 50, jobs = [], out = [], t0 = Date.now();
  for (let k = 0; k < runs; k++) for (const w of Object.keys(WORLDS)) jobs.push([w, first + k, N, drop]);
  const cores = Math.max(1, require('node:os').cpus().length - 1);
  await Promise.all(Array.from({ length: cores }, (_, c) => new Promise((ok, no) => { const W = new Worker(__filename, { argv: process.argv.slice(2), workerData: jobs.filter((_, i) => i % cores === c) }); W.on('message', (m) => out.push(m)); W.on('error', no); W.on('exit', ok); })));
  const pc = (a, f) => `${(a.filter(f).length / a.length * 100).toFixed(1)}%`.padStart(7);
  console.log(`${runs} histories a line, ${N} candles, drop limit ${drop}%\n${'case'.padEnd(22)} picked  4 marks  +luck80  +luck90  +luck95  HELD UP`);
  for (const w of Object.keys(WORLDS)) { const a = out.filter((x) => x.w === w); console.log(w.padEnd(22), pc(a, (x) => x.pick), pc(a, (x) => x.met), ' ', ...[80, 90, 95].map((q) => pc(a, (x) => x.met && x.luck >= q) + ' '), pc(a, (x) => x.held)); }
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
})();
