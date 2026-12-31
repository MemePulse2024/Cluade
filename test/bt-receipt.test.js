// Backtest receipts must explain the fills without changing the simulated account.
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const M = require('../js/08b-backtest-machine.js');
const D = require('../js/08c-bt-data.js');
const screen = vm.createContext({ ...D });
vm.runInContext(fs.readFileSync(require.resolve('../js/08b-backtest-machine.js'), 'utf8') + '\nrp.data = {sym:"HEX"};this.ui=rp;', screen);
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-9, a+' vs '+b);
const bars = Array.from({length: 8}, (_,i) => ({time: 3600*(i+1),open:100,high:100,low:100,close:100}));
const pool = (x,y) => ({t0:0,n:8,tok:Array(8).fill(x),quo:Array(8).fill(y)});
const market = {...M.rpRoute('pls','usd'),res:pool(1000,10000),plsRes:pool(10000,100000)};
function trend(wants, trails, lows) {
  const ind = {grid:trails.map(trail=>({trail})), wants, ix:bars.map((_,i)=>i),
    A:bars.map(()=>10),v:{o:bars.map(x=>x.open),l:lows,c:bars.map(x=>x.close)}};
  return M.rpNew(bars,{strat:'trend',params:{p:2,regime:0},startIdx:3,startBal:1000,market,ind});
}
// Buy at 100, then hit a stop at 90 in the same candle. Compute both two-pool fills independently.
const z = trend([[0,0,1]],[1],[100,100,100,80]);
M.rpStep(z);
const [buy,sell] = z.events;
assert.equal(z.swaps,2);
assert.deepEqual(z.events.map(e=>e.side),['buy','sell']);
assert.equal(buy.i,sell.i); near(buy.share,1); near(sell.share,0);
const f=0.9971, hop=(a,x,y)=>a*f*y/(x+a*f);
const qty=hop(hop(1000,100000,10000),10000,1000);
const outAtOpen=hop(hop(qty,1000,10000),10000,100000);
near(buy.qty,qty); near(sell.qty,qty);
near(sell.px,90); near(sell.got,outAtOpen*0.9);
near(sell.impact,100*(1-outAtOpen/(qty*100*f*f)));
near(z.cash,sell.got); near(z.trades[0].exit,sell.px);
near(z.trades[0].qty,qty); near(z.trades[0].pnl,z.cash-1000);
near(sell.fee+sell.slip,qty*90-z.cash);
assert.equal(screen.rpBestWorst(z).bestSell,1);
for(const e of z.events) {
  const receipt=screen.rpReceipt(z,e);
  assert.equal(receipt.route.length,2);
  near(receipt.route[0].aOut,receipt.route[1].aIn);
  near(receipt.route[1].aOut,receipt.outAmt);
}
near(screen.rpSwapTotals(z).cost,z.fees+z.slip);
near(screen.rpSwapTotals(z).vol,1000+qty*90);
// Two settings exit at different prices on the same candle. Only the stop closes the trade.
const t=trend([[0,0,1,0],[0,0,1,1]],[0,1],[100,100,100,100,80]);
M.rpStep(t); M.rpStep(t);
assert.deepEqual(t.events.map(e=>e.side),['buy','sell','sell']);
near(t.events[1].px,100);near(t.events[2].px,90);
assert.equal(screen.rpBestWorst(t).worstSell,2);
near(t.events[1].got+t.events[2].got,t.cash);
near(screen.rpSwapTotals(t).cost,t.fees+t.slip);
// At the same open, one setting sells and two buy. Only the difference is swapped.
const a=trend([[0,0,1,0],[0,0,0,1],[0,0,0,1]],[0,0,0],[100,100,100,100,100]);
M.rpStep(a);
const cash=a.cash, held=a.pos.qty;
M.rpStep(a);
assert.equal(a.events.length,2);
const net=a.events[1];
near(net.spent,cash-a.cash);near(net.qty,a.pos.qty-held);
near(net.spent,net.qty*100+net.fee+net.slip);
assert.equal(net.got,0);
// The first loss counts on the chart, even in USD view when the PLS price also changed.
screen.g=new Proxy({createLinearGradient:()=>({addColorStop(){}})}, {get:(o,k)=>o[k]||(()=>{})});
vm.runInContext('rpCanvas=()=>({g,W:320,H:180})',screen);
screen.ui.sim=z;
screen.rpDrawEquity();
near(screen.ui.eqCache.worst*100,M.rpStats(z).maxDd);
z.cfg.unit='pls';z.cfg.usdPerUnit=[2,2,2,1];
screen.ui.eqView='usd';
screen.rpDrawEquity();
near(screen.ui.eqCache.worst,z.cash/2000-1);
console.log('Backtest receipts and first-candle drawdown passed');
