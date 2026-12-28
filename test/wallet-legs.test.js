const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const ctx = vm.createContext({cleanLabel:s=>s, PLS_NATIVE:'0xa1077a294dde1b09bb078844df40758a5d0f9a27', STABLE_TOKENS_SET:new Set(['usdc'])});
vm.runInContext(fs.readFileSync(require.resolve('../js/12-wallet.js'),'utf8'),ctx);
function leg(id,a,b,n,m) {
  return {id:'tx-0',transaction:{id:'tx'},pair:{id,token0:{id:a},token1:{id:b}},
    timestamp:1,amount0In:n,amount1Out:m,amount0Out:0,amount1In:0};
}
const v1 = leg('pool1','a','pls',10,100), v2 = leg('pool2','pls','b',100,20);
const legs = ctx.uniqueWalletLegs([v1,v1,v2]);
assert.equal(legs.length,2);
assert.notEqual(legs[0].id,legs[1].id);
const [trade] = ctx.mergeWalletTrades(legs,true);
assert.equal(trade.sellTok,'a'); assert.equal(trade.buyTok,'b'); assert.equal(trade.buyAmt,20);
console.log('Cross-version swap ID and overlapping page checks passed');

// Dollar value of a trade (PUL-80 review): split trades are worth the sum of their pieces, not the largest piece.
const W = '0xa1077a294dde1b09bb078844df40758a5d0f9a27';
const L = (tx, pool, t0, t1, in0, out1, usd) => ({ id: tx + '-' + pool, transaction: { id: tx }, pair: { id: pool, token0: { id: t0, symbol: t0 }, token1: { id: t1, symbol: t1 } }, timestamp: 1000, amount0In: in0, amount0Out: 0, amount1In: 0, amount1Out: out1, amountUSD: usd });
// a sale of TOK for PLS split across three pools side by side: 1,000 + 1,500 + 1,322 = 3,822 (a real 19 Dec shape)
const split = [L('s', 'p1', 'tok', W, 10, 2e8, 1000), L('s', 'p2', 'tok', W, 15, 3e8, 1500), L('s', 'p3', 'tok', W, 13, 2.644e8, 1322)];
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b);
near(ctx.mergeWalletTrades(split, false, () => 0)[0].usd, 3822);                 // no PLS price: sum of the pieces
near(ctx.mergeWalletTrades(split, false, () => 5e-6)[0].usd, 7.644e8 * 5e-6);   // PLS price known: from the PLS received
// a chain of hops (TOK -> PLS -> X): every hop carries the full value, so only the first hop counts
const chain = [L('c', 'p1', 'tok', W, 10, 2e8, 1000), L('c', 'p2', W, 'x', 2e8, 50, 990)];
near(ctx.mergeWalletTrades(chain, false, () => 0)[0].usd, 1000);
// a stablecoin side is exact
const st = [L('u', 'p1', 'usdc', 'x', 250, 9, 999)];
near(ctx.mergeWalletTrades(st, false, () => 0)[0].usd, 250);
// the exchange's own dollar figure can be nonsense: a first hop against PLS is worth its PLS, and a missing PLS price is flagged, not hidden
const junk = [L('j', 'p1', 'fake', W, 10, 1e6, 5772), L('j', 'p2', W, 'x', 1e6, 50, 5)];
near(ctx.mergeWalletTrades(junk, false, () => 5e-6)[0].usd, 5); assert.equal(ctx.mergeWalletTrades(junk, false, () => 5e-6)[0].noPx, undefined);
{ const at = (time) => ctx.mergeWalletTrades(junk.map((l) => ({ ...l, timestamp: time })), false, () => 0)[0];
  assert.equal(at(1684195200).noPx, true); assert.equal(at(1684195200).early, undefined);
  assert.equal(at(1684195199).early, true, 'before PLS had any recorded price: left out, not "still loading" for good'); assert.equal(at(1684195199).noPx, undefined); } assert.equal(ctx.mergeWalletTrades(st, false, () => 0)[0].noPx, undefined);
console.log('Split-trade dollar values checked');
