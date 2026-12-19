// Backtest Machine: trading in PLS or in dollars (js/08b-backtest-machine.js). Hand-worked examples.
// Run: node test/bt-currency.test.js
const assert = require('assert');
const M = require('../js/08b-backtest-machine.js');
let n = 0; const ok = (m) => { n++; console.log('  ✔ ' + m); };
const near = (a, b, e = 1e-9) => assert(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} vs ${b}`);
const bars = (rows) => rows.map(([o, h, l, c], i) => ({ time: i * 3600, open: o, high: h, low: l, close: c }));

// HEX priced in PLS: 2,000 PLS each, rising to 2,500
const hexPls = bars([[2000, 2000, 2000, 2000], [2000, 2010, 1990, 2000], [2000, 2100, 1990, 2050], [2050, 2300, 2040, 2280], [2500, 2520, 2480, 2500], [2500, 2500, 2400, 2450]]);
// PLS in dollars at each close (moving on its own, independent of HEX/PLS)
const plsUsd = [0.00005, 0.00004, 0.00003, 0.000035, 0.00006, 0.00008];

{ // 1. PLS mode, never trades: the PLS balance stays put, its dollar value follows PLS's price
  const s = M.rpRunAll(M.rpNew(hexPls, { strat: 'manual', unit: 'pls', startBal: 1e8, usdPerUnit: plsUsd, startIdx: 1 }));
  for (const e of s.equity) { assert.strictEqual(e.v, 1e8); near(e.usd, 1e8 * plsUsd[e.i]); }
  const st = M.rpStats(s);
  assert.strictEqual(st.ret, 0); assert.strictEqual(st.value, 1e8); assert.strictEqual(st.fees, 0);
  // the replay starts at candle s.start; the dollar value starts from the last close before it (known then)
  assert.strictEqual(s.start, 2);
  near(st.usd.start, 1e8 * plsUsd[1]); near(st.usd.now, 1e8 * plsUsd[5]); near(st.usd.ret, (plsUsd[5] / plsUsd[1] - 1) * 100);
  near(st.usd.keepUnitRet, st.usd.ret); near(st.usd.ret, 100);
  ok('PLS mode with no trades: still 100,000,000 PLS throughout, and its dollar value follows PLS\'s price ($4,000 -> $8,000)');
}
{ // 2. dollar mode, never trades: flat in dollars
  const s = M.rpRunAll(M.rpNew(hexPls.map((b) => ({ ...b, open: b.open / 1e7, high: b.high / 1e7, low: b.low / 1e7, close: b.close / 1e7 })), { strat: 'manual', unit: 'usd', startBal: 1000, startIdx: 1 }));
  for (const e of s.equity) { assert.strictEqual(e.v, 1000); assert.strictEqual(e.usd, 1000); }
  const st = M.rpStats(s); assert.strictEqual(st.ret, 0); assert.strictEqual(st.usd.ret, 0); assert.strictEqual(st.usd.keepUnitRet, 0);
  ok('dollar mode with no trades: stays exactly $1,000 (stablecoins)');
}
{ // 3. one trade in PLS, by hand. Cost 0.59% on each side.
  const s = M.rpNew(hexPls, { strat: 'manual', unit: 'pls', startBal: 1e8, usdPerUnit: plsUsd, startIdx: 1, cost: 0.0059 });
  M.rpOrder(s, 'buy');                           // decided at candle 1's close -> fills at candle 2's open (2,000 PLS)
  M.rpStep(s); M.rpStep(s); M.rpOrder(s, 'sell'); // decided at candle 3's close -> fills at candle 4's open (2,500 PLS)
  M.rpRunAll(s);
  const t = s.trades[0];
  const fee1 = 1e8 * 0.0059, hex = (1e8 - fee1) / 2000;                     // 590,000 PLS fee -> 49,705 HEX
  near(s.equity[0].v, hex * 2050 * (1 - 0.0059));
  near(s.equity[0].usd, s.equity[0].v * plsUsd[2]);
  const gross = hex * 2500, fee2 = gross * 0.0059, back = gross - fee2;     // 124,262,500 PLS -> 123,529,351.25 PLS
  near(t.qty, 49705); near(t.spent, 1e8); near(t.got, back); near(t.pnl, back - 1e8); near(t.fees, fee1 + fee2);
  near(back, 123529351.25);
  const st = M.rpStats(s);
  near(st.value, back); near(st.ret, (back / 1e8 - 1) * 100); near(st.fees, fee1 + fee2);
  // in dollars: started with 1e8 PLS at $0.00004 = $4,000; ended with `back` PLS at $0.00008
  near(st.usd.start, 4000); near(st.usd.now, back * 0.00008);
  // just holding HEX (same fees): 1e8 -> 49,705 HEX -> sold at the last close 2,450
  const hold = 49705 * 2450 * (1 - 0.0059); near(st.bhValue, hold);
  near(st.usd.keepUnit, 1e8 * 0.00008);                                     // just keeping the PLS: $8,000
  ok('PLS mode, by hand: 100,000,000 PLS -> 49,705 HEX -> 123,529,351 PLS (+23.5% more PLS), fees 1,323,149 PLS, dollar value $4,000 -> $9,882');
}
{ // 4. the same trade in dollars: HEX at $0.10 -> $0.125
  const usdBars = hexPls.map((b) => ({ ...b, open: b.open / 20000, high: b.high / 20000, low: b.low / 20000, close: b.close / 20000 }));
  const s = M.rpNew(usdBars, { strat: 'manual', unit: 'usd', startBal: 1000, startIdx: 1, cost: 0.0059 });
  M.rpOrder(s, 'buy'); M.rpStep(s); M.rpStep(s); M.rpOrder(s, 'sell'); M.rpRunAll(s);
  const t = s.trades[0], hex = (1000 - 5.9) / 0.1, back = hex * 0.125 * (1 - 0.0059);
  near(t.qty, 9941); near(t.got, back); near(t.fees, 5.9 + hex * 0.125 * 0.0059);
  const st = M.rpStats(s); near(st.value, back); near(st.usd.now, back); near(st.usd.ret, st.ret);
  ok('dollar mode, by hand: $1,000 -> 9,941 HEX -> $1,235.29, fees $13.23');
}
{ // 5. the starting balance follows the unit
  assert.strictEqual(M.rpNew(hexPls, { strat: 'manual', unit: 'pls' }).cash, M.RP_DEFAULT_SIZE.pls);
  assert.strictEqual(M.rpNew(hexPls, { strat: 'manual', unit: 'usd' }).cash, M.RP_START);
  assert.strictEqual(M.rpUsdAt(M.rpNew(hexPls, { strat: 'manual', unit: 'pls' }), 2), null);   // no dollar price known: none shown, never guessed
  ok('starting balances: 100,000,000 PLS or $1,000 unless chosen; no dollar price is ever guessed');
}
console.log(`bt-currency: all ${n} checks passed`);
