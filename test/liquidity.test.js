// The "Your liquidity" card: what's left of the deposits, the comparison with holding, and dollar values.
const assert = require("assert");
global.LIQ_KNOWN = require("../js/02c-pool-liquidity.js").LIQ_KNOWN;
const L = require("../js/12g-liquidity.js");
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
const m = (t, lp, a, b) => ({ kind: "mint", t, lp, a, b }), u = (t, lp) => ({ kind: "burn", t, lp });

let t = L.lpTrack([u(3, 50), m(1, 100, 10, 1000)]);                             // half taken out: half the deposit is left
assert.deepStrictEqual(t, { lp: 50, a: 5, b: 500, since: 1 });
t = L.lpTrack([m(1, 100, 10, 1000), u(2, 100), m(5, 40, 3, 300)]);              // fully out, then a fresh start
assert.deepStrictEqual(t, { lp: 40, a: 3, b: 300, since: 5 });
assert.strictEqual(L.lpTrack([u(1, 10)]).lp, 0);                                // LP that came from elsewhere
assert.strictEqual(L.lpTrack([]).lp, 0);

// movements + deposit records: farm moves don't count, and anything unexplained means no comparison
const ME = "0x" + "11".repeat(20), ZERO = "0x" + "00".repeat(20), PAIR = "0x" + "22".repeat(20);
const mv = (from, to, tx, t, lp) => ({ from, to, tx, t, lp }), rec = (id, amount0, amount1) => ({ amount0, amount1, transaction: { id } });
const ev = L.lpEvents([mv(ME, L.LP_FARM, "0x2", 2, 100), mv(L.LP_FARM, ME, "0x3", 3, 100), mv(ZERO, ME, "0xA", 1, 100), mv(ME, PAIR, "0x4", 4, 25)], [rec("0xa", "10", "1000")], ME);
assert.deepStrictEqual(L.lpTrack(ev), { lp: 75, a: 7.5, b: 750, since: 1 });
assert.strictEqual(L.lpEvents([mv(ZERO, ME, "0xa", 1, 100)], [], ME), null);
assert.strictEqual(L.lpEvents([mv(PAIR, ME, "0xa", 1, 100)], [rec("0xa", "10", "1000")], ME), null);
assert.strictEqual(L.lpEvents([mv(ZERO, ME, "0xa", 1, 100)], [rec("0xa", "1", "1"), rec("0xa", "2", "2")], ME), null);

// the textbook case: price of A goes 4x with no fees → 20% less than holding
const track = { lp: 100, a: 10, b: 1000 };
near(L.lpVsHold(track, { lp: 100, a: 5, b: 2000 }, { a: 5, b: 2000 }), -0.2);
near(L.lpVsHold(track, { lp: 100, a: 10, b: 1000 }, { a: 1000, b: 100000 }), 0);
near(L.lpVsHold(track, { lp: 100, a: 11, b: 1100 }, { a: 11, b: 1100 }), 0.1);  // fees, price unchanged
assert.strictEqual(L.lpVsHold(track, { lp: 101, a: 5, b: 2000 }, { a: 5, b: 2000 }), null);   // records don't add up: say nothing
assert.strictEqual(L.lpVsHold(null, { lp: 100, a: 5, b: 2000 }, { a: 5, b: 2000 }), null);
assert.strictEqual(L.lpVsHold(track, { lp: 0, a: 0, b: 0 }, { a: 5, b: 2000 }), null);

const WPLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27", HEX = "0x2b591e99afe9f32eaa6214f7b7629768c40eeb39", JUNK = "0x" + "ab".repeat(20);
near(L.lpUsd({ t0: WPLS, t1: HEX, a: 100, b: 10 }, { [WPLS]: 1, [HEX]: 9 }), 180);
near(L.lpUsd({ t0: JUNK, t1: WPLS, a: 1e12, b: 7 }, { [WPLS]: 1, [JUNK]: 5 }), 14);   // a made-up token's price is never used
assert.strictEqual(L.lpUsd({ t0: JUNK, t1: JUNK, a: 1, b: 1 }, { [JUNK]: 5 }), null);
assert.strictEqual(L.lpUsd({ t0: JUNK, t1: WPLS, a: 1, b: 1 }, {}), null);

assert.ok(/^20% less than/.test(L.lpVsText(-0.2)) && /^1\.5% more/.test(L.lpVsText(0.015)) && /^About the same/.test(L.lpVsText(-0.0002)));
// a V3 deposit on Liberty (number 5439, DEX against PCOCK), 27 Dec 2026: the same amounts the contract itself would pay out
{
  const { lpV3Amounts, lpV3Usd } = require('../js/12g-liquidity.js'), assert = require('node:assert/strict'), near = (a, b) => assert.ok(Math.abs(a / b - 1) < 1e-6, `${a} vs ${b}`);
  const [a, b] = lpV3Amounts('631854443458897146245031', '48626365512431679763106774051', -887250, 887250); near(a, 1029496364866569785849919); near(b, 387801308818120073998663);
  assert.equal(lpV3Amounts('1000000', String(2n ** 96n), 100, 200)[1], 0, 'below its range: all in the first token'); assert.equal(lpV3Amounts('1000000', String(2n ** 96n), -200, -100)[0], 0, 'above it: all in the second');
  assert.deepEqual(lpV3Usd({ t0: 'x', t1: 'y', a: 10, b: 5 }, { x: 2, y: 3 }), { usd: 35, part: false }); assert.deepEqual(lpV3Usd({ t0: 'x', t1: 'y', a: 10, b: 5 }, { y: 3 }), { usd: 15, part: true }, 'one side has no price to rely on: at least the other');
  assert.deepEqual(lpV3Usd({ t0: 'x', t1: 'y', a: 10, b: 0 }, { y: 3 }), { usd: null, part: false }, 'all of it in the token without a price');
}
console.log("liquidity: all checks passed");

{ // what the wallet's headline total is made of, and what it leaves out
  const src = require('node:fs').readFileSync(__dirname + '/../js/12-wallet.js', 'utf8'), a = src.indexOf('function walletElsewhere('), b = src.indexOf('function walletElsewhereHtml');
  const f = new Function('formatCompactUsd', src.slice(a, b) + '; return walletElsewhere;')((v) => '$' + v), eq = require('node:assert/strict').deepEqual;
  const none = { hexN: 0, hexUsd: null };
  eq(f({ ...none, lp: null }), { more: 0, inIt: [], out: [['liquidity pools (not checked yet)', 'lp']] });
  eq(f({ ...none, lp: null, held: 2 }).out, [['2 liquidity pools (tap to value)', 'lp']]); eq(f({ ...none, lp: null, held: 2, busy: true }).out, [['liquidity pools (checking…)', 'lp']]);
  eq(f({ tok: 9, ...none, lp: { n: 0, usd: 0 } }), { more: 0, inIt: [], out: [] });
  eq(f({ tok: 100, hexN: 2, hexUsd: 50, lp: { n: 3, usd: 900, partial: true } }), { more: 950, inIt: [['$100 in tokens', 'tok'], ['$50 in HEX stakes (locked, with interest)', 'hex'], ['at least $900 in liquidity pools', 'lp']], out: [] });
  eq(f({ tok: 0, hexN: 1, hexUsd: null, lp: { n: 1, usd: 0, unpriced: true } }), { more: 0, inIt: [], out: [['HEX stakes (no price just now)', 'hex'], ['liquidity pools (no reliable price)', 'lp']] });
  eq(f({ tok: 5, ...none, lp: { n: 1, usd: 7 } }).inIt[1], ['$7 in liquidity pools', 'lp']); eq(f({ tok: 5, ...none, lp: { n: 1, usd: 0.4 } }), { more: 0, inIt: [], out: [] }); eq(f({ tok: 5, hexN: 1, hexUsd: 100, hexNow: 40, lp: null }).inIt[1][0], "$100 in HEX stakes (locked, with interest; ended today they'd pay $40)"); eq(f({ ...none, hexBad: true, lp: { n: 0, usd: 0 } }).out[0][1], 'hex');
}
