const assert = require('node:assert/strict');
const {rpAlign,rpStepBoth,rpAlternatives,rpNew,rpRunAll,rpStats} = require('../js/08b-backtest-machine.js');
const bars = Array.from({length:400}, (_, i) => {
  const open = 100 + Math.sin(i/8)*10, close = 100 + Math.sin((i+1)/8)*10;
  return {time:1700000000+i*3600,open,close,high:open+2,low:open-2};
});
const cfg = {startBal:1000,unit:'usd'};
const a = rpNew(bars,{...cfg,strat:'ema',startIdx:40});
const b = rpNew(bars,{...cfg,strat:'rsi',startIdx:90});
const duo = rpAlign(a,b);
assert.equal(duo[0].start,90);
assert.equal(duo[1].start,90);
for(let i=90;i<bars.length;i++){
  rpStepBoth(...duo);
  for(const sim of duo) {
    assert.equal(sim.i,i);
    assert.equal(sim.equity.length,i-89);
  }
}
for(const sim of duo){
  const solo = rpRunAll(rpNew(bars,{...cfg,strat:sim.cfg.strat,startIdx:90}));
  assert.deepEqual(sim.equity,solo.equity);
  assert.deepEqual(rpStats(sim),rpStats(solo));
}
assert.equal(rpStats(duo[0]).bh,rpStats(duo[1]).bh);
assert.throws(()=>rpAlign(a,rpNew(bars.slice(),b.cfg)),/same candles/);
assert.throws(()=>rpAlign(a,rpNew(bars,{...b.cfg,startBal:2000})),/same candles/);
const choices = (tf,q,sym) => rpAlternatives({tf,q,strat:'ema'},sym);
for(const key of ['ema','manual','tscore','pair']) assert(!choices('1h','pls','HEX').includes(key));
assert(choices('1D','pls','HEX').includes('pair'));
assert(!choices('1D','usd','HEX').includes('pair'));
assert(!choices('1D','pls','PLSX').includes('pair'));
console.log('Comparison matches standalone accounts and respects strategy limits.');
