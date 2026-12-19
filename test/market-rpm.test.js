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
