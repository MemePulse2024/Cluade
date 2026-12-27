// Trades on 9mm, Liberty Swap and the rest, read from the chain (js/06b-other-dexes.js). Run: node test/other-dexes.test.js
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm'), liq = require('../js/02c-pool-liquidity.js');
Object.assign(global, liq, { cleanLabel: (x) => x });
const { chainPools, chainPieces, dexName, SWAP_V2, SWAP_V3, SWAP_V3_CAKE } = require('../js/06b-other-dexes.js'), { tapeRows } = require('../js/06-orderflow.js');
const A = (c) => '0x' + c.repeat(40), PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', TOK = A('7');
const pair = (id, base, quote, o = {}) => ({ chainId: 'pulsechain', dexId: '9mm', pairAddress: id, baseToken: { address: base }, quoteToken: { address: quote }, priceUsd: '0.02', priceNative: '1000', liquidity: { usd: 5000 }, txns: { h24: { buys: 6, sells: 4 } }, ...o });
let pools = chainPools(TOK, [pair(A('B'), TOK, PLS), pair(A('c'), HEX, TOK, { dexId: 'liberty-swap', priceUsd: '0.0012', priceNative: '0.06' }), pair(A('d'), TOK, A('9')), pair(A('e'), TOK, PLS), pair(A('b'), TOK, PLS), pair(A('f'), PLS, HEX),
  pair(A('1'), TOK, PLS, { txns: { h24: { buys: 0, sells: 0 } } }), pair(A('2'), TOK, PLS, { liquidity: { usd: 3 } }), pair('0x' + 'a'.repeat(64), TOK, PLS), pair(A('3'), TOK, PLS, { chainId: 'base' })], [A('e')]);
assert.deepEqual(pools.map((p) => p.id), [A('b'), A('c'), A('d')], 'not twice, not already read from PulseX, not dead, not another chain');
assert.ok(pools[0].first && Math.abs(pools[0].qUsd - 0.00002) < 1e-12, "PLS's price worked out from the pool"); assert.ok(!pools[1].first && pools[1].qUsd === 0.0012 && pools[1].qDec === 8, 'HEX: 8 decimals'); assert.equal(pools[2].qUsd, 0, "a little-known token's price is never believed");
assert.equal(dexName('liberty-swap'), 'Liberty'); assert.equal(dexName('0xabc'), 'Unnamed');
const E18 = 10n ** 18n, w = (v) => BigInt.asUintN(256, BigInt(v)).toString(16).padStart(64, '0'), data = (...v) => '0x' + v.map(w).join(''), tx = (c) => '0x' + c.repeat(64);
const log = (pool, topic, d, t, i = 0, o = {}) => ({ address: pool, topics: [topic], data: d, transactionHash: t, logIndex: '0x' + i.toString(16), blockNumber: '0x64', ...o });
const opt = { px: 0.02, dec: 18, timeOf: (b) => 1000 + b * 10 }, P = (l) => chainPieces(l, pools, opt);
let r = P([log(A('b'), SWAP_V2, data(0, 50000n * E18, 49n * E18, 0), tx('a'))])[0]; assert.deepEqual([r.side, r.amt, +r.usd.toFixed(6), r.t, r.ex, r.est], ['buy', 49, 1, 2000, '9mm', false], 'V2: 50,000 PLS in, 49 tokens out');
r = P([log(A('b'), SWAP_V3_CAKE, data(100n * E18, -100000n * E18, 1, 1, 1, 0, 0), tx('a'))])[0]; assert.deepEqual([r.side, r.amt, +r.usd.toFixed(6)], ['sell', 100, 2], 'V3: tokens into the pool = sold');
r = P([log(A('c'), SWAP_V3, data(5000n * 10n ** 8n, -300n * E18, 1, 1, 1), tx('a'), 0, { blockTimestamp: '0x7d1' })])[0]; assert.deepEqual([r.side, r.amt, +r.usd.toFixed(6), r.t], ['buy', 300, 6, 2001], 'token second, HEX decimals, exact time when given');
r = P([log(A('d'), SWAP_V2, data(1000n * E18, 0, 0, 1), tx('a'))])[0]; assert.deepEqual([r.side, r.usd, r.est], ['sell', 20, true], "against a little-known token: this token's own price");
assert.equal(P([log(A('b'), tx('0'), data(1, 1), tx('a')), log(A('4'), SWAP_V2, data(1, 0, 0, 1), tx('a')), log(A('b'), SWAP_V2, '0x', tx('a')), log(A('b'), SWAP_V2, data(0, 1, 1, 0), tx('a'), 0, { removed: true })]).length, 0, 'other records, other pools, empty and undone ones'); assert.deepEqual(P(null), []);
// joined with PulseX: bought there and sold here in one transaction = a bot
const whales = fs.readFileSync(path.join(__dirname, '../js/17-whales.js'), 'utf8'); vm.runInThisContext(whales.slice(whales.indexOf('function wfPieceFromSwap'), whales.indexOf('function wfMerge')));
const sold = P([log(A('b'), SWAP_V2, data(100n * E18, 0, 0, 100000n * E18), tx('a'))]), px = (t, side) => ({ id: 'p' + t, tx: t, side, usd: 2, amt: 100, t: 2000, who: A('1') });
r = tapeRows([px(tx('a'), 'buy'), ...sold], 0.02); assert.equal(r.length, 0); assert.equal(r.bots, 1);
r = tapeRows([px(tx('a'), 'sell'), ...sold], 0.02); assert.deepEqual([r.length, r[0].volumeUsd, r[0].ex, r[0].who], [1, 4, '2 exchanges', A('1')], 'one sale over two exchanges is one row');
assert.equal(tapeRows(sold, 0.02)[0].ex, '9mm'); assert.equal(tapeRows([px(tx('b'), 'buy')], 0.02)[0].ex, '');
const check = fs.readFileSync(path.join(__dirname, '../js/11b-contract-check.js'), 'utf8'), line = new Function('formatCompactUsd', check.slice(check.indexOf('function liqLine('), check.indexOf('// The main pool is paired with pDAI')) + '; return liqLine;')((v) => '$' + v);
assert.equal(line(161, { totalLiq: 441, top: { dex: 'Liberty' } }), 'Liquidity $441, $161 of it in the biggest pool (Liberty)'); assert.equal(line(100, { totalLiq: 101 }), 'Liquidity $100'); assert.equal(line(100), 'Liquidity $100');
// the names of the exchanges the whale list couldn't read are said; the volume check is given Liberty's trades in PulseX's shape
const { volumeMix } = require('../js/15c-volume-check.js'), vc = fs.readFileSync(path.join(__dirname, '../js/15c-volume-check.js'), 'utf8');
(async () => {
  const made = { mainElsewhere: () => 'Liberty', chainSendersAll: async (rows) => rows.forEach((p) => { p.who = A(p.tx.slice(-1)); }), dxTrades: async () => [{ id: '1', tx: 'a1', t: 5, side: 'sell', amt: 10, ex: 'Liberty' }, { id: '2', tx: 'a2', t: 9, side: 'buy', amt: 30, ex: 'Liberty' }, { id: '3', tx: 'a3', t: 7, side: 'buy', amt: 99, ex: '9mm' }] };
  const away = new Function(...Object.keys(made), vc.slice(vc.indexOf('async function volumeAway'), vc.indexOf('async function volumeText')) + 'return volumeAway;')(...Object.values(made)), rows = await away(TOK, 0, 200);
  assert.deepEqual(rows.map((x) => [x.timestamp, x.amount0In, x.amount0Out]), [[9, 0, 30], [5, 10, 0]], 'its main exchange only, newest first'); assert.deepEqual(volumeMix(rows, 0), { count: 2, wallets: 2, top: 1, round: 0, both: 0 });
})().catch((e) => { console.error(e); process.exitCode = 1; });
// PLSX has 17 pools elsewhere and the chain service refuses more than 10 in one question: every pool is still asked for, once
(async () => {
  const src = fs.readFileSync(path.join(__dirname, '../js/06b-other-dexes.js'), 'utf8'), asked = [], ids = Array.from({ length: 17 }, (_, i) => 'p' + i);
  const env = { lastPairs: { t: [] }, fetchDexPairsForToken: async () => [], chainNow: async () => 1e6, loadExtraPools: async () => {}, withExtraPools: () => [], chainPools: () => ids.map((id) => ({ id, tx24: 5 })), chainDecOf: async () => 18, chainClock: { block: 1e6, time: 0 }, chainDec: { t: 18 }, getLivePriceUsd: () => 1,
    btxLogs: async (x) => { asked.push(x); return x; }, SWAP_V2, SWAP_V3, SWAP_V3_CAKE: '', chainPieces: (logs) => logs.map((id) => ({ id, t: Date.now(), usd: 1 })) };
  const run = new Function(...Object.keys(env), src.slice(src.indexOf('const DX_MOST'), src.indexOf('// ---------- money put into')) + 'return dxTrades;')(...Object.values(env));
  assert.deepEqual((await run('t', Date.now() / 1000 - 86400)).map((x) => x.id), ids); assert.deepEqual(asked.map((x) => x.length), [10, 7]);
})().catch((e) => { console.error(e); process.exitCode = 1; });
console.log('other-dexes: pools, V2 and V3 records, values, bots across exchanges OK');
