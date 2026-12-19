const assert = require('node:assert/strict');
const {marketRpm} = require('../js/15b-market-rpm.js');
// 7 earlier days at 100 trades (day -6 … day 0), then yesterday (day 1). Trades compare with the 7-day average.
const D = 86400;
const week = Array.from({length:7},(_,i) => ({date:(i-6)*D,reserve0:100,reserve1:100,dailyTxns:100}));
const rate = (b,trades,k,count=6) => marketRpm(Array(count).fill([...week,
  {date:D,reserve0:200*k,reserve1:50*k,dailyTxns:trades}
]),{b,n:6},D);
assert.equal(rate(.5,100,1).score,50);
assert.equal(rate(.5,100,1).flow,0);
assert.equal(rate(1,200,1.1).label,'Redline');
assert.equal(rate(0,30,.9).label,'Idle');
assert.equal(rate(1,200,1.1,2),null);
assert.equal(rate(.5,100,0),null);
assert.equal(marketRpm([],null,1),null);
// review 19 Dec: one quiet day before yesterday no longer swings the reading (old version compared with that day only)
const quiet = [...week.slice(0,6), {...week[6],dailyTxns:20}, {date:D,reserve0:100,reserve1:100,dailyTxns:100}];
assert.ok(Math.abs(marketRpm(Array(6).fill(quiet),{b:.5,n:6},D).activity - (100/((6*100+20)/7)-1)) < 1e-12);
// fewer than 3 earlier days: that pool doesn't count
assert.equal(marketRpm(Array(6).fill([week[6],{date:D,reserve0:100,reserve1:100,dailyTxns:100}]),{b:.5,n:6},D),null);
console.log('RPM checks passed');
const {exchangeRpm} = require('../js/15b-market-rpm.js');
const history = (rate,total,change) => Array.from({length:9},(_,i)=>({
  date:(i+1)*D,totalTransactions:String(10000+i*rate+(i===8?change:0)),
  totalLiquidityUSD:String(total+(i===8?100:0))
}));
const v1=history(100,1000,50),v2=history(300,4000,-100);
const read = rows=>exchangeRpm(rows,{n:5,b:.6},9*D);
const result=read([v1,v2]);
assert.equal(result.yesterday,350);
assert.equal(result.activity,350/400-1);
assert.equal(result.liquidity,5200);
assert.equal(result.flow,5200/5000-1);
assert.equal(read([v1]),null);
assert.equal(read([v1,v2.slice(1)]),null);
for(const broken of [{date:D},{totalTransactions:'0'},{totalLiquidityUSD:null},{totalTransactions:'NaN'}]){
  assert.equal(read([v1,[...v2.slice(0,8),{...v2[8],...broken}]]),null);
}
console.log('Exchange RPM totals and missing-day checks passed');
