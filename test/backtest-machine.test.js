// Backtest Machine engine (js/08b-backtest-machine.js). Run: node test/backtest-machine.test.js
const assert = require('node:assert/strict');
const { rpNew, rpStep, rpRunAll, rpStats, rpOrder, RP_STRATS, RP_START } = require('../js/08b-backtest-machine.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };

// a random-walk chart (repeatable)
function chart(len, seed = 7) {
  let x = seed, p = 100; const r = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  const out = [];
  for (let i = 0; i < len; i++) { const o = p, c = o * (1 + (r() - 0.5) * 0.06), h = Math.max(o, c) * (1 + r() * 0.02), l = Math.min(o, c) * (1 - r() * 0.02); out.push({ time: 1700000000 + i * 3600, open: o, high: h, low: l, close: c }); p = c; }
  return out;
}
const bars = chart(800);

for (const strat of ['shield', 'ema', 'rsi', 'supertrend']) {
  ok(`${strat}: changing future candles never changes an earlier decision (no peeking)`, () => {
    const full = rpRunAll(rpNew(bars, { strat, startIdx: 60, stopPct: 5, tpPct: 10 }));
    for (const k of [150, 300, 500]) {
      const changed = bars.map((b, i) => (i <= k ? b : { ...b, open: b.open * 3, high: b.high * 3.5, low: b.low * 0.2, close: b.close * 0.3 }));
      const alt = rpRunAll(rpNew(changed, { strat, startIdx: 60, stopPct: 5, tpPct: 10 }));
      const before = (s) => JSON.stringify(s.events.filter(e => e.i <= k));
      assert.equal(before(alt), before(full), `decisions up to candle ${k} changed when only later candles changed`);
    }
    assert.ok(full.trades.length > 0, 'expected some trades on 800 candles');
  });
}
ok('a decision at a candle\'s close fills at the NEXT candle\'s open', () => {
  const s = rpRunAll(rpNew(bars, { strat: 'ema', startIdx: 60 }));
  for (const e of s.events) {
    assert.equal(e.px, e.why.startsWith('stop') || e.why.startsWith('take') ? e.px : bars[e.i].open);
    // the crossover that caused it happened on the candle before
    if (e.side === 'buy') { const x = RP_STRATS.ema.prep({ c: bars.map(b => b.close) }, { fast: 9, slow: 21 }); assert.ok(x.f[e.i - 1] > x.s[e.i - 1] && x.f[e.i - 2] <= x.s[e.i - 2]); }
  }
});
ok('fees come off every buy and every sell', () => {
  const flat = Array.from({ length: 30 }, (_, i) => ({ time: i, open: 10, high: 10, low: 10, close: 10 }));
  const s = rpNew(flat, { strat: 'manual', cost: 0.01, startIdx: 2 });
  rpStep(s); rpOrder(s, 'buy'); rpStep(s); rpOrder(s, 'sell'); rpStep(s);
  assert.equal(s.trades.length, 1);
  assert.ok(Math.abs(s.cash - RP_START * 0.99 * 0.99) < 1e-9);
});
ok('if a candle could hit both the stop and the target, the stop counts (cautious)', () => {
  const b = [{ time: 0, open: 10, high: 10, low: 10, close: 10 }, { time: 1, open: 10, high: 10, low: 10, close: 10 }, { time: 2, open: 10, high: 10, low: 10, close: 10 }, { time: 3, open: 10, high: 13, low: 8, close: 11 }];
  const s = rpNew(b, { strat: 'manual', cost: 0, stopPct: 10, tpPct: 20, startIdx: 1 });
  rpStep(s); rpOrder(s, 'buy'); rpStep(s); rpStep(s);
  assert.equal(s.trades[0].exit, 9); assert.match(s.trades[0].exitWhy, /stop/);
});
ok('a gap down through the stop sells at the open, not at the (better) stop price', () => {
  const f = (t) => ({ time: t, open: 10, high: 10, low: 10, close: 10 });
  const b = [f(0), f(1), f(2), f(3), { time: 4, open: 7, high: 7.5, low: 6.5, close: 7 }];
  const s = rpNew(b, { strat: 'manual', cost: 0, stopPct: 10, startIdx: 1 });
  rpStep(s); rpOrder(s, 'buy'); rpStep(s); assert.equal(s.pos.entry, 10); rpStep(s);
  assert.equal(s.trades[0].exit, 7);
});
ok('manual mode: can\'t buy twice or sell with nothing; orders wait for the next open', () => {
  const s = rpNew(bars, { strat: 'manual', startIdx: 5 });
  assert.equal(rpOrder(s, 'sell'), false);
  rpStep(s); assert.equal(rpOrder(s, 'buy'), true); assert.equal(s.pos, null);
  rpStep(s); assert.ok(s.pos); assert.equal(s.pos.entry, bars[s.i].open); assert.equal(rpOrder(s, 'buy'), false);
});
ok('results compare with buy & hold over exactly the same candles (with the same fees)', () => {
  const s = rpRunAll(rpNew(bars, { strat: 'shield', startIdx: 100 }));
  const st = rpStats(s), last = bars.length - 1;
  assert.ok(Math.abs(st.bh - ((bars[last].close * 0.9941 ** 2) / bars[100].open - 1) * 100) < 1e-9);
  assert.equal(st.candles, bars.length - 100);
  assert.ok(st.maxDd <= 0 && st.bhDd <= 0);
});
console.log(`backtest-machine: all ${n} checks passed`);
