// "What moved the price?" (js/15e-price-move.js). Run: node test/price-move.test.js
const assert = require('node:assert/strict');
const { biggestMove, moveBy, moveHeadline, moveSwaps } = require('../js/15e-price-move.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
// token is token0: price = reserve1 / reserve0. Hours 0..3: 1.00, 1.01, 1.06 (+4.95%), 1.05
const rows = [[0, 100, 100], [3600, 100, 101], [7200, 100, 106], [10800, 100, 105]].map(([t, r0, r1]) => ({ hourStartUnix: t, reserve0: r0, reserve1: r1 }));
ok('finds the biggest hourly move and its hour', () => { const m = biggestMove(rows, 0); assert.equal(m.t, 7200); assert.ok(Math.abs(m.pct - (106 / 101 - 1)) < 1e-12); });
ok('token1 side reads the price the other way up', () => assert.ok(biggestMove(rows, 1).pct < 0));
ok('a long quiet gap is not a one-hour move', () => assert.equal(biggestMove([rows[0], { hourStartUnix: 86400, reserve0: 100, reserve1: 200 }], 0), null));
const sw = [{ from: 'A', amountOut: 60, amountIn: 0, usd: 60 }, { from: 'A', amountOut: 20, amountIn: 0, usd: 20 }, { from: 'B', amountOut: 10, amountIn: 0, usd: 10 },
  { from: 'C', amountOut: 10, amountIn: 0, usd: 10 }, { from: 'D', amountOut: 0, amountIn: 30, usd: 30 }];
ok('who bought in a rising hour, with shares', () => { const m = moveBy(sw, true); assert.equal(m.side, 'bought'); assert.equal(m.top[0].who, 'a'); assert.equal(m.top1, 0.8); assert.equal(m.top[0].n, 2); assert.equal(m.against, 30); assert.equal(m.wallets, 4); });
ok('who sold in a falling hour', () => { const m = moveBy(sw, false); assert.equal(m.top[0].who, 'd'); assert.equal(m.top1, 1); });
ok('no trades in the move direction: nothing to attribute', () => assert.equal(moveBy([{ from: 'A', amountOut: 0, amountIn: 5 }], true), null));
ok('headline: one wallet', () => assert.match(moveHeadline('PLSX', 0.041, moveBy(sw, true)), /PLSX rose 4\.1% in one hour\. One wallet did 80% of the buying in that hour \(2 trades\)\./));
const spread = Array.from({ length: 20 }, (_, i) => ({ from: 'w' + i, amountOut: 1, amountIn: 0 }));
ok('headline: spread out', () => assert.match(moveHeadline('HEX', -0.02, { ...moveBy(spread, true), side: 'sold' }), /HEX fell 2\.0%.*spread across 20 wallets/));
ok('headline never accuses', () => assert.doesNotMatch(moveHeadline('X', 0.5, moveBy(sw, true)), /pump|dump|manipul|scam/i));
ok('chain trades: a buy takes the token out, and nothing is said when too many wallets are unknown', () => {
  const p = [{ side: 'buy', amt: 90, usd: 9, who: '0xa' }, { side: 'sell', amt: 6, usd: 1, who: '0xb' }, { side: 'buy', amt: 4, usd: 1, who: '' }];
  const m = moveBy(moveSwaps(p), true); assert.equal(m.top[0].who, '0xa'); assert.equal(m.against, 6); assert.equal(m.trades, 2);
  assert.equal(moveSwaps(p.map((x) => ({ ...x, who: x.who === '0xa' ? '' : x.who }))), null); });
ok('headline names the coin it is priced in', () => assert.match(moveHeadline('DEX', 0.3, moveBy(sw, true), 'PCOCK'), /^DEX rose 30\.0% against PCOCK in one hour\./));
console.log(`price-move: all ${n} checks passed`);
