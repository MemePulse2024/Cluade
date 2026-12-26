// Pools DexScreener's 30-pool list leaves out, and the live trade list that reads them all. Run: node test/missing-pools.test.js
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm'), liq = require('../js/02c-pool-liquidity.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), A = (c) => '0x' + c.repeat(40);
const market = read('03-market-data.js'), whales = read('17-whales.js'), PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', TOK = A('7');
const pair = (id, base, quote, usd, dexId = 'pulsex', o = {}) => ({ chainId: 'pulsechain', dexId, labels: ['v2'], pairAddress: id, baseToken: { address: base }, quoteToken: { address: quote }, priceUsd: '1', priceNative: '1', liquidity: { usd, base: usd / 2, quote: usd / 2 }, volume: { h24: 10 }, txns: { h24: { buys: 3, sells: 1 } }, priceChange: { h24: 5 }, ...o });
(async () => {
  const calls = [], answers = {}, state = { selectedAddress: TOK, marketByAddr: {}, orderflowByAddr: {} }; let reads = 0, down = false;
  const ctx = vm.createContext({ ...liq, ...require('../js/06b-other-dexes.js'), state, console, Date, Promise, setTimeout, renderOrderflowBar() {}, fetchPoolSwapsForSelected() { reads++; }, wfPools: async () => ({ v1: [A('c'), A('d')], v2: [A('a')] }),
    fetchWithTimeout: async (u) => { calls.push(u); if (down) throw new Error('down'); return { ok: true, json: async () => ({ pairs: /search/.test(u) ? answers.search : answers.byAddress }) }; } });
  vm.runInContext(market.slice(market.indexOf('function pickDexStats'), market.indexOf('// Chain-specific endpoint')) + '; this.lastPairs = lastPairs; this.extraPools = extraPools;', ctx);
  // the token is named first in the listed pool, second in the missing ones
  const listed = [pair(A('a'), TOK, PLS, 100000)], big = pair(A('b'), PLS, TOK, 160000), junk = pair(A('e'), A('9'), TOK, 9e6), dust = pair(A('f'), PLS, TOK, 100), elsewhere = pair(A('8'), PLS, TOK, 50000, 'liberty-swap');
  answers.search = [big, junk, dust, elsewhere, listed[0]]; answers.byAddress = [pair(A('c'), HEX, TOK, 40000), pair(A('d'), A('9'), TOK, 1e9)];
  const before = ctx.pickDexStats(TOK, listed); state.marketByAddr[TOK] = before.market; state.orderflowByAddr[TOK] = before.orderflow; ctx.lastPairs[TOK] = listed;
  await ctx.loadExtraPools(TOK); let of = state.orderflowByAddr[TOK];
  assert.deepEqual([...of.allPools.map((p) => p.pairAddress)], [A('b'), A('a'), A('c')], 'the missing pools are in, junk and dust are not');
  assert.equal(of.totalLiq, 350000); assert.deepEqual(JSON.parse(JSON.stringify([of.byDex, of.top])), [[{ name: 'PulseX', liq: 300000, pools: 3 }, { name: 'Liberty', liq: 50000, pools: 1 }], { liq: 160000, dex: 'PulseX' }], 'every exchange counts, split by name'); assert.equal(of.buys24, 3 + 1 + 1 + 1, 'a buy of the first token is a sell of the second');
  assert.equal(state.marketByAddr[TOK].pairAddress, A('a'), "the chart's pool never changes under someone"); assert.equal(state.marketByAddr[TOK].priceUsd, before.market.priceUsd); assert.equal(state.marketByAddr[TOK].liquidityUsd, 350000); assert.equal(reads, 2);
  assert.ok(calls[1].includes('pairs/pulsechain/' + A('c') + ',' + A('d')) && !calls[1].includes(A('a')), 'only pools not known yet are asked about');
  await ctx.loadExtraPools(TOK); assert.equal(calls.length, 2, 'not again straight away');
  await ctx.loadExtraPools(TOK, Date.now() + 60e3); assert.equal(calls.length, 3); assert.ok(calls[2].includes('pairs/pulsechain/' + A('b')), 'a refresh is one request');
  assert.equal(ctx.withExtraPools(TOK, listed, Date.now() + 16 * 60e3).length, 1, 'old ones are dropped');
  down = true; await ctx.loadExtraPools(A('6')); assert.equal(ctx.withExtraPools(A('6'), listed).length, 1, 'both sources down: the list as it is');
  assert.equal(ctx.pickDexStats(TOK, [{ ...big, extra: true }]), null, 'never priced from an extra pool');
  // HEX against a little-known token isn't somewhere to sell HEX
  assert.equal(ctx.extraPairs(HEX, [pair(A('1'), A('9'), HEX, 300000), pair(A('2'), PLS, HEX, 300000)], []).length, 1);

  // the trade list
  Object.assign(global, { isAddr: (a) => /^0x[0-9a-f]{40}$/.test(a) }); vm.runInThisContext(whales.slice(whales.indexOf('function wfPieceFromSwap'), whales.indexOf('function wfMerge')));
  const { tapeRows, readTape } = require('../js/06-orderflow.js'), P = (tx, side, usd, amt, t = 1) => ({ id: tx + side + usd, tx, side, usd, amt, t, who: A('1') });
  let rows = tapeRows([P('a', 'buy', 60, 60), P('a', 'buy', 40, 40), P('b', 'buy', 9, 9), P('b', 'sell', 9, 9), P('c', 'sell', 5, 5, 9)], 1);
  assert.deepEqual(rows.map((r) => [r.side, r.volumeUsd, r.priceUsd]), [['SELL', 5, 1], ['BUY', 100, 1]], 'split trades are one row, newest first'); assert.equal(rows.bots, 1);
  assert.equal(tapeRows([P('z', 'buy', 8196, 266)], 0.01315).length, 0, '26 Dec 2026: $8,196 for 266 PCOCK is a junk record'); assert.equal(tapeRows([P('z', 'buy', 8196, 266)]).length, 1, 'price unknown: nothing to judge by');
  const swap = (i, t) => ({ id: 's' + i, timestamp: String(t), amountUSD: '5', amount0In: '0', amount0Out: '5', amount1In: '1', amount1Out: '0', from: A('1'), transaction: { id: 't' + i }, pair: { token0: { id: TOK }, token1: { id: PLS } } });
  const pages = { v1: Array.from({ length: 100 }, (_, i) => swap(i, 1000 - i)), v2: [swap('x', 500)] };
  Object.assign(global, { sgState: { bad: new Set() }, sgUrls: () => ['v1', 'v2'], sgQuery: async (u) => (pages[u] ? { data: { swaps: pages[u] } } : { error: 'timeout' }) });
  let got = await readTape(TOK, [A('a')]); assert.equal(got.pieces.length, 101); assert.equal(got.from, 902, 'the last second of a full page may be cut in half'); assert.equal(got.pieces[0].side, 'buy');
  assert.equal((await readTape(TOK, [A('a')], { biggest: true, since: 1 })).from, 0); pages.v2 = null; assert.equal(await readTape(TOK, [A('a')]), null, 'half an answer would hide the other half of bot trades');
  console.log('missing-pools: extra pools, totals, refreshes, trade list and junk records OK');
})().catch((e) => { console.error(e); process.exit(1); });
