// The Backtest Machine gives the Strategy Lab's results on the same candles, and its new strategies never peek.
//   1. one trend setting (with the PLS filter, confirmation, trailing stop): the same result as the Strategy Lab's
//      simulate() (research/lib/families.js), on every core token's verified daily dollar candles
//   2. the Trend Score split: the same result as tsBacktest() (money split across all 2,640 settings)
//   3. no peeking: changing later candles (and later PLS prices) never changes an earlier trade
//   4. the worst drop of "just holding" is measured like yours (at each close)
// Uses a flat cost (the Strategy Lab's 0.59% a side) so the sums can be compared exactly.
// Needs the research data (research/data/swaps5m); run: node test/bt-lab-match.test.js
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../js/08b-backtest-machine.js');
const TS = require('../js/13c-trend-score.js');

let pass = 0;
const check = (name, fn) => { fn(); pass++; console.log('  ✔', name); };
const near = (a, b, rel, msg) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${msg}: ${a} vs ${b}`);
const COST = TS.TS_COST;
// the machine's final value as a return, sold at the last close with the same cost (as the Strategy Lab does)
const finalRet = (s) => { const last = s.bars.length - 1, px = s.b.c[last]; return (s.cash + (s.pos ? s.pos.qty * px * (1 - COST) : 0)) / s.cfg.startBal - 1; };

const haveData = fs.existsSync(path.join(__dirname, '..', 'research', 'data', 'swaps5m', 'HEX.jsonl'));
if (haveData) {
  const C = require('../research/lib/candles.js');
  const F = require('../research/lib/families.js');
  const plsH = C.candles('PLS', '1h', 'usd'), ph = { t: plsH.map((x) => x.time), c: plsH.map((x) => x.close) };
  const SYMS = ['PLS', 'PLSX', 'HEX', 'INC', 'EHEX', 'PRVX'];
  const CFGS = [
    { p: 50, confirm: 1, regime: 30, trail: 0 }, { p: 20, confirm: 3, regime: 14, trail: 5 },
    { p: 100, confirm: 2, regime: 45, trail: 8 }, { p: 30, confirm: 1, regime: 0, trail: 0 },
  ];
  check('one trend setting = the Strategy Lab\'s simulate(), 6 tokens × 4 settings (PLS filter, confirmation, trailing stop)', () => {
    for (const sym of SYMS) {
      const bars = C.candles(sym, '1D', 'usd'), b = F.view(bars);
      for (const p of CFGS) {
        const s = M.rpRunAll(M.rpNew(bars, { strat: 'trend', params: p, cost: COST, unit: 'usd', startIdx: 40, tfSec: 86400, ext: { plsHourly: ph } }));
        const cfg = { fam: 'TREND', kind: 'sma', p: p.p, confirm: p.confirm, regime: p.regime, trail: p.trail };
        const lab = F.simulate(b, F.wantOf(b, cfg, F.regimeFor(b, ph, p.regime, 86400)), s.start, bars.length, COST, p.trail);
        near(finalRet(s), lab.ret, 1e-9, `${sym} ${JSON.stringify(p)}`);
        const closed = s.trades.length + (s.pos ? 1 : 0);
        assert.strictEqual(closed, lab.trades, `${sym} ${JSON.stringify(p)} trades`);
      }
    }
  });
  check('Trend Score split across all 2,640 settings = the Strategy Lab\'s tsBacktest(), 6 tokens', () => {
    for (const sym of SYMS) {
      const bars = C.candles(sym, '1D', 'usd');
      const i0 = Math.max(40, bars.length - 400);
      const s = M.rpRunAll(M.rpNew(bars, { strat: 'tscore', cost: COST, unit: 'usd', startIdx: i0, tfSec: 86400, ext: { plsHourly: ph } }));
      near(finalRet(s), TS.tsBacktest(bars, ph, s.start, bars.length, 86400, COST), 1e-9, sym);
    }
  });
} else console.log('  (research data not here: skipped the two Strategy Lab comparisons)');

// a random-walk daily chart and PLS hourly prices (repeatable)
function walk(len, step, seed) {
  let x = seed, p = 100; const r = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  return Array.from({ length: len }, (_, i) => { const o = p, c = o * (1 + (r() - 0.48) * 0.08), h = Math.max(o, c) * (1 + r() * 0.03), l = Math.min(o, c) * (1 - r() * 0.03); p = c; return { time: 1.7e9 + i * step, open: o, high: h, low: l, close: c }; });
}
const day = walk(500, 86400, 11), plsBars = walk(500 * 24, 3600, 5), ph0 = { t: plsBars.map((x) => x.time), c: plsBars.map((x) => x.close) };

for (const [strat, params] of [['tscore', {}], ['trend', { p: 20, confirm: 2, regime: 14, trail: 5 }]]) {
  check(`${strat}: changing later candles or later PLS prices never changes an earlier trade (no peeking)`, () => {
    const run = (bars, ph) => M.rpRunAll(M.rpNew(bars, { strat, params, cost: COST, unit: 'usd', startIdx: 40, tfSec: 86400, ext: { plsHourly: ph } }));
    const full = run(day, ph0);
    assert.ok(full.events.length > 3, 'expected some trades');
    for (const k of [120, 250, 400]) {
      const bars = day.map((x, i) => (i <= k ? x : { ...x, open: x.open * 3, high: x.high * 4, low: x.low * 0.2, close: x.close * 0.3 }));
      const cut = day[k].time + 86400;   // PLS prices after candle k's close
      const ph = { t: ph0.t, c: ph0.c.map((c, j) => (ph0.t[j] + 3600 <= cut ? c : c * (j % 2 ? 5 : 0.1))) };
      const alt = run(bars, ph), before = (s) => JSON.stringify(s.events.filter((e) => e.i <= k));
      assert.strictEqual(before(alt), before(full), `trades up to candle ${k} changed`);
    }
  });
}

check('"just holding" worst drop is measured like yours: at each close, from the same starting money', () => {
  const s = M.rpRunAll(M.rpNew(day, { strat: 'manual', cost: COST, unit: 'usd', startIdx: 40 }));
  let peak = s.cfg.startBal, dd = 0;
  for (let i = s.start; i < day.length; i++) { const v = s.hold.qty * day[i].close; peak = Math.max(peak, v); dd = Math.min(dd, v / peak - 1); }
  near(M.rpStats(s).bhDd, dd * 100, 1e-12, 'holding drop');
  // with no trades yours is flat, so its worst drop is 0
  assert.strictEqual(M.rpStats(s).maxDd, 0);
});

console.log(`bt-lab-match: all ${pass} checks passed`);
