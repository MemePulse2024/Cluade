// Whale trade feed (js/17-whales.js): merging trades split across pools. Run: node test/whale-feed.test.js
const assert = require('node:assert/strict');
global.localStorage = { getItem: () => null, setItem: () => {} };
const { wfMerge } = require('../js/17-whales.js');
const T = '0xtok';
const sw = [
  { id: '0xa-1', timestamp: '100', amountUSD: '7000', amount0In: '0', amount0Out: '1000', amount1In: '5', amount1Out: '0', from: '0xW', transaction: { id: '0xA' }, pair: { token0: { id: T } } },
  { id: '0xa-2', timestamp: '100', amountUSD: '5000', amount0In: '3', amount0Out: '0', amount1In: '0', amount1Out: '700', from: '0xW', transaction: { id: '0xA' }, pair: { token0: { id: '0xpls' } } },
  { id: '0xb-1', timestamp: '200', amountUSD: '20000', amount0In: '4000', amount0Out: '0', amount1In: '0', amount1Out: '9', from: '0xV', transaction: { id: '0xB' }, pair: { token0: { id: T } } },
];
const m = wfMerge(sw, T);
assert.equal(m.length, 2, 'one trade routed through two pools counts once');
assert.deepEqual([m[0].side, m[0].usd, m[0].who], ['sell', 20000, '0xv'], 'newest first, sell from the token\'s side');
assert.deepEqual([m[1].side, m[1].usd, m[1].amt], ['buy', 12000, 1700], 'split buy adds up its parts');
const arb = wfMerge([
  { id: '0xc-1', timestamp: '300', amountUSD: '36000', amount0In: '28', amount0Out: '0', amount1In: '0', amount1Out: '9', from: '0xBot', transaction: { id: '0xC' }, pair: { token0: { id: T } } },
  { id: '0xc-2', timestamp: '300', amountUSD: '31000', amount0In: '0', amount0Out: '28', amount1In: '9', amount1Out: '0', from: '0xBot', transaction: { id: '0xC' }, pair: { token0: { id: T } } },
  ...sw], T);
assert.equal(arb.length, 2, 'a transaction that buys AND sells the token (arbitrage bot) is left out');
assert.equal(arb.bots, 1, '…and counted, so the page can say so');
console.log('whale-feed: all checks passed');
