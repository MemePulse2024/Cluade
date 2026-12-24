// Top buys: every piece of a transaction is netted, buys are valued by the PLS / stablecoins actually spent,
// arbitrage and token-for-token swaps are left out, and bot-like wallets are recognised.
const assert = require('assert');
global.PLS_NATIVE = '0xa1077a294dde1b09bb078844df40758a5d0f9a27';
global.STABLE_TOKENS_SET = new Set(['0xefd766ccb38eaf1dfd701853bfce31359239f305', '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07']);
global.cleanLabel = (v) => String(v || '');
const { tbTrades, tbFromTransfers, tbBotReason, tbWindow, tbFlow, tbStreaks, tbGrandPrix, tbScoreOf, tbBridgeDays } = require('../js/17a-whale-core.js');
const W = PLS_NATIVE, DAI = '0xefd766ccb38eaf1dfd701853bfce31359239f305', USDC = '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', PLSX = '0x95b303987a60c71504d99aa1b13b4da07b0790ab', HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', X = '0xdead';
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
ok('a sale for PLS is a sell; arbitrage and token-for-token swaps are neither', () => {
  const sell = sw('e', PLSX, W, 5e6, 0, 0, 1e8, { s0: 'PLSX' });
  const arb = [sw('f', W, PLSX, 1e8, 0, 0, 5e6), sw('f', PLSX, W, 5e6, 0, 0, 1.02e8)];
  const tokSwap = sw('g', HEX, X, 100, 0, 0, 9);
  const r = tbTrades([sell, ...arb, tokSwap], P);
  assert.strictEqual(r.length, 1); assert.strictEqual(r[0].side, 'sell'); assert.strictEqual(r[0].sym, 'PLSX'); assert.strictEqual(r[0].amt, 5e6); near(r[0].usd, 1000);
});
ok('a routed sale (token → PLSX → stablecoin) and selling PLS for stablecoins', () => {
  const r = tbTrades([sw('k', X, PLSX, 50, 0, 0, 2e6, { s0: 'XYZ' }), sw('k', PLSX, DAI, 2e6, 0, 0, 400)], P);
  assert.strictEqual(r[0].side, 'sell'); assert.strictEqual(r[0].sym, 'XYZ'); near(r[0].usd, 400);
  const p = tbTrades([sw('l', W, USDC, 3e8, 0, 0, 3000)], P);
  assert.strictEqual(p[0].side, 'sell'); assert.strictEqual(p[0].sym, 'PLS'); near(p[0].usd, 3000);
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
  const sold = tbFromTransfers(me, 0, [{ token: HEX, sym: 'HEX', amt: 9, from: me, to: '0xp' }, { token: USDC, amt: 500, from: '0xp', to: me }], P);
  assert.strictEqual(sold.side, 'sell'); near(sold.usd, 500);
  const forPls = tbFromTransfers(me, 0, [{ token: HEX, sym: 'HEX', amt: 9, from: me, to: '0xp' }], P, 4e7);
  assert.strictEqual(forPls.side, 'sell'); near(forPls.usd, 400);
  assert.strictEqual(tbFromTransfers(me, 0, [{ token: HEX, amt: 9, from: me, to: '0xp' }], P, 0), null);
  assert.strictEqual(tbFromTransfers(me, 1e8, [], 0), null);
  const pls = tbFromTransfers(me, 0, [{ token: USDC, amt: 3200, from: me, to: '0xr' }], P);
  assert.strictEqual(pls.sym, 'PLS'); assert.strictEqual(pls.amt, null); near(pls.usd, 3200);
});
ok('money flow per token: buys minus sells, biggest inflow first', () => {
  const f = tbFlow([{ token: 'a', sym: 'A', side: 'buy', usd: 500 }, { token: 'a', sym: 'A', side: 'sell', usd: 200 }, { token: 'b', sym: 'B', side: 'sell', usd: 900 }, { token: 'c', sym: 'C', side: 'buy', usd: 50 }]);
  assert.deepStrictEqual(f.map((r) => [r.sym, r.net]), [['A', 300], ['C', 50], ['B', -900]]);
});
ok('streaks: same wallet, same token, 3+ different days', () => {
  const b = (who, token, usd, t = 1) => ({ side: 'buy', who, token, sym: token.toUpperCase(), usd, t });
  const days = [{ day: 'today', trades: [b('w1', 'x', 100), b('w2', 'y', 900)] }, { day: 1, trades: [b('w1', 'x', 200), b('w1', 'x', 50)] }, { day: 2, trades: [b('w1', 'x', 300), b('w2', 'y', 900)] }, { day: 3, trades: [{ ...b('w2', 'y', 900), side: 'sell' }] }];
  const s2 = tbStreaks(days);
  assert.strictEqual(s2.length, 1); assert.strictEqual(s2[0].who, 'w1'); assert.strictEqual(s2[0].days, 3); assert.strictEqual(s2[0].usd, 650); assert.strictEqual(s2[0].best.usd, 300);
});
ok('Grand Prix: total bought per wallet over the week', () => {
  const g = tbGrandPrix([{ day: 1, trades: [{ side: 'buy', who: 'a', sym: 'X', usd: 100, t: 1 }, { side: 'buy', who: 'b', sym: 'Y', usd: 250, t: 1 }] }, { day: 2, trades: [{ side: 'buy', who: 'a', sym: 'Z', usd: 300, t: 2 }, { side: 'sell', who: 'b', sym: 'Y', usd: 999, t: 2 }] }]);
  assert.deepStrictEqual(g.map((r) => [r.who, r.usd, r.n]), [['a', 400, 2], ['b', 250, 1]]);
  assert.deepStrictEqual(g[0].toks, ['Z', 'X']); assert.strictEqual(g[0].bestDay, 2);
});
ok('scorecard: buys valued against today’s price', () => {
  const s3 = tbScoreOf([{ token: 'a', sym: 'A', amt: 100, usd: 100, t: 2 }, { token: 'b', sym: 'B', amt: 10, usd: 300, t: 1 }, { token: 'c', sym: 'C', amt: 1, usd: 5, t: 3 }], { a: 1.5, b: 15 });
  assert.strictEqual(s3.n, 2); assert.strictEqual(s3.up, 1); near(s3.ret, (150 + 150) / 400 - 1);
  assert.strictEqual(s3.best.sym, 'A'); assert.strictEqual(s3.worst.sym, 'B');
  assert.strictEqual(tbScoreOf([], {}), null);
});
ok('bridge: daily in / out and the last 24 hours', () => {
  const now = 86400 * 100 + 7200;
  const r = tbBridgeDays([{ t: now - 100, usd: 500, dir: 'in', sym: 'USDC' }, { t: now - 3600 * 5, usd: 200, dir: 'out', sym: 'WETH' }, { t: now - 86400 * 3, usd: 50, dir: 'in', sym: 'USDC' }], now);
  assert.strictEqual(r.days.length, 7); assert.strictEqual(r.days[6].in, 500); assert.strictEqual(r.days[5].out, 200); assert.strictEqual(r.days[3].in, 50);
  assert.deepStrictEqual(r.last, { in: 500, out: 200 }); assert.strictEqual(r.net, 300);
});
ok('auto-follow: the 5 biggest wallets either way, swapping out yesterday’s automatic picks only', () => {
  global.sgUrls = () => []; global.whales = { list: [] };
  const { tbAutoPicks, tbAutoMerge } = require('../js/17c-whale-board.js');
  const picks = tbAutoPicks([{ who: 'a', usd: 900, sym: 'X' }, { who: 'b', usd: 300, sym: 'Y' }, { who: 'a', usd: 100, sym: 'Z' }], [{ who: 'c', usd: 500, sym: 'PLS' }]);
  assert.deepStrictEqual(picks.map((p) => [p.who, p.side]), [['a', 'buy'], ['c', 'sell'], ['b', 'buy']]);
  const list = [{ addr: 'mine', label: 'My whale' }, { addr: 'old', label: 'Auto · bought Q', auto: true }, { addr: 'c', label: 'Auto · sold PLS', auto: true }, { addr: 'pinned', label: 'Kept', auto: false }];
  const out = tbAutoMerge(list, picks, 1);
  assert.deepStrictEqual(out.map((w) => w.addr), ['mine', 'c', 'pinned', 'a', 'b']);
  assert.strictEqual(out.find((w) => w.addr === 'a').label, 'Auto · bought X'); assert.strictEqual(out.find((w) => w.addr === 'a').auto, true);
  assert.strictEqual(tbAutoMerge(Array.from({ length: 25 }, (_, i) => ({ addr: 'm' + i })), picks).length, 25);
});
ok('the shared whale post fits a 280-character post, shows no wallet and only money going in for flow', () => {
  global.wfUsd = (v) => '$' + Math.round(v); const { tbPost } = require('../js/17c-whale-board.js');
  const rows = [1, 2, 3, 4].map((i) => ({ usd: 9e9 / i, sym: 'AVERYLONGTOKENNAMEINDEED', who: '0x' + 'a'.repeat(40) }));
  const post = tbPost(rows, 'buy', '24 hours to 23 Dec, 19:07', 'garage369.win');
  assert(post.length <= 280, post.length); assert(!post.includes('0x')); assert(post.includes('3. ') && !post.includes('4. ')); assert(post.includes('Not advice'));
  assert.strictEqual(tbPost([{ usd: -5, sym: 'PLS' }], 'flow', 'x', 'y'), ''); assert.strictEqual(tbPost([], 'buy', 'x', 'y'), '');
});
ok('HEX and eHEX are told apart by address, and a copy of a known name says so', () => {
  const { tbName } = require('../js/17a-whale-core.js');
  assert.strictEqual(tbName('0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', 'HEX'), 'HEX'); assert.strictEqual(tbName('0x57fde0a71132198bbec939b98976993d8d89d225', 'HEX'), 'eHEX');
  assert.strictEqual(tbName('0x' + '9'.repeat(40), 'HEX'), 'HEX (copy)'); assert.strictEqual(tbName('0x' + '9'.repeat(40), 'PCOCK'), 'PCOCK'); assert.strictEqual(tbName(W.toLowerCase(), 'WPLS'), 'PLS');
});
console.log(`top-buys: all ${n} checks passed`);
