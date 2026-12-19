const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const p = { id: 1, address: 'tok', quoteAddress: 'pls', entryPrice: 100, stopLoss: 90, tp1: 110, tp2: 120, fired: {} };
const w = { grade: 'C', tLow: 'tok', qLow: 'pls', entry: 95, until: Date.now()+60000 };
const state = { positions:[p], lineWatch:[w], tradeLog:[] };
const noop = () => {};
let missing = 'pls', spot = 85;
const c = vm.createContext({ state, priceAgeOk:a=>a!==missing, getPairSpotPrice:()=>spot, getMarketData:()=>({priceUsd:98}),
  showToast:noop, saveState:noop, drawChartPriceLines:noop, $:noop, formatPrice:String, getTokenMeta:()=>({symbol:'token'}), getQuoteDisplaySymbol:()=>'PLS' });
vm.runInContext(fs.readFileSync('js/14-positions-alerts.js','utf8'), c);
let alerts=0;
Object.assign(c,{renderPositions:noop, renderTrackRecord:noop, alertUser:()=>alerts++});
assert.equal(c.posPrice({...p,inUsd:true}),98);
for (missing of ['pls','tok']) {
  c.checkAlerts();
  assert.equal(alerts,0);
  assert.equal(c.closePosition(1),false);
  assert.equal(c.soldHalf(1),false);
  assert.equal(state.tradeLog.length,0);
  assert.equal(p.hi,undefined);
  assert.equal(p.tp1Done,undefined);
}
missing = '';
assert.equal(c.closePosition(1,'wallet',0,'tx'),false);
c.checkAlerts();
assert.equal(alerts,2);
assert.equal(state.lineWatch.length,0);
spot = 110;
assert.equal(c.soldHalf(1),true);
missing = 'tok';
assert.equal(c.closePosition(1,'wallet',80,'tx'),true);
assert.ok(Math.abs(state.tradeLog[0].pnlPct + 5)<1e-8);
console.log('Position quote guards and real wallet exit passed');
