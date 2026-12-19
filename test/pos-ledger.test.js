// The tracked-trade ledger (PUL-80): every buy and sell counted at its own price, average cost, no rewritten history.
const assert = require('node:assert/strict');
const { POS_DUST, posLedger, posLedgerResult, posSaleCloses, posInitialFills } = require('../js/14f-pos-ledger.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
const B = (qty, px) => ({ side: 'buy', qty, px }), S = (qty, px) => ({ side: 'sell', qty, px });

ok('three partial sales at different prices (the audit example): −1%, not the old +2%', () => {
  const r = posLedgerResult([B(100, 100), S(20, 110), S(30, 90), S(50, 100)], 100, 90);
  near(r.pct, -1); near(r.pnl, -100); near(r.r, -100 / (100 * 10));
  assert.equal(r.ledger.qtyLeft, 0);
});
ok('buying more after a partial sale re-averages only what is held', () => {
  // buy 100 @ 10, sell 50 @ 12 (+100 realised), buy 50 @ 14: held 100 at average (50·10 + 50·14)/100 = 12
  const L = posLedger([B(100, 10), S(50, 12), B(50, 14)]);
  near(L.realized, 100); near(L.qtyLeft, 100); near(L.avg, 12); near(L.cost, 1700);
  const r = posLedgerResult([B(100, 10), S(50, 12), B(50, 14)], 13, 9);
  near(r.pnl, 100 + 100 * (13 - 12)); near(r.pct, (200 / 1700) * 100);
});
ok('an open trade is valued at the current price; nothing realised yet', () => {
  const r = posLedgerResult([B(10, 2)], 2.5, 1.8);
  near(r.pct, 25); near(r.r, (10 * 0.5) / (10 * 0.2));
});
ok('selling more than was tracked only counts what was held, and says how much was extra', () => {
  const L = posLedger([B(10, 1), S(15, 2)]);
  near(L.realized, 10); assert.equal(L.qtyLeft, 0); near(L.unmatched, 5);
});
ok('fills without a real price or amount are ignored, never guessed', () => {
  const L = posLedger([B(10, 1), S(5, 0), S(5, NaN), { side: 'sell', qty: -3, px: 2 }]);
  assert.equal(L.qtyLeft, 10); assert.equal(L.realized, 0);
  assert.equal(posLedgerResult([], 1, 0), null);
});
ok('closing rule: under 2% left, or the wallet no longer holds it; a 90% sale leaves the trade open', () => {
  assert.equal(POS_DUST, 0.02);
  assert.equal(posSaleCloses(100, 100, 90, 10), false);     // old rule closed this (85%+) and ignored the 10 kept
  assert.equal(posSaleCloses(100, 100, 98.5, 1.5), true);   // dust left
  assert.equal(posSaleCloses(100, 100, 50, 0.5), true);     // the wallet holds almost none (sold or moved elsewhere)
  assert.equal(posSaleCloses(100, 100, 50, null), false);   // balance unknown: judge by the trade alone
  assert.equal(posSaleCloses(0, 100, 5, null), true);
});
ok('old saved trades with a partial sale or addition keep their old result (no ledger is invented)', () => {
  assert.equal(posInitialFills({ entryPrice: 5, tp1Done: true }), undefined);
  assert.equal(posInitialFills({ entryPrice: 5, partials: [{}] }), undefined);
  assert.equal(posInitialFills({ entryPrice: 5, adds: ['0x1'] }), undefined);
  assert.equal(posInitialFills({ entryPrice: 0 }), undefined);
  const f = posInitialFills({ entryPrice: 5, qty: 250, walletTx: '0xabc', lockedAt: 2000e3 });
  assert.deepEqual(f, [{ side: 'buy', qty: 250, px: 5, tx: '0xabc', t: 2000 }]);
  assert.equal(posInitialFills({ entryPrice: 5 })[0].qty, 1);      // manual trade: one unit for the whole position
  const keep = [B(1, 1)]; assert.equal(posInitialFills({ fills: keep, tp1Done: true }), keep);
});
ok('a trade with no partial sale gives the same result as before (old formula: px / entry − 1)', () => {
  const r = posLedgerResult([B(1, 4)], 5, 3);
  near(r.pct, 25); near(r.r, 1);
});
console.log(`pos-ledger: all ${n} checks passed`);
