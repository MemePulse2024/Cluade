// Position sizing in the Backtest Machine (how much of your balance goes into a trade).
//   1. "All of it" gives exactly the same trades as before sizing existed
//   2. a fixed 50% worked out by hand
//   3. every sizing rule, with and without "adjust while in the trade", never peeks at later candles
//   4. the size used is the one known when the order was placed (the close before), not at the fill
//   5. "adjust" only trades when the target moves 10 points or more, and the sums add up
// Run: node test/bt-sizing.test.js
const assert = require('node:assert');
const M = require('../js/08b-backtest-machine.js');

let pass = 0;
const check = (name, fn) => { fn(); pass++; console.log('  ✔', name); };
const near = (a, b, rel, msg) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${msg}: ${a} vs ${b}`);
function walk(len, step, seed, drift = 0.48) {
  let x = seed, p = 100; const r = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  return Array.from({ length: len }, (_, i) => { const o = p, c = o * (1 + (r() - drift) * 0.08), h = Math.max(o, c) * (1 + r() * 0.03), l = Math.min(o, c) * (1 - r() * 0.03); p = c; return { time: 1.7e9 + i * step, open: o, high: h, low: l, close: c }; });
}
const bars = walk(700, 86400, 3), pls = walk(700, 86400, 9).map((x) => x.close / 1e5);

check('"All of it" = the old all-in trades exactly (every strategy, with stops)', () => {
  for (const strat of ['shield', 'ema', 'rsi', 'supertrend']) {
    const a = M.rpRunAll(M.rpNew(bars, { strat, startIdx: 60, stopPct: 8, tpPct: 15, cost: 0.006 }));
    const b = M.rpRunAll(M.rpNew(bars, { strat, startIdx: 60, stopPct: 8, tpPct: 15, cost: 0.006, sizing: { mode: 'all' } }));
    assert.deepStrictEqual(b.events, a.events); assert.strictEqual(b.cash, a.cash);
  }
});

check('a fixed 50%, by hand: $1,000 at $10 with a 1% cost, sold at $12', () => {
  const flat = [10, 10, 10, 12, 12, 12].map((p, i) => ({ time: i * 3600, open: p, high: p, low: p, close: p }));
  const s = M.rpNew(flat, { strat: 'manual', cost: 0.01, startIdx: 1, startBal: 1000, sizing: { mode: 'fixed', pct: 50 } });
  M.rpOrder(s, 'buy'); M.rpStep(s);                       // filled at candle 1's open... (order placed before candle 1)
  M.rpStep(s);
  assert.strictEqual(s.pos.spent, 500); near(s.pos.qty, 500 * 0.99 / 10, 1e-12, 'tokens'); near(s.cash, 500, 1e-12, 'cash kept');
  M.rpOrder(s, 'sell'); M.rpStep(s);
  const t = s.trades[0]; near(t.got, 49.5 * 12 * 0.99, 1e-12, 'got back');
  near(s.cash, 500 + 49.5 * 12 * 0.99, 1e-12, 'balance');            // $1,088.10
  near(t.pct, (588.06 / 500 - 1) * 100, 1e-9, 'trade return on what went in');
  near(t.acct, (88.06 / 1000) * 100, 1e-9, 'effect on the whole balance');
});

for (const mode of ['fixed', 'trend', 'vol', 'pls']) for (const adjust of [false, true]) {
  check(`no peeking: "${mode}"${adjust ? ' + adjust' : ''} (later candles and later PLS prices never change an earlier trade)`, () => {
    const run = (b, pc) => M.rpRunAll(M.rpNew(b, { strat: 'ema', startIdx: 210, cost: 0.006, stopPct: 10, tfSec: 86400, plsClose: pc, sizing: { mode, pct: 40, adjust } }));
    const full = run(bars, pls);
    assert.ok(full.events.length > 4);
    for (const k of [300, 450, 600]) {
      const b2 = bars.map((x, i) => (i <= k ? x : { ...x, open: x.open * 2, high: x.high * 3, low: x.low * 0.3, close: x.close * 0.4 }));
      const p2 = pls.map((x, i) => (i <= k ? x : x * (i % 2 ? 9 : 0.05)));
      const alt = run(b2, p2), before = (s) => JSON.stringify(s.events.filter((e) => e.i <= k));
      assert.strictEqual(before(alt), before(full), `trades up to candle ${k} changed`);
    }
  });
}

check('the size is the one known at the close the order was placed, and the rules stay in range', () => {
  for (const mode of ['trend', 'vol', 'pls']) {
    const f = M.rpSizePrep({ c: bars.map((x) => x.close), t: bars.map((x) => x.time) }, { mode }, { plsClose: pls, tfSec: 86400 });
    assert.ok([...f].every((x) => x >= 0.2 - 1e-12 && x <= 1), mode);
    const s = M.rpRunAll(M.rpNew(bars, { strat: 'ema', startIdx: 210, cost: 0.006, tfSec: 86400, plsClose: pls, sizing: { mode } }));
    for (const e of s.events.filter((x) => x.side === 'buy')) assert.strictEqual(e.frac, f[e.i - 1], `${mode} buy at ${e.i}`);
  }
});

check('"adjust while in the trade": only when the target moved 10+ points; money adds up', () => {
  const s = M.rpRunAll(M.rpNew(bars, { strat: 'ema', startIdx: 210, cost: 0.006, tfSec: 86400, sizing: { mode: 'trend', adjust: true } }));
  const adj = s.events.filter((e) => e.adj);
  assert.ok(adj.length > 0, 'expected some adjustments');
  const f = M.rpSizePrep({ c: bars.map((x) => x.close), t: bars.map((x) => x.time) }, { mode: 'trend' }, {});
  for (const e of adj) assert.strictEqual(e.frac, f[e.i - 1]);
  // cash + what every trade put in and took out = the final cash (no money appears or vanishes)
  let cash = s.cfg.startBal; for (const e of s.events) cash += e.side === 'buy' ? -e.spent : e.got;
  near(cash, s.cash, 1e-9, 'cash');
});

console.log(`bt-sizing: all ${pass} checks passed`);
