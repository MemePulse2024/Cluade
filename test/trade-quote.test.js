const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const s = fs.readFileSync('js/07-watchlist.js','utf8');
let flashes=[], cancelled=0, motion=true, price=1, fresh=true;
const main = {animate: frames=>{flashes.push(frames[0].color);return {cancel(){cancelled++}};}};
const usd={}, change={dataset:{},set textContent(t){this.parts=[t]},append(node){this.parts.push(node.textContent)}};
const c=vm.createContext({
  $:id=>({'selected-spot-main':main,'selected-spot-usd':usd,'selected-change-24h':change}[id]),
  window:{matchMedia:()=>({matches:motion})}, document:{createElement:()=>({})},
  state:{chartInUsd:false},formatPrice:x=>x.toFixed(3),quoteFresh:m=>m.fresh,
  getPairSpotPrice:()=>price,getLivePriceUsd:()=>20,priceAgeOk:()=>fresh,
  displayChange24h:(_,q,dollars)=>dollars?{basis:'USD',pct:4.71}:{basis:'PLS',pct:-1.45}
});
vm.runInContext(s.slice(s.indexOf('function paintTradeSpot'),s.indexOf('function renderSelectedCoinDetail')),c);
const draw=(token='a',valid=true)=>c.renderTradeQuote(token,'pls','PLS',{priceUsd:20,fresh:valid});
draw();
assert.deepEqual(change.parts,['24h','+4.71% vs USD','−1.45% vs PLS']);
price=1.00001;draw();assert.equal(flashes.length,0);
price=2;draw();assert.equal(flashes.length,1);
price=1;draw('b');assert.equal(cancelled,1);assert.equal(flashes.length,1);
price=.8;draw('b');assert.equal(flashes.length,2);assert.notEqual(flashes[0],flashes[1]);
fresh=false;draw('b');assert.equal(main.textContent,'--');assert.match(usd.textContent,/waiting for the PLS price/);
assert.deepEqual(change.parts,['24h','+4.71% vs USD']);
fresh=true;price=3;draw('b');draw('b',false);price=4;draw('b');
c.state.chartInUsd=true;draw('b');assert.equal(main.textContent,'20.000 USD');assert.equal(usd.textContent,'');
motion=false;c.state.chartInUsd=false;draw();price=6;draw();assert.equal(flashes.length,2);
console.log('Trade quote units, stale feeds, price flashes and reduced motion passed');
