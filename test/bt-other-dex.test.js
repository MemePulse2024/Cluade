// Backtests on the exchange a token really trades on (js/08h-bt-other-dex.js). Run: node test/bt-other-dex.test.js
const assert = require('node:assert/strict');
const D = require('../js/08c-bt-data.js');
Object.assign(globalThis, { BT_TF: D.BT_TF, BT_TOKENS: D.BT_TOKENS, BT_WPLS: D.BT_WPLS, BT_WICK_CAP: D.BT_WICK_CAP });
const { btxHours, btxThrough, btxFees, btxFeeTxt } = require('../js/08h-bt-other-dex.js'), { btaBuild } = require('../js/08f-bt-any.js');
const M = require('../js/08b-backtest-machine.js'), real = require('./fixtures/bt-other-dex.json'), H = 3600, near = (a, b, rel = 1e-9) => assert.ok(Math.abs(a / b - 1) <= rel, `${a} vs ${b}`);
const word = (d, i) => BigInt.asIntN(256, BigInt('0x' + d.slice(2 + i * 64, 66 + i * 64)));

// the depth worked out after one real Liberty swap predicts what the next real swap got (LEND is token1: PLS is token0)
let seen = 0;
for (let i = 1; i < real.lend.length; i++) {
  const [, tok, pls] = btxHours([real.lend[i - 1]], true, false, 18, 18)[0], dPls = Number(word(real.lend[i].data, 0)) / 1e18, dTok = Number(word(real.lend[i].data, 1)) / 1e18;
  if (dPls > 0) near(D.btSwapOut(dPls, pls, tok, 0.0025), -dTok, 0.002); else near(D.btSwapOut(dTok, tok, pls, 0.0025), -dPls, 0.002);
  seen++;
}
assert.ok(seen >= 30);
// one row an hour, in order, the last swap's price inside the hour's range, volume in PLS
const rows = btxHours(real.lend, true, false, 18, 18); assert.ok(rows.every((r, i) => r[0] % H === 0 && (!i || r[0] > rows[i - 1][0]) && r[4] >= r[2] / r[1] && r[5] <= r[2] / r[1]));
near(rows.reduce((a, r) => a + r[3], 0), real.lend.reduce((a, g) => a + Math.abs(Number(word(g.data, 0))) / 1e18, 0));
// ordinary pools: the reserves themselves; money added to both sides isn't volume
const v2 = btxHours(real.nineinch, false, true, 18, 18).at(-1); near(v2[1], Number(word(real.nineinch.at(-1).data, 0)) / 1e18); near(v2[2], Number(word(real.nineinch.at(-1).data, 1)) / 1e18);
const sync = (a, b, t) => ({ data: '0x' + [a, b].map((x) => BigInt(x).toString(16).padStart(64, '0')).join(''), blockTimestamp: '0x' + t.toString(16) });
assert.deepEqual(btxHours([sync(100, 100, H), sync(200, 200, H + 5), sync(160, 250, H + 9), sync(160, 250, 3 * H)], false, true, 0, 0), [[H, 160, 250, 50, 250 / 160, 1], [3 * H, 160, 250, 0, 250 / 160, 250 / 160]]);
near(btxHours([sync(5e6, 2e9, H)], false, false, 8, 6)[0][1], 20); near(btxHours([sync(5e6, 2e9, H)], false, false, 8, 6)[0][2], 5);   // decimals, token second

// two pools in a row = one pool of the size worked out: same amount out, every size, both ways
const [T, O1, O2, P] = [5000, 700, 300, 90000], one = btxThrough([[H, T, O1, 10, O1 / T, O1 / T]], [[H, O2, P, 0]], H)[0];
near(one[2] / one[1], (P / O2) * (O1 / T)); near(one[3], 10 * P / O2);
for (const x of [1, 1000, 80000]) near(D.btSwapOut(x, one[2], one[1], 0), D.btSwapOut(D.btSwapOut(x, P, O2, 0), O1, T, 0));
for (const x of [1, 1000, 80000]) near(D.btSwapOut(x, one[1], one[2], 0), D.btSwapOut(D.btSwapOut(x, T, O1, 0), O2, P, 0));
// every hour from when both exist; quiet hours follow the other token's price, and are marked; nothing is known early
const far = btxThrough([[2 * H, 10, 10, 1, 1, 1], [5 * H, 10, 20, 1, 2, 1]], [[H, 10, 100, 0], [4 * H, 10, 300, 0]], 6 * H);
assert.deepEqual(far.map((r) => [r[0] / H, Math.round(r[2] / r[1]), r[6]]), [[2, 10, false], [3, 10, true], [4, 30, true], [5, 60, false], [6, 60, true]]);
assert.deepEqual(btxThrough([], [[H, 1, 1, 0]], H), []); assert.deepEqual(btxThrough([[H, 1, 1, 0, 1, 1]], [], H), []);
// candles use the hour's real high and low; a freak spike is capped; a quiet hour is flat
const t0 = 1700006400 - (1700006400 % 86400), b = btaBuild([[t0, 100, 100, 5, 1, 1], [t0 + H, 100, 110, 7, 1.3, 0.8], [t0 + 2 * H, 100, 110, 0, 0, 0, true], [t0 + 3 * H, 100, 100, 1, 99, 0.9]], '1h', t0 + 4 * H).bars;
assert.deepEqual(b.map((x) => [x.open, x.high, x.low, x.close, !!x.filled]), [[1, 1.3, 0.8, 1.1, false], [1.1, 1.1, 1.1, 1.1, true], [1.1, 1.1 * D.BT_WICK_CAP, 0.9, 1, false]]);

// the pool's own fee is charged on its swap, PulseX's on the PLS one; without it nothing changes
const bars = Array.from({ length: 60 }, (_, i) => ({ time: t0 + i * H, open: 2, high: 2, low: 2, close: 2, volume: 1 })), res = (tok, quo) => ({ t0: t0 - 9 * H, n: 99, tok: Array(99).fill(tok), quo: Array(99).fill(quo) });
const run = (unit, fee) => M.rpNew(bars, { strat: 'ema', params: { fast: 9, slow: 21 }, startIdx: 30, unit, startBal: 1, tfSec: H, market: { ...M.rpRoute('pls', unit), res: res(1e12, 2e12), plsRes: res(1e12, 1e12), fee } }).hold.buy;
near(run('pls', 0.01).feeFrac, 0.01, 1e-6); near(run('pls', 0).feeFrac, 0.0029, 1e-6); near(run('usd', 0.01).feeFrac, 1 - 0.99 * 0.9971, 1e-6); near(run('usd', 0).feeFrac, 1 - 0.9971 ** 2, 1e-6);
assert.equal(btxFeeTxt(1 - 0.997), '0.3%'); assert.equal(btxFees({ dex: 'Liberty', own: 0.0025, via: 'PCOCK' }, 2), '0.25% fee on Liberty, 0.29% on PulseX for PCOCK, 0.29% on PulseX for PLS');
console.log(`bt-other-dex: ${seen} real swaps, two pools in a row, candles and fees OK`);
