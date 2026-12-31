// Long backtest sums in slices (js/08b rpSlices): the same numbers as in one go, a stop is a stop, and nothing half done is kept.
// Run: node test/bt-slices.test.js
const assert = require('node:assert/strict');
const D = require('../js/08c-bt-data.js'), T = require('../js/13c-trend-score.js'), M = require('../js/08b-backtest-machine.js');
Object.assign(globalThis, D, T, M, { btSymOf: (a) => a });
const E = require('../js/08e-bt-insights.js'); Object.assign(globalThis, E); const F = require('../js/08g-bt-finder.js');

// made-up prices with trends, gaps, a crash and flat stretches; always the same ones
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
let c = 100; const bars = Array.from({ length: 2600 }, (_, i) => { const o = i % 97 === 0 ? c * 1.03 : c; c = i % 700 === 699 ? o * 0.6 : i % 50 > 45 ? o : Math.max(1, o * (1 + (rnd() - 0.5) * 0.06 + Math.sin(i / 90) * 0.006)); return { time: 1700006400 + i * 86400, open: o, close: c, high: Math.max(o, c) * 1.01, low: Math.min(o, c) * 0.99, volume: 1 }; });
const plsHourly = { t: [], c: [] }; for (let i = 0; i < bars.length * 24; i++) { plsHourly.t.push(bars[0].time + i * 3600); plsHourly.c.push(1 + Math.sin(i / 900)); }
const clone = (x) => JSON.parse(JSON.stringify(x));

(async () => {
  assert.equal(M.rpWhole((function* () { yield; yield; return 5; })()), 5);
  assert.equal(await M.rpSlices((function* () { yield; return null; })()), null, 'an answer of "nothing" is still an answer');
  { let n = 0; const g = function* () { for (;;) { n++; const t = performance.now(); while (performance.now() - t < 5); yield; } };
    let stop = false; setTimeout(() => { stop = true; }, 60); assert.equal(await M.rpSlices(g(), () => stop), undefined, 'stopped'); const at = n; await new Promise((r) => setTimeout(r, 40)); assert.equal(n, at, 'and nothing runs on'); assert(at < 60); }
  { let longest = 0, last = performance.now(); const iv = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; }, 1);
    await M.rpSlices((function* () { for (let k = 0; k < 100; k++) { const t = performance.now(); while (performance.now() - t < 4); yield; } })()); clearInterval(iv); assert(longest < 200, `400 ms of sums never held the page that long (${longest.toFixed(0)} ms)`); }

  for (const strat of ['shield', 'ema', 'rsi', 'supertrend', 'trend', 'tscore']) for (const extra of [{}, { stopPct: 5, tpPct: 20 }, { sizing: { mode: 'vol', adjust: true } }]) {
    if (M.RP_STRATS[strat].split && extra.sizing) continue; if (strat === 'tscore' && extra.stopPct) continue;
    const cfg = { strat, unit: 'usd', startBal: 1000, startIdx: 60, tfSec: 86400, sizing: { mode: 'all' }, ext: { plsHourly }, ...extra };
    const s = M.rpRunAll(M.rpNew(bars, cfg)), z = M.rpLean(await M.rpSlices(M.rpNewSteps(bars, cfg))); await M.rpSlices(M.rpRunSteps(z));
    const a = M.rpStats(s), b = M.rpStats(z); delete a.exposure; delete b.exposure;             // the only figure that needs the line
    assert.deepEqual(clone(b), clone(a), `${strat}: same result in slices, and without the chart's line`); assert.deepEqual(z.trades, s.trades); assert.equal(z.equity.length, 0); assert.equal(s.equity.length, bars.length - s.start);
    // an account made "like" another one: the same as one made from nothing
    const near = E.rpNearPlan(s); if (near) for (const x of [near.list[0], near.list.at(-1)]) { const p = { ...s.cfg, ind: null, params: x.params, startIdx: near.start }; assert.deepEqual(M.rpStats(M.rpRunAll(M.rpNew(bars, p, s))), M.rpStats(M.rpRunAll(M.rpNew(bars.slice(), p)))); }
    // the checks: together in slices, and one by one in one go
    const t = await E.rpTrustOf(z); assert.deepEqual(z.holdUp, E.rpHoldUp(s)); assert.deepEqual(z.luckAll, E.rpLuckAll(s)); if (near) assert.deepEqual(z.near, near.list.map((x) => E.rpNearRun(s, near, x))); assert(t.title);
  }
  // stopped halfway: no half answer is remembered, and it can be asked again
  { const cfg = { strat: 'shield', unit: 'usd', startBal: 1000, startIdx: 60 }, s = M.rpRunAll(M.rpNew(bars, cfg)); let k = 0;
    assert.equal(await E.rpTrustOf(s, () => ++k > 1), null); assert.equal(s.near, undefined); const got = []; const t = await E.rpTrustOf(s, undefined, (f) => got.push(f)); assert.equal(t.lines.length, 3); assert(got.length > 3 && got.every((f, i) => f >= 0 && f <= 1 && (!i || f >= got[i - 1])), 'progress only goes forward'); }
  // a different strategy or other candles never borrow the wrong parts
  { const a = M.rpNew(bars, { strat: 'trend', ext: { plsHourly }, tfSec: 86400 }), other = bars.slice(0, 900), b = M.rpNew(other, { strat: 'trend', ext: { plsHourly }, tfSec: 86400 }, a); assert.equal(b.b.c.length, 900); assert.equal(b.ind.v.n, 900); }
  // the hand-filled view and the times lined up: the same as the shared code's own way
  { const v = M.rpTrendView(T.tsView([]), bars), w = T.tsView(bars); for (const k of ['n', 't', 'o', 'h', 'l', 'c']) assert.deepEqual(v[k], w[k]); assert.deepEqual(v.sma(20), w.sma(20)); assert.deepEqual(v.atr(), w.atr()); assert.deepEqual(v.st(10, 3), w.st(10, 3)); assert.deepEqual(v.hi(20), w.hi(20));
    const usdBars = bars.filter((_, i) => i > 30 && i % 11), X = M.rpNew(bars, { strat: 'trend', ext: { plsHourly, usdBars }, tfSec: 86400 }).ind.ix, at = new Map(usdBars.map((x, k) => [x.time, k])); bars.forEach((x, i) => assert.equal(X[i], at.has(x.time) ? at.get(x.time) : -1)); }
  // PLS's price at each candle: the same candle's, else the last known, null before the first
  { const P = { bars: [{ time: 20, close: 2 }, { time: 30, close: 0 }, { time: 50, close: 5 }] }, B = [10, 20, 30, 40, 50, 60].map((time) => ({ time })); assert.deepEqual(M.rpPlsAt(B, P), [null, 2, 2, 2, 5, 5]); assert.equal(M.rpPlsAt(B, P), M.rpPlsAt(B, P)); assert.deepEqual(M.rpPlsAt([{ time: 50 }], P), [5]); assert.deepEqual(M.rpPlsAt(B, { bars: [] }), [null, null, null, null, null, null]); }
  assert.deepEqual(F.fdExam(bars, { unit: 'usd', startBal: 1000, ext: { plsHourly }, tfSec: 86400 }, { strat: 'trend', params: { p: 20 } }, 1800, 50), await M.rpSlices(F.fdExamSteps(bars, { unit: 'usd', startBal: 1000, ext: { plsHourly }, tfSec: 86400 }, { strat: 'trend', params: { p: 20 } }, 1800, 50)));
  console.log('long sums in slices: same numbers, clean stops, forward progress passed');
})().catch((e) => { console.error(e); process.exit(1); });
