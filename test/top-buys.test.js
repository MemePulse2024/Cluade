// Top buys: every piece of a transaction is netted, buys are valued by the PLS / stablecoins actually spent,
// arbitrage and token-for-token swaps are left out, and bot-like wallets are recognised.
const assert = require('assert');
global.PLS_NATIVE = '0xa1077a294dde1b09bb078844df40758a5d0f9a27';
global.STABLE_TOKENS_SET = new Set(['0xefd766ccb38eaf1dfd701853bfce31359239f305', '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07']);
global.cleanLabel = (v) => String(v || '');
const { tbTrades, tbFromTransfers, tbBotReason, tbWindow } = require('../js/17b-top-buys.js');
const W = PLS_NATIVE, DAI = '0xefd766ccb38eaf1dfd701853bfce31359239f305', USDC = '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', PLSX = '0x95b3', HEX = '0x2b59', X = '0xdead';
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
const sw = (tx, t0, t1, a0In, a0Out, a1In, a1Out, extra = {}) => ({ tx, who: '0xw' + tx, t: 100, t0, t1, s0: extra.s0 || '', s1: extra.s1 || '', a0In, a0Out, a1In, a1Out, ...extra });
const P = 0.00001;   // $ per PLS
const near = (a, b) => assert(Math.abs(a - b) < 1e-6, a + ' ≈ ' + b);

ok('a plain PLS buy is valued by the PLS spent, not the data service’s dollar figure', () => {
  const r = tbTrades([sw('a', PLSX, W, 0, 5e6, 1e8, 0, { s0: 'PLSX', amountUSD: 99999 })], P);
  assert.strictEqual(r.length, 1); assert.strictEqual(r[0].sym, 'PLSX'); near(r[0].usd, 1000); assert.strictEqual(r[0].amt, 5e6);
});
ok('a trade split across three pools counts once, at full size', () => {
  const r = tbTrades([sw('b', W, HEX, 2e8, 0, 0, 10, { s1: 'HEX' }), sw('b', HEX, W, 0, 5, 1e8, 0, { s0: 'HEX' }), sw('b', DAI, HEX, 500, 0, 0, 3, { s1: 'HEX' })], P);
  assert.strictEqual(r.length, 1); near(r[0].usd, 3500); assert.strictEqual(r[0].amt, 18); assert.strictEqual(r[0].legs, 3);
});
ok('routed hops cancel: PLS → PLSX → token is a buy of the token', () => {
  const r = tbTrades([sw('c', W, PLSX, 3e8, 0, 0, 7e6), sw('c', PLSX, X, 7e6, 0, 0, 42, { s1: 'XYZ' })], P);
  assert.strictEqual(r.length, 1); assert.strictEqual(r[0].sym, 'XYZ'); near(r[0].usd, 3000);
});
ok('buying PLS with stablecoins counts as a PLS buy', () => {
  const r = tbTrades([sw('d', USDC, W, 3200, 0, 0, 3.2e8)], P);
  assert.strictEqual(r[0].sym, 'PLS'); near(r[0].usd, 3200);
});
ok('selling, arbitrage and token-for-token swaps are not buys', () => {
  const sell = sw('e', PLSX, W, 5e6, 0, 0, 1e8);
  const arb = [sw('f', W, PLSX, 1e8, 0, 0, 5e6), sw('f', PLSX, W, 5e6, 0, 0, 1.02e8)];
  const tokSwap = sw('g', HEX, X, 100, 0, 0, 9);
  assert.deepStrictEqual(tbTrades([sell, ...arb, tokSwap], P), []);
});
ok('money back in the same transaction is taken off', () => {
  const r = tbTrades([sw('h', W, X, 1e8, 0, 0, 10, { s1: 'XYZ' }), sw('h', DAI, W, 0, 200, 0, 0)], P);
  near(r[0].usd, 800);
});
ok('sorted biggest first; no PLS price means no guesses', () => {
  const r = tbTrades([sw('i', W, X, 1e8, 0, 0, 1), sw('j', W, X, 5e8, 0, 0, 1)], P);
  assert.deepStrictEqual(r.map((x) => x.tx), ['j', 'i']);
  assert.deepStrictEqual(tbTrades([sw('i', W, X, 1e8, 0, 0, 1)], 0), []);
});
ok('bot-like wallets', () => {
  assert.strictEqual(tbBotReason({ trades: 3, lifetime: 900, flipMins: null }), '');
  assert.match(tbBotReason({ trades: 40, lifetime: 900 }), /traded 40 times/);
  assert.match(tbBotReason({ trades: 2, lifetime: 250000 }), /250,000 transactions/);
  assert.match(tbBotReason({ trades: 2, lifetime: 10, flipMins: 4 }), /within 4 min/);
  assert.strictEqual(tbBotReason({ trades: 2, lifetime: 10, flipMins: 240 }), '');
});
ok('day windows: last 24 hours, then whole UTC days', () => {
  const now = 86400 * 1000 + 3600 * 5;
  assert.deepStrictEqual(tbWindow(0, now), [now - 86400, now]);
  assert.deepStrictEqual(tbWindow(1, now), [86400 * 999, 86400 * 1000]);
});
ok('explorer record: PLS sent through an aggregator, every route counted (the real 19 Dec Piteas buy)', () => {
  const me = '0x4005', R = '0x58ab', PDAI = '0x6b175474e89094c44da98b954eedeac495271d0f';
  const tr = [{ token: W, amt: 1.2209e9, from: '0x0000', to: R }, { token: PDAI, sym: 'DAI', amt: 3911584.83, from: '0x6bf2', to: me }, { token: PDAI, amt: 17244, from: R, to: '0x3141' }];
  const r = tbFromTransfers(me, 1.2209e9, tr, 0.00000516);
  assert.strictEqual(r.sym, 'pDAI'); assert.strictEqual(r.amt, 3911584.83); near(r.usd, 1.2209e9 * 0.00000516);
});
ok('explorer record: stablecoin buy, money back, token-for-token and sells', () => {
  const me = '0xme';
  near(tbFromTransfers(me, 0, [{ token: USDC, amt: 2000, from: me, to: '0xr' }, { token: HEX, sym: 'HEX', amt: 900, from: '0xp', to: me }, { token: USDC, amt: 50, from: '0xr', to: me }], P).usd, 1950);
  assert.strictEqual(tbFromTransfers(me, 0, [{ token: HEX, amt: 9, from: me, to: '0xp' }, { token: X, amt: 5, from: '0xp', to: me }], P), null);
  assert.strictEqual(tbFromTransfers(me, 0, [{ token: HEX, amt: 9, from: me, to: '0xp' }, { token: USDC, amt: 500, from: '0xp', to: me }], P), null);
  assert.strictEqual(tbFromTransfers(me, 1e8, [], 0), null);
  const pls = tbFromTransfers(me, 0, [{ token: USDC, amt: 3200, from: me, to: '0xr' }], P);
  assert.strictEqual(pls.sym, 'PLS'); assert.strictEqual(pls.amt, null); near(pls.usd, 3200);
});
console.log(`top-buys: all ${n} checks passed`);
