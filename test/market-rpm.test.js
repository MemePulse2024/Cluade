const assert = require('node:assert/strict');
const {marketRpm} = require('../js/15b-market-rpm.js');
const rate = (b,trades,k,count=6) => marketRpm(Array(count).fill([
  {date:0,reserve0:100,reserve1:100,dailyTxns:100},
  {date:86400,reserve0:200*k,reserve1:50*k,dailyTxns:trades}
]),{b,n:6},86400);
assert.equal(rate(.5,100,1).score,50);
assert.equal(rate(.5,100,1).flow,0);
assert.equal(rate(1,200,1.1).label,'Redline');
assert.equal(rate(0,30,.9).label,'Idle');
assert.equal(rate(1,200,1.1,2),null);
assert.equal(rate(.5,100,0),null);
assert.equal(marketRpm([],null,1),null);
console.log('RPM checks passed');
