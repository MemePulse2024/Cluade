const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const state={positions:[],tradeLog:[]}, noop=()=>{};
const c=vm.createContext({state,formatPrice:String,formatCompactUnits:String,formatCompactUsd:String,
  getTokenMeta:()=>({symbol:'X'}),getQuoteDisplaySymbol:()=>'PLS',priceAgeOk:()=>true,getPairSpotPrice:()=>110,
  saveState:noop,showToast:noop,drawChartPriceLines:noop,$:noop});
for(const name of ['14f-pos-ledger','14-positions-alerts','12-wallet']) vm.runInContext(fs.readFileSync('js/'+name+'.js','utf8'),c);
Object.assign(c,{renderPositions:noop,renderTrackRecord:noop});
const time=Math.floor(Date.now()/1000);
function open(){
  const p={id:1,address:'x',quoteAddress:'pls',lockedAt:time*1000,entryPrice:100,origStop:90,stopLoss:90,tp1:110,tp2:120};
  p.fills=c.posInitialFills(p); state.positions=[p]; return p;
}
const buy=(tx,qty,paid)=>c.applyWalletBuy({tx,time,buyTok:'x',buyAmt:qty,sellTok:'pls',sellAmt:paid},true);
const sell=(p,tx,qty,received)=>c.applyWalletSell({tx,time,sellTok:'x',sellAmt:qty,buyTok:'pls',buyAmt:received},p);
let p=open();
buy('base',90,9000); // net of a transfer tax: only 90 tokens arrived
buy('add',10,1200);
assert.equal(p.entryPrice,102);
assert.equal(p.qtyLeft,100);
vm.runInContext('wallet.balances.x={amount:0}',c);
sell(p,'first',20,2200);
sell(p,'second',30,2700);
assert.equal(c.posLedger(p.fills).realized,-200);
c.undoWalletTrade({tx:'first'});
assert.equal(p.qtyLeft,70);assert.equal(p.tp1Done,true);
c.undoWalletTrade({tx:'second'});
assert.equal(p.qtyLeft,100);assert.equal(p.tp1Done,false);
c.undoWalletTrade({tx:'add'});
assert.equal(p.qtyLeft,90);
p=open();
c.soldHalf(1);buy('match',100,10000);
assert.equal(p.qtyLeft,50);
vm.runInContext('wallet.balances.x.amount=50',c);
sell(p,'matching',50,5400);
assert.equal(p.fills.length,2);assert.equal(c.posLedger(p.fills).realized,400);
c.undoWalletTrade({tx:'matching'});
assert.equal(c.posLedger(p.fills).realized,500);
vm.runInContext('wallet.balances.x.amount=0',c);
sell(p,'other',50,4000);
assert.equal(state.tradeLog[0].pnlPct,-5);
assert.equal(state.positions.length,0);
c.undoWalletTrade({tx:'other'});
assert.equal(state.positions[0].qtyLeft,50);
p=open();buy('unknown',10,0);
assert.equal(p.walletTx,undefined);
console.log('Manual and wallet matching, net receipts, out-of-order undo and multiple exits passed');
buy('real',20,3000);
c.undoWalletTrade({tx:'real'});
assert.equal(state.positions[0].entryPrice,100);
assert.equal(state.positions[0].fills[0].qty,1);
c.cleanLabel=String;
p=open();
assert.equal(c.soldSoFar(p),'');
c.soldHalf(1);
assert.match(c.soldSoFar(p),/50.0%.*manual estimate/);
buy('match2',100,12000);
assert.match(c.soldSoFar(p),/50.0%.*−500.0000 PLS before gas|50.0%.*−500 PLS before gas/);
