// "Live buys & sells": a bot that buys PLSX in a listed pool and sells it in one that isn't on the list is no buyer. On 1 Jan 2027, 7 of the 12
// newest rows were halves of such trades (checked against the chain's own transfer records). Run: node test/trade-legs.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const flow = fs.readFileSync(`${__dirname}/../js/06-orderflow.js`, 'utf8'), whales = fs.readFileSync(`${__dirname}/../js/17-whales.js`, 'utf8'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const TOK = '0x' + '9'.repeat(40), tx = (c) => '0x' + c.repeat(64), main = '0xmain', odd = '0xodd'; let down = false; const asked = [];
const ctx = vm.createContext({ sgUrls: () => ['https://g/pulsexv2'], sgState: { bad: new Set() }, sgUsable: () => true, getLivePriceUsd: () => 2, TAPE_PRIO: -0.5,
  sgQuery: async (url, q) => { asked.push(q); if (down) return { error: 'timeout' }; if (/pairs\(/.test(q)) return { data: { p0: [{ id: main }, { id: odd }], p1: [] } };
    return { data: { swaps: [{ id: `${tx('a')}-1`, timestamp: '100', amount0In: '50', amount0Out: '0', amount1In: '0', amount1Out: '9', from: '0xbot', transaction: { id: tx('a') }, pair: { token0: { id: TOK }, token1: { id: '0xwbtc' } } }] } }; } });
vm.runInContext(`${cut(whales, 'function wfPieceFromSwap', '// The exchange')}\n${cut(whales, 'function wfCombine', 'function wfMerge')}\n${cut(flow, 'const tapeLegs', 'async function fetchGeckoSwaps')}; this.load = loadLegs; this.add = withLegs; this.rows = tapeRows;`, ctx);
const piece = (c, side) => ({ id: c, tx: tx(c), side, usd: 100, amt: 50, t: 100, who: '0xw' }), list = [piece('a', 'buy'), piece('b', 'buy')];
(async () => {
  assert.equal(ctx.rows(list, 2).length, 2, 'without the other half both look like buys');
  down = true; await ctx.load(TOK, [main], list); assert.equal(ctx.rows(ctx.add(TOK, list), 2).length, 2, 'no answer: shown as before'); down = false;
  await ctx.load(TOK, [main], list); const r = ctx.rows(ctx.add(TOK, list), 2);
  assert.equal(r.length, 1); assert.equal(r[0].txHash, tx('b')); assert.equal(r[0].volumeUsd, 100); assert.equal(r.bots, 1, 'and it is counted in the line under the list');
  assert.match(asked.at(-1), /pair_in: \["0xodd"\]/, 'only the pools not read already'); const n = asked.length; await ctx.load(TOK, [main], list); assert.equal(asked.length, n, 'each trade is asked about once');
  assert.match(flow, /await loadLegs\(tLow, ids, \[\.\.\.got\.pieces\]/); assert.match(flow, /tapeRows\(withLegs\(tLow, pieces\)/, 'the biggest trades of the day too');
  console.log('trade-legs: half a bot trade is not a buy');
})().catch((e) => { console.error(e); process.exit(1); });
