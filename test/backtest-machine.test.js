// Backtest Machine engine (js/08b-backtest-machine.js). Run: node test/backtest-machine.test.js
const assert = require('node:assert/strict');
const { rpLateRun, rpLateLine, rpNew, rpStep, rpRunAll, rpStats, rpOrder, RP_STRATS, RP_START, RP_PRESETS } = require('../js/08b-backtest-machine.js');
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
// Stops in a crash: the headline keeps the stop price; a second run through the same engine sells at the end of that candle instead.
const F = (t, o, h, l, c) => ({ time: t, open: o, high: h, low: l, close: c }), flat = (t, p = 10) => F(t, p, p, p, p);
const manual = (b, x = {}) => { const s = rpNew(b, { strat: 'manual', cost: 0, stopPct: 10, startIdx: 1, ...x }); rpStep(s); rpOrder(s, 'buy'); return rpRunAll(s); };
ok('a crash through a stop: the headline is unchanged, and the later sale is run for real', () => {
  const s = manual([flat(0), flat(1), flat(2), flat(3), F(4, 10, 10, 6, 6.5), flat(5, 6.5)]);
  assert.equal(s.trades[0].exit, 9); const was = JSON.stringify([rpStats(s), s.events]);
  const z = rpLateRun(s); assert.equal(z.trades[0].exit, 6.5); assert.equal(z.trades[0].exitI, 4); assert.ok(Math.abs(rpStats(z).ret + 35) < 1e-9);
  assert.equal(rpLateLine(s), 'If each stop had sold at the end of its candle instead, where that was lower: −35.0% rather than −10.0%.');
  assert.equal(JSON.stringify([rpStats(s), s.events]), was);
});
ok('no line when the candle ended above the stop, or when it hardly matters', () => {
  const back = manual([flat(0), flat(1), flat(2), flat(3), F(4, 10, 10, 8, 9.5), flat(5, 9.5)]); assert.equal(back.trades[0].exit, 9); assert.equal(rpLateRun(back), null); assert.equal(rpLateLine(back), '');
  const bit = manual([flat(0), flat(1), flat(2), flat(3), F(4, 10, 10, 8, 8.95), flat(5, 9)]); assert.ok(rpLateRun(bit)); assert.equal(rpLateLine(bit), '');
  // it opened below the stop and recovered a little: never better than the headline
  const gap = manual([flat(0), flat(1), flat(2), flat(3), F(4, 7, 8.8, 6.5, 8.5), flat(5, 8.5)]); assert.equal(gap.trades[0].exit, 7); assert.equal(rpLateRun(gap), null);
});
ok('the later-sale run makes the same trades at the same times, with your own presses replayed', () => {
  const b = chart(400, 11), s = rpNew(b, { strat: 'manual', stopPct: 3, startIdx: 5 }); rpStep(s);
  for (let k = 0; !s.done; k++) { if (k % 9 === 0) rpOrder(s, 'buy'); else if (k % 9 === 7) rpOrder(s, 'sell'); rpStep(s); }
  const z = rpLateRun(s), when = (x) => x.events.map((e) => [e.i, e.side, e.why]); assert.deepEqual(when(z), when(s)); assert.ok(rpStats(z).ret < rpStats(s).ret);
  for (const strat of ['ema', 'rsi', 'shield']) { const e = rpRunAll(rpNew(b, { strat, stopPct: 3, startIdx: 60, sizing: { mode: 'vol', adjust: true } })), l = rpLateRun(e); if (l) { assert.deepEqual(l.trades.map((t) => [t.entryI, t.exitI]), e.trades.map((t) => [t.entryI, t.exitI])); assert.ok(l.cash <= e.cash + 1e-9); } }
});
ok('trailing stops of the split strategies are covered too, in dollars and in PLS', () => {
  const up = Array.from({ length: 120 }, (_, i) => { const o = 100 + i, c = o + 1; return F(1700006400 + i * 86400, o, c + 0.5, o - 0.5, c); }), crash = F(1700006400 + 120 * 86400, 221, 221, 120, 125), after = Array.from({ length: 5 }, (_, i) => F(1700006400 + (121 + i) * 86400, 125, 125, 125, 125));
  const usd = [...up, crash, ...after], cfg = { strat: 'trend', params: { p: 20, confirm: 1, regime: 0, trail: 3 }, startIdx: 60, cost: 0.0059, tfSec: 86400 };
  const s = rpRunAll(rpNew(usd, cfg)), z = rpLateRun(s); assert.ok(/stop/.test(s.trades[0].exitWhy)); assert.ok(s.trades[0].exit > 200); assert.equal(z.trades[0].exit, 125); assert.match(rpLateLine(s), /rather than/);
  // in PLS: the stop still lives on the dollar chart, the later sale is the PLS price at the end of the candle
  const pls = usd.map((x) => ({ ...x, open: x.open * 2, high: x.high * 2, low: x.low * 2, close: x.close * 2 })), p = rpRunAll(rpNew(pls, { ...cfg, unit: 'pls', ext: { usdBars: usd } })); assert.ok(Math.abs(rpLateRun(p).trades[0].exit - 250) < 1e-9); assert.ok(Math.abs(p.trades[0].exit - 2 * s.trades[0].exit) < 1e-9);
});
ok('Trend Score is not given a tick, and says plainly what it did', () => {
  assert.equal(RP_STRATS.tscore.tested[2], 'Our most tested: mostly cut losses, not proven to win'); assert.notEqual(RP_STRATS.tscore.tested[0], 'held'); assert.match(RP_PRESETS.tested.sub, /^Our most tested: mostly cut losses, not proven to win/);
});
console.log(`backtest-machine: all ${n} checks passed`);
