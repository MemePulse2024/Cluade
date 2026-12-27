// Are the Backtest Machine's trust checks any good? Made-up prices where the truth is known: pure chance (no strategy can have an edge)
// and prices with a real pattern built in. Good checks rarely pass the first and often pass the second. Nothing here is real market data.
//   SL=10 TP=20 in front adds a stop-loss and take-profit (27 Dec 2026: dip-buying with a stop passed on pure chance about 1 time in 20)
//   node research/trust-check.js [runs per case, default 200] [first seed] [save to file, or ""] [strategies, comma separated]        uses every CPU core but one
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const D = require('../js/08c-bt-data.js'), M = require('../js/08b-backtest-machine.js');
Object.assign(globalThis, D, M);
const T = require('../js/08e-bt-insights.js');
const BARS = 1300, TEST = 365, VOL = 0.055;                      // daily candles, a year tested, about 5.5% a day like these tokens
const rng = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// drift: per day. trend: hidden up and down spells of about 45 days, this much a day each way. pull: how hard price is pulled back to a slow level.
const WORLDS = {
  'chance, flat': {}, 'chance, falling': { drift: -0.002 }, 'chance, rising': { drift: 0.002 },
  'trend, weak': { trend: 0.006 }, 'trend, clear': { trend: 0.012 }, 'trend, strong': { trend: 0.02 },
  'dips recover, weak': { pull: 0.04 }, 'dips recover, clear': { pull: 0.10 }, 'dips recover, strong': { pull: 0.20 },
  'gap wanders': { gap: 0 }, 'gap closes, weak': { gap: 0.04 }, 'gap closes, clear': { gap: 0.12 }, 'gap closes, strong': { gap: 0.3 },      // two forms of one token, 4% a day between them
};
const CASES = [], only = (process.argv[5] || '').split(',').filter(Boolean);
for (const w of Object.keys(WORLDS)) for (const s of w.startsWith('gap') ? ['pair'] : w.startsWith('chance') ? ['shield', 'ema', 'supertrend', 'rsi', 'trend', 'tscore'] : w.startsWith('trend') ? ['shield', 'ema', 'supertrend', 'trend', 'tscore'] : ['rsi']) if (!only.length || only.includes(s)) CASES.push([w, s]);
function makeBars(w, seed) {
  const r = rng(seed), n = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()), W = WORLDS[w], STEPS = 4, v = VOL / Math.sqrt(STEPS), bars = [];
  let level = 0, x = 0, up = r() < 0.5 ? 1 : -1, close = 1;
  for (let i = 0; i < BARS; i++) {
    if (W.trend && r() < 1 / 45) up = -up;
    const open = close; let high = open, low = open;
    for (let k = 0; k < STEPS; k++) {
      const z = n() * v;
      if (W.pull) { level += n() * v * 0.3 - (v * 0.3) ** 2 / 2; x += z - (W.pull / STEPS) * x; close = Math.exp(level + x); }
      else close *= Math.exp(z - v * v / 2 + ((W.drift || 0) + (W.trend ? up * W.trend : 0)) / STEPS);      // no drift: a fair game
      high = Math.max(high, close); low = Math.min(low, close);
    }
    bars.push({ time: 1577836800 + i * 86400, open, high, low, close, volume: 1 });
  }
  return bars;
}
function altBars(w, seed, bars) {                                 // the other form: the same price times a gap that wanders or closes
  const r = rng(seed + 5e8), n = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()), k = WORLDS[w].gap; let x = 0, m = 1;
  return bars.map((b) => { const m0 = m; x += n() * 0.04 - k * x; m = Math.exp(x); return { ...b, open: b.open * m0, close: b.close * m, high: b.high * Math.max(m0, m), low: b.low * Math.min(m0, m) }; });
}
async function one(w, strat, seed) {
  const bars = makeBars(w, seed), extra = strat === 'pair' ? { ext: { mainSym: 'HEX', alt: { sym: 'EHEX', bars: altBars(w, seed, bars) } } } : strat === 'trend' ? { params: { regime: 0 } } : {};   // no PLS filter: there's no PLS here
  const s = M.rpRunAll(M.rpNew(bars, { strat, unit: 'usd', startBal: 1000, startIdx: BARS - TEST, tfSec: 86400, stopPct: +process.env.SL || 0, tpPct: +process.env.TP || 0, ...extra })), st = M.rpStats(s), A = await T.rpTrustOf(s);
  const LA = s.luckAll;
  return { w, strat, title: A.title, tone: A.tone, res: A.result, lines: Object.fromEntries(A.lines.map((l) => [l.key, l.tone])), edge: Math.log((100 + st.ret) / (100 + st.bh)), hold: s.holdUp && s.holdUp.beat, up: s.holdUp && s.holdUp.up, near: s.near && T.rpNearSum(s.near), luckAll: LA && LA.beat, luckAllN: LA && LA.n };
}
if (!isMainThread) (async () => { for (const [w, s, seed] of workerData) parentPort.postMessage(await one(w, s, seed)); })();
else (async () => {
  const runs = Number(process.argv[2]) || 200, first = Number(process.argv[3]) || 1, jobs = [], out = [], t0 = Date.now();
  for (let k = 0; k < runs; k++) for (const [w, s] of CASES) jobs.push([w, s, first + k]);
  const cores = Math.max(1, require('node:os').cpus().length - 1);
  await Promise.all(Array.from({ length: cores }, (_, c) => new Promise((ok, no) => { const W = new Worker(__filename, { workerData: jobs.filter((_, i) => i % cores === c) }); W.on('message', (m) => out.push(m)); W.on('error', no); W.on('exit', ok); })));
  const pc = (a, f) => `${(a.filter(f).length / a.length * 100).toFixed(0)}%`.padStart(5);
  console.log(`${runs} made-up price histories per line, ${BARS} daily candles, last ${TEST} tested. pass = tone "win"; ran = the check could run`);
  console.log('case'.padEnd(34), 'GOOD', ' not proven', 'prob not', 'no edge', '| result win', '| hold pass', '| near pass', '| luck pass (ran)', '| typical edge over holding');
  for (const [w, s] of CASES) {
    const a = out.filter((x) => x.w === w && x.strat === s), e = a.map((x) => x.edge).sort((p, q) => p - q);
    console.log(`${w} / ${s}`.padEnd(33), pc(a, (x) => x.tone === 'win'), '     ', pc(a, (x) => x.title === 'Not proven'), '  ', pc(a, (x) => x.title === 'Probably not'), '  ', pc(a, (x) => x.res === 'lose'), '|', pc(a, (x) => x.res === 'win'), '     |', pc(a, (x) => x.lines.hold === 'win'), '    |', pc(a, (x) => x.lines.near === 'win'), '    |', pc(a, (x) => x.lines.luck === 'win'), `(${pc(a, (x) => x.lines.luck)})`, '   |', `${((Math.exp(e[e.length >> 1]) - 1) * 100).toFixed(0)}%`);
  }
  if (process.argv[4]) require('node:fs').writeFileSync(process.argv[4], JSON.stringify(out));
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
})();
