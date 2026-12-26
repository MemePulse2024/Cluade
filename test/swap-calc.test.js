// The swap calculator (js/15d-swap-calc.js). Run: node test/swap-calc.test.js
const assert = require('node:assert/strict');
const { swcBest, swcCompare, swcCost, swcBreakEven, swcAmt, swcPct } = require('../js/15d-swap-calc.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
// a made-up pool: 1,000,000 PLS against 500,000 tokens, PulseX's formula
const pool = (x, a = 1e6, b = 5e5) => { const n = x * 0.9971; return b * n / (a + n); };

assert.equal(swcBest([{ out: 0, hops: 1 }, { out: 5, hops: 2 }, { out: 4, hops: 1 }]).out, 5);
assert.equal(swcBest([{ out: 0, hops: 1 }]), null);
// a tiny trade costs the fee and nothing else; a trade 10% the size of the pool moves the price as the formula says
const tiny = { out: pool(1e-3), keep: 0.9971 }, c0 = swcCost(1, { out: pool(1), keep: 0.9971 }, 1e-3, tiny), c1 = swcCost(1e5, { out: pool(1e5), keep: 0.9971 }, 1e-3, tiny);
near(c0.loss, 0.0029, 2e-6); near(c0.move, 0, 2e-6);
near(c1.loss, 1 - pool(1e5) / 1e5 / 0.5, 1e-6); near(c1.fee, 0.0029); near(c1.fee + c1.move, c1.loss);
// two pools: the fee twice
const two = { out: 0.9971 ** 2, keep: 0.9971 ** 2 }; near(swcCost(1, two, 1, two).fee, 1 - 0.9971 ** 2);
assert.equal(swcCost(1, two, 1, { out: 0, keep: 1 }), null, 'no tiny quote on that route: no cost claimed');
// each exchange once, by its best route; the ones with nothing left out
assert.deepEqual(swcCompare([{ name: 'PulseX', out: 50 }, { name: 'Liberty', out: 100 }, { name: 'PulseX', out: 80 }, { name: '9mm', out: 0 }]).map((x) => [x.name, x.out, +x.less.toFixed(3)]), [['Liberty', 100, 0], ['PulseX', 80, 0.2]]);
assert.equal(swcCost(1, null, 1, tiny), null); assert.equal(swcCost(0, tiny, 1, tiny), null);
// 1% lost each way: the price has to rise 2.03%; nothing can win back a total loss
near(swcBreakEven(0.01, 0.01), 1 / 0.9801 - 1); assert.equal(swcBreakEven(1, 0.1), null);
assert.equal(swcPct(0.9993), 'over 99%'); assert.equal(swcPct(1), '100%'); assert.equal(swcPct(0.052), '5.2%'); assert.equal(swcAmt(1234567), '1.23M'); assert.equal(swcAmt(2500), '2,500'); assert.equal(swcAmt(0.0123456), '0.01235');
console.log('swap-calc: costs, routes and break-even OK');
