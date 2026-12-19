const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const ctx = vm.createContext({cleanLabel:s=>s});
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
