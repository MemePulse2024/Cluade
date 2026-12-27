// Backtest data (js/08c-bt-data.js): the same candles as the Strategy Lab, swaps -> rows by hand, files, merging,
// reserves without look-ahead, and the x·y = k swap. Run: node test/bt-data.test.js
const assert = require('assert');
const fs = require('fs'), path = require('path');
const D = require('../js/08c-bt-data.js');
let n = 0; const ok = (m) => { n++; console.log('  ✔ ' + m); };

// 1. identical to the Strategy Lab's candles (when the research data is on this machine)
const R = path.join(__dirname, '..', 'research', 'data', 'swaps5m', 'PLS.jsonl');
if (fs.existsSync(R)) {
  const C = require('../research/lib/candles.js');
  const now = Math.floor(Date.now() / 1000), pls = C.load5m('PLS');
  let compared = 0;
  for (const sym of C.SYMS) for (const unit of ['usd', 'pls']) {
    if (unit === 'pls' && sym === 'PLS') continue;
    const d = C.load5m(sym);
    const rows = D.btSeries(d.rows, pls.rows, C.QUOTE[sym], unit, d.opensAt, pls.opensAt);
    for (const tf of ['15m', '1h', '4h', '1D']) {
      const mine = D.btBuild(rows, tf, now), ref = C.candles(sym, tf, unit);
      assert.strictEqual(mine.length, ref.length, `${sym} ${unit} ${tf} length`);
      for (let i = 0; i < ref.length; i++) {
        const a = mine[i], b = ref[i];
        if (a.time !== b.time || a.open !== b.open || a.high !== b.high || a.low !== b.low || a.close !== b.close || Math.abs(a.volume - b.volume) > 1e-6 * Math.max(1, b.volume) || !!a.filled !== !!b.filled)
          throw new Error(`${sym} ${unit} ${tf} candle ${i} differs: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
      }
      compared += ref.length;
    }
  }
  ok(`identical to the Strategy Lab's verified candles: 6 tokens × 4 timeframes × dollars/PLS (${compared.toLocaleString()} candles)`);
} else console.log('  - (research data not on this machine: Strategy Lab comparison skipped)');

// 2. swaps -> 5-minute rows, by hand
{
  const sw = (ts, li, a0i, a0o, a1i, a1o, usd) => ({ timestamp: String(ts), logIndex: String(li), amount0In: String(a0i), amount0Out: String(a0o), amount1In: String(a1i), amount1Out: String(a1o), amountUSD: String(usd) });
  // token = token0, quote = token1 (WPLS).
  const swaps = [
    sw(1000, 2, 0, 100, 1003, 0, 0.05),        // buy 100 tokens for 1003 PLS: rate 10.03, fee out -> 10.03 × 0.9971
    sw(1000, 1, 100, 0, 0, 997, 0.05),         // earlier in the same block (log 1): sell 100 for 997: rate 9.97 / 0.9971
    sw(1250, 1, 0, 1, 50, 0, 0.0025),          // next slot: 50 PLS = $0.0025: dust, left out of the price
    sw(1300, 1, 0, 0, 0, 5, 0),                // no token amount: not a swap of this token
  ];
  const rows = D.btSwapRows(swaps, true, false, () => 0.01);   // PLS at $0.01: 1003 PLS = $10.03, 50 PLS = $0.50 (dust)
  assert.strictEqual(rows.length, 2);
  const [a, b] = rows, sig = (x) => Number(x.toPrecision(7));
  assert.strictEqual(a[0], 900);                                             // 1000 is in the slot starting at 900
  assert.strictEqual(a[1], sig(9.97 / 0.9971));                              // chain order: the sell (log 1) opens
  assert.strictEqual(a[4], sig(10.03 * 0.9971));                             // the buy closes
  assert.strictEqual(a[2], sig(10.03 * 0.9971)); assert.strictEqual(a[3], sig(9.97 / 0.9971));
  assert.strictEqual(a[5], 1003); assert.strictEqual(a[6], 997); assert.strictEqual(a[7], 2); assert.strictEqual(a[8], 0);
  assert.deepStrictEqual(b.slice(0, 9), [1200, 0, 0, 0, 0, 50, 0, 1, 1]);   // a slot of dust only: no price, still volume
  // real flash loans: 2 Nov 2026, WPLS/DAI pool, tx 0x597be892…: DAI in and out of one swap. In + out over the PLS sold would print 1.7e-5, three times the real price
  const f = D.btSwapRows([sw(1793617100, 1, 0, 1e6, 5.56, 0, 5.5), sw(1793617155, 224, 19403331.669016367, 0, 116.16994379693121, 223.56137264444374, 223.9)], true, true, () => 1)[0];
  assert.strictEqual(f[2], sig(5.56 / 1e6 * 0.9971)); assert.strictEqual(f[4], f[1]); assert.deepStrictEqual([f[7], f[8]], [2, 1]);   // counted, but no price taken from it
  assert.deepStrictEqual(D.btSwapRows([sw(1798317025, 0, 4594.16174535, 4580.3792601, 0, 0, 5.7)], true, false, () => 1), []);            // 26 Dec, HEX/PLS: HEX in and straight back out
  assert.ok(D.btSwapRows([sw(1000, 1, 100, 0.0001, 0, 997, 9.9)], true, false, () => 0.01)[0][4] > 0);                                      // a crumb handed back is still a normal trade
  ok('swaps -> rows: fee taken out by direction, exact chain order, dust kept out of the price but counted');
}

// 3. files and merging
{
  const c = [{ time: 0, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 }, { time: 60, open: 1.5, high: 1.5, low: 1.5, close: 1.5, volume: 0, filled: true }];
  assert.deepStrictEqual(D.btUnpack(JSON.parse(JSON.stringify(D.btPack(c, 60)))), c);
  assert.throws(() => D.btPack([c[0], { ...c[1], time: 120 }], 60));
  const m = D.btMerge(c, [{ time: 60, open: 9, high: 9, low: 9, close: 9, volume: 1 }, { time: 240, open: 2, high: 3, low: 1, close: 2.5, volume: 5 }], 60);
  assert.deepStrictEqual(m.map((x) => [x.time, x.close, !!x.filled]), [[0, 1.5, false], [60, 1.5, true], [120, 1.5, true], [180, 1.5, true], [240, 2.5, false]]);
  ok('history files pack and unpack exactly; newer candles continue history with no overlap and no gaps');
}

// 4. reserves: only an hour that has finished counts; x·y = k with the fee on the way in
{
  const res = { t0: 3600, n: 3, tok: [100, 200, 300], quo: [1000, 2000, 3000] };
  assert.strictEqual(D.btReservesAt(res, 3600), null);                       // hour 0 hasn't finished yet
  assert.deepStrictEqual(D.btReservesAt(res, 7200), { tok: 100, quo: 1000 }); // hour 0 ended at 7200
  assert.deepStrictEqual(D.btReservesAt(res, 7200 + 2700), { tok: 100, quo: 1000 });
  assert.deepStrictEqual(D.btReservesAt(res, 99999), { tok: 300, quo: 3000 });
  // 100 PLS into a 1,000 PLS / 100 token pool: 99.71 after fee -> 100 × 99.71 / 1,099.71 tokens
  assert.ok(Math.abs(D.btSwapOut(100, 1000, 100) - 100 * 99.71 / 1099.71) < 1e-12);
  assert.ok(D.btSwapOut(1, 1e9, 1e8) / 1 > D.btSwapOut(1e8, 1e9, 1e8) / 1e8);   // bigger trades get a worse price
  ok('reserves: a trade only uses an hour that had already finished; swap maths is x·y = k with the 0.29% fee');
}

// 5. no peeking: candles before a moment don't change when later rows change
{
  let s = 5; const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const rows = []; let p = 1;
  for (let t = 0; t < 86400 * 5; t += 300) { if (rnd() < 0.3) continue; p *= 1 + (rnd() - 0.5) * 0.02; rows.push([t, p, p * 1.01, p * 0.99, p * (1 + (rnd() - 0.5) * 0.01), 5, 5, 2]); }
  const pls = rows.map((r) => [r[0], 1, 1, 1, 2e-5]);
  const cut = 86400 * 3;
  const later = rows.map((r) => (r[0] >= cut ? [r[0], r[1] * 3, r[2] * 5, r[3] * 0.2, r[4] * 0.1, 1, 1, 1] : r));
  for (const tf of ['15m', '1h', '4h', '1D']) for (const unit of ['usd', 'pls']) {
    const a = D.btBuild(D.btSeries(rows, pls, 'pls', unit, 0, 0), tf, 1e12), b = D.btBuild(D.btSeries(later, pls, 'pls', unit, 0, 0), tf, 1e12);
    for (const c of a) if (c.time + D.BT_TF[tf] <= cut) assert.deepStrictEqual(c, b.find((x) => x.time === c.time), `${tf} ${unit} ${c.time}`);
  }
  ok('no peeking: every candle that finished before a moment is the same whatever happens after it');
}
console.log(`bt-data: all ${n} checks passed`);
