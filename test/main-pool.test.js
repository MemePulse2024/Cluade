// Which exchange a token's price and chart come from, and selling through another token. Run: node test/main-pool.test.js
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm'), liq = require('../js/02c-pool-liquidity.js'), S = require('../js/11c-sell-check.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), A = (c) => '0x' + c.repeat(40), PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', TOK = A('7'), MID = A('9');
const market = read('03-market-data.js'), saved = [], shown = [];
const state = { selectedAddress: TOK, marketByAddr: {}, orderflowByAddr: {}, poolPins: {}, candleCache: {} }, answers = {};
const ctx = vm.createContext({ ...liq, ...require('../js/06b-other-dexes.js'), state, console, Date, Promise, setTimeout, KNOWN_PRIMARY_POOLS: { [A('5')]: A('6') }, TF_CFG: { '15m': 1, '1D': 1 }, histKey: (a, t) => a + '_' + t, pairMemo: new Map(),
  savePoolPins() { saved.push({ ...state.poolPins }); }, loadAndRenderSelectedChart() { shown.push(1); }, renderOrderflowBar() {}, fetchPoolSwapsForSelected() {}, wfPools: async () => ({}), fetchWithTimeout: async (u) => ({ ok: true, json: async () => ({ pairs: answers[u.split('/').pop()] || [] }) }) });
vm.runInContext(market.slice(market.indexOf('const MAIN_TIMES'), market.indexOf('// Chain-specific endpoint')) + '; Object.assign(this, { lastPairs, viaTok, mainElsewhere });', ctx);
// base/quote amounts at $0.01 a token and $0.00001 a PLS
const pool = (id, dexId, base, quote, usd, o = {}) => { const other = base === TOK ? quote : base, pu = base === PLS ? 0.00001 : base === MID ? 0.02 : 0.01, q = quote === PLS ? 0.00001 : quote === MID ? 0.02 : 0.01;
  return { chainId: 'pulsechain', dexId, pairAddress: id, other, baseToken: { address: base }, quoteToken: { address: quote }, priceUsd: String(pu), priceNative: String(pu / q), liquidity: { usd, base: usd / 2 / pu, quote: usd / 2 / q }, volume: { h24: 900 }, txns: { h24: { buys: 6, sells: 4 } }, priceChange: { h24: 5 }, ...o }; };
const pick = (...p) => ctx.pickDexStats(TOK, p), px = (usd, o) => pool(A('a'), 'pulsex', TOK, PLS, usd, o), nine = (usd, o) => pool(A('b'), '9mm', TOK, PLS, usd, o);
let r = pick(px(13, { priceUsd: '0.011' }), nine(19000)); assert.deepEqual([r.market.pairAddress, r.market.mainDex, r.market.priceUsd], [A('b'), '9mm', 0.01], '$13 on PulseX, $19K on 9mm: 9mm sets the price');
assert.equal(ctx.pickDexStats(TOK, [px(13), nine(19000)]).orderflow.byDex.length, 2, 'PulseX is still counted');
r = pick(px(10000), nine(25000)); assert.equal(r.market.mainDex, 'PulseX', 'less than 3 times as much: PulseX');
assert.equal(pick(px(13), nine(900)).market.mainDex, 'PulseX', 'too little to matter'); assert.equal(pick(px(13), nine(19000, { txns: { h24: { buys: 1, sells: 1 } } })).market.mainDex, 'PulseX', 'nobody trades there');
assert.equal(pick(px(13), pool(A('b'), '9mm', TOK, A('8'), 9e9)).market.mainDex, 'PulseX', "billions of a made-up token don't count"); assert.equal(pick(nine(500)).market.mainDex, '9mm', 'only there: that one');
// named second in that pool: price worked out, and the 24h change only from a pool with real money in it
r = pick(px(13, { priceChange: { h24: 400 } }), pool(A('b'), '9mm', PLS, TOK, 19000)); assert.ok(Math.abs(r.market.priceUsd - 0.01) < 1e-9); assert.equal(r.market.change24h, null, "a $13 pool's change means nothing");
assert.equal(pick(px(4000, { priceChange: { h24: 7 } }), pool(A('b'), '9mm', PLS, TOK, 19000)).market.change24h, 7);
(async () => {
  // it trades against another token (DEX against PCOCK): worth what that one can be sold for, two pipes in a row
  const main = pool(A('c'), 'liberty-swap', TOK, MID, 100000), list = [px(3000), main, pool(A('d'), 'liberty-swap', TOK, A('8'), 5e6, { volume: { h24: 0 } })];
  assert.deepEqual([...ctx.viaNeeded(TOK, list)], [MID], 'only one that is really traded is looked up'); r = pick(...list); assert.equal(r.orderflow.totalLiq, 3000); state.marketByAddr[TOK] = r.market; state.orderflowByAddr[TOK] = r.orderflow; ctx.lastPairs[TOK] = list;
  state.poolPins[TOK] = A('a'); state.candleCache[TOK + '_15m'] = { bars: [1] }; assert.equal(ctx.followMain(TOK), false, 'not yet known: the chart stays');
  answers[MID] = [{ ...pool(A('e'), 'pulsex', MID, PLS, 300000) }, { ...pool(A('f'), 'pulsex', MID, A('8'), 9e9) }, { ...pool(A('1'), 'pulsex', MID, liq.PDAI, 80000) }]; await ctx.loadVia(TOK);
  assert.equal(ctx.viaTok[MID].out, 300000, 'counted by its pools against well-known coins only, never through pDAI twice'); assert.equal(Math.round(state.marketByAddr[TOK].liquidityUsd), 3000 + 75000); assert.equal(state.marketByAddr[TOK].mainDex, 'Liberty'); assert.equal(ctx.mainElsewhere(TOK), 'Liberty');
  assert.equal(state.poolPins[TOK], A('c'), 'the chart moves to the real main pool'); assert.equal(Object.keys(state.candleCache).length, 0, "and doesn't mix the two pools' candles"); assert.equal(shown.length, 1); assert.equal(ctx.followMain(TOK), false, 'once');
  // never for the tokens with a fixed pool, nor from one PulseX pool to another
  const go = (low, pin, to, pairs) => { state.poolPins[low] = pin; state.marketByAddr[low] = { pairAddress: to }; ctx.lastPairs[low] = pairs; return ctx.followMain(low); };
  assert.equal(go(A('5'), A('a'), A('b'), [px(13), nine(19000)]), false); assert.equal(go(TOK, A('a'), A('4'), [px(13), pool(A('4'), 'pulsex', TOK, PLS, 19000)]), false); assert.equal(go(TOK, A('a'), A('b'), [px(13), nine(19000)]), true);
  assert.equal(go(TOK, A('3'), A('b'), [px(13), nine(19000)]), false, "the chart's pool isn't in today's list: leave it");

  // the Selling check's routes on Liberty and 9mm
  Object.assign(global, liq); const v3 = (id, dex, b, q, usd, o) => pool(id, dex, b, q, usd, { labels: ['v3'], ...o });
  const routes = S.scV3Routes(TOK, [v3(A('c'), 'liberty-swap', TOK, MID, 100000), v3(A('b'), '9mm', PLS, TOK, 5000), v3(A('1'), '9mm', TOK, PLS, 4000, { labels: ['V2'] }), v3(A('2'), '9mm', TOK, MID, 3000), v3(A('3'), '9inch', TOK, PLS, 9000), v3(A('4'), '9mm', TOK, PLS, 100)],
    { [MID]: [pool(A('e'), 'pulsex', MID, PLS, 300000), v3(A('f'), 'liberty-swap', PLS, MID, 160000)] }, [PLS]);
  assert.deepEqual(routes, [{ dex: 'liberty-swap', pools: [A('c'), A('f')], tokens: [TOK, MID, PLS] }, { dex: '9mm', pools: [A('b')], tokens: [TOK, PLS] }, { dex: '9mm', pools: [A('2')], tokens: [TOK, MID, PLS], step: 2500 }], 'V2, unknown exchanges and dust are left out; a pool missing from the lists is asked for');
  const DAI = '0xefd766ccb38eaf1dfd701853bfce31359239f305', step = S.scV3Routes(TOK, [v3(A('b'), '9mm', TOK, DAI, 5000)], {}, [PLS]);
  assert.deepEqual(step, [{ dex: '9mm', pools: [A('b')], tokens: [TOK, DAI, PLS], step: 2500 }], 'through DAI on the same exchange'); assert.equal(S.scV3Routes(TOK, [v3(A('b'), '9mm', TOK, DAI, 5000)], {}, [PLS, DAI])[0].tokens.length, 2);
  // ordinary pools: PulseX always asked the usual ways, 9inch only where it has a pool, dust ignored
  const v2 = S.scV2Routes(TOK, [px(3000), pool(A('c'), 'pulsex', TOK, MID, 9000), pool(A('d'), '9inch', TOK, DAI, 800, { labels: ['v2'] }), pool(A('e'), '9mm', TOK, PLS, 90, { labels: ['V2'] }), v3(A('f'), '9mm', TOK, PLS, 9000)], [PLS], [DAI]);
  assert.deepEqual(v2.map((r) => [r.dex, r.tokens.slice(1)]), [...['pulsex', 'pulsex'].flatMap((d) => [[d, [PLS]], [d, [DAI, PLS]], [d, [MID, PLS]]]), ['9inch', [DAI, PLS]]]);
  assert.ok(Math.abs(v2[1].keep - 0.9971 ** 2) < 1e-12); const last = (r, b) => S.scRouteCall(r, 5n, b).params[0].data.slice(-40); assert.equal(last(v2[2]), PLS.slice(2)); assert.equal(last(v2[2], true), TOK.slice(2), 'buying is the same way backwards');
  const enc = S.scEncodeV3(5n, [TOK, MID, PLS], [2500, 10000]), w = enc.slice(10).match(/.{1,64}/g);
  assert.equal(enc.slice(0, 10), '0xcdca1753'); assert.deepEqual([w[0], w[1], w[2]].map((x) => parseInt(x, 16)), [64, 5, 66]); assert.equal(w.slice(3).join('').slice(0, 132), TOK.slice(2) + '0009c4' + MID.slice(2) + '002710' + PLS.slice(2)); assert.ok(w.every((x) => x.length === 64));
  const lose = S.scSummarise([{ usd: 10, got: 9.9 }, { usd: 100, got: 99 }, { usd: 1000, got: 900 }, { usd: 10000, got: 0 }], 0.01); assert.ok(Math.abs(lose[0].loss - 0.01) < 1e-9, "that exchange's own fee"); assert.equal(lose[2].loss, 1);
  console.log('main-pool: which exchange, moving the chart, selling through another token, Liberty and 9mm quotes OK');
})().catch((e) => { console.error(e); process.exit(1); });
