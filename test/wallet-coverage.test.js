const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
global.cleanLabel=(x)=>x;
const wallet={revision:1,balances:{},pnl:{a:{tok:'a',buys:1,qty:2,cost:4,realized:1}}};
const ctx=vm.createContext({LP_SYMBOLS:new Set(['PLP']),WST_RECEIPTS:new Set(),...require('../js/02c-pool-liquidity.js'),wallet,ww:{},isAddr:()=>true,STABLE_TOKENS_SET:new Set(),PLS_NATIVE:'pls',
  priceAgeOk:()=>false,getLivePriceUsd:()=>3,getMarketData:()=>({change24h:2}),scanGet:async()=>[{token:{type:'ERC-20',address:'a',decimals:'0'},value:'3'}],
  dexName:require('../js/06b-other-dexes.js').dexName,lastPairs:{},loadVia:async()=>{},loadAwayTrades(){},wwThinPools:async()=>{},walletPoolsSoon(){},wsnNote(){},walletRemember(){},
  rpcBalance:async()=>null,renderWalletWatch(){},wwCheckHeld(){},fetchWithTimeout:async()=>({ok:false})});
for(const [file,start,end] of [
  ['02-helpers','function tokenDecimals','function getLivePriceUsd'],
  ['03-market-data','const MAIN_TIMES','let viaBusy'],['03-market-data','function pickDexStats','async function fetchDexPairsForToken'],
  ['12-wallet','const walletPx','const wSign','const wSign'],
  ['12b-wallet-watch','function looksLikeScamAirdrop','async function rpcBalance']
]) {
  const src=fs.readFileSync('js/'+file+'.js','utf8');
  vm.runInContext(src.slice(src.indexOf(start),src.indexOf(end)),ctx);
}
for (const v of [null,'',-1,1.2,'?']) assert.equal(ctx.tokenDecimals(v),null);
assert.equal(ctx.tokenDecimals(0),0);
assert.equal(ctx.walletPnlRows().totU,null);
assert.equal(ctx.walletPnlRows().totR,1);
ctx.priceAgeOk=()=>true;
assert.equal(ctx.walletPnlRows().totU,2);
// nothing is shown as a number before the history has loaded; tokens without a price are left out and counted
ctx.wSign=(v)=>(v>=0?'+':'-')+Math.abs(v);
assert.equal(ctx.walletPnlTexts(ctx.walletPnlRows(),false,true).sold[0],'…');
assert.equal(ctx.walletPnlTexts(ctx.walletPnlRows(),false,false).held[0],'Unavailable');
wallet.pnl.b={tok:'b',buys:1,qty:1,cost:5,realized:0}; ctx.priceAgeOk=(t)=>t==='a';
assert.equal(ctx.walletPnlTexts(ctx.walletPnlRows(),true,false).held.join('|'),'+2|text-thrustGreen|1 left out: no price');
ctx.priceAgeOk=()=>false; assert.equal(ctx.walletPnlTexts(ctx.walletPnlRows(),true,false).held[0],'No price');
delete wallet.pnl.b; ctx.priceAgeOk=()=>true;
// only what the wallet still holds counts: half sent away = half the gain, all sent away = none, and an incomplete balance list changes nothing
wallet.balances={a:{amount:1}}; assert.equal(ctx.walletPnlRows().heldU,1); wallet.balances={};
ctx.ww.at=1; ctx.ww.tokens=[]; assert.equal(ctx.walletPnlRows().heldU,0); ctx.ww.err='x'; assert.equal(ctx.walletPnlRows().heldU,2); ctx.ww={};
// a profit on a tenth of what is held says so (31 Dec 2026: "+$634" on $4.2K of a $37.7K wallet)
ctx.wSign=(v)=>(v>=0?'+':'-')+Math.abs(v); ctx.formatCompactUsd=v=>'$'+Math.round(v); ctx.ww={at:1,tokens:[{address:'a',amount:20,usd:60},{address:'q',amount:1,usd:40,scam:true}]}; wallet.balances={a:{amount:20}};
assert.equal(ctx.walletPnlTexts(ctx.walletPnlRows(),true,false).held.join('|'),'+2|text-thrustGreen|on $6 of $60: no buy found for the rest'); wallet.balances={a:{amount:2}}; ctx.ww.tokens[0]={address:'a',amount:2,usd:6}; assert.equal(ctx.walletPnlTexts(ctx.walletPnlRows(),true,false).held[2],''); wallet.balances={}; ctx.ww={};
// sold, but never seen being bought: "Unknown", not "+$0" (which says "you broke even"); partly known: say how much is left out
{ const w12=fs.readFileSync('js/12-wallet.js','utf8'); vm.runInContext(w12.slice(w12.indexOf('function walletPnl('),w12.indexOf('// Did this buy line up')),ctx); ctx.formatCompactUsd=v=>'$'+Math.round(v);
  const T=(n,buyTok,buyAmt,sellTok,sellAmt,usd)=>({tx:'t'+n,time:n,usd,buyTok,buyAmt,buySym:buyTok,sellTok,sellAmt,sellSym:sellTok}), was=wallet.pnl;
  const see=(trades)=>{ wallet.pnl=ctx.walletPnl(trades.reverse()); return ctx.walletPnlTexts(ctx.walletPnlRows(),true,false); };
  ctx.STABLE_TOKENS_SET.add('usd');
  let t=see([{...T(1,'z',5,'usd',10,0),early:true},T(2,'usd',10,'z',5,10)]); assert.equal(t.sold[0],'Unknown','a buy with no recorded price is not a buy for $0'); wallet.pnl=was;
  t=see([T(1,'usd',10,'z',5,10)]); assert.deepEqual([t.sold[0],t.sold[2],t.held[0],t.held[2]],['Unknown','no record of what it paid','–','no buys found to compare with']);
  t=see([T(1,'usd',10,'z',5,10),T(2,'z',5,'usd',10,10)]); assert.equal(t.sold[0],'Unknown','bought back later: that sale is still unknown');
  t=see([T(1,'z',5,'usd',10,10),T(2,'usd',40,'z',10,40)]); assert.deepEqual([t.sold[0],t.sold[2],t.held[2]],['+10','$20 of sales left out: no buy found','nothing left from these buys']);
  t=see([T(1,'z',5,'usd',10,10),T(2,'usd',20,'z',5,20)]); assert.deepEqual([t.sold[0],t.sold[2]],['+10','']);
  t=see([T(1,'z',5,'usd',10,10)]); assert.equal(t.sold[2],'nothing sold yet');
  wallet.pnl=was; ctx.STABLE_TOKENS_SET.clear(); }
(async()=>{
  await ctx.wwLoad(true);
  assert.equal(ctx.ww.tokens[0].amount,3);
  assert.equal(ctx.ww.tokens[0].noMarket,true);
  assert.match(ctx.ww.err,/unavailable/);
  // a made-up token "worth" far more than the $28 in its pool never reaches the wallet's value; an honest one does
  const DAI='0xefd766ccb38eaf1dfd701853bfce31359239f305', F='0x'+'1'.repeat(40), H='0x'+'2'.repeat(40);
  const pair=(b,base,quote,usd)=>({chainId:'pulsechain',baseToken:{address:b},quoteToken:{address:DAI},priceUsd:'1',priceNative:'1',liquidity:{usd,base,quote}});
  const pairs=[pair(F,1e9,14,1e9),pair(H,5e4,5e4,1e5)];
  { const was=ctx.scanGet; ctx.scanGet=async()=>[{token:{type:'ERC-20',address:'0x'+'9'.repeat(40),symbol:'PLP',name:'PulseX LP',decimals:'0'},value:'5'}];
    await ctx.wwLoad(true); const x=ctx.ww.tokens.find(x=>x.symbol==='PLP'); assert.deepEqual([x.lp,x.noMarket,x.trapped,x.usd],[true,false,false,0],'a pool share is valued in Your liquidity, not called unreliable here'); ctx.scanGet=was; }
  ctx.scanGet=async()=>[F,H].map((a,i)=>({token:{type:'ERC-20',address:a,symbol:'T'+i,decimals:'0'},value:'500'}));
  ctx.rpcBalance=async()=>'0x0';
  ctx.fetchWithTimeout=async u=>({ok:true,json:async()=>pairs});
  await ctx.wwLoad(true);
  const by=Object.fromEntries(ctx.ww.tokens.map(t=>[t.address,t]));
  assert.ok(by[F].trapped&&by[F].usd===0); assert.ok(!by[H].trapped); assert.equal(by[H].usd,500);
  // DEX trades on Liberty against PCOCK, with $20 on PulseX: it used to be called unsellable and left out of the wallet's value
  const D='0x'+'d'.repeat(40), C='0x'+'c'.repeat(40), trades={txns:{h24:{buys:50,sells:50}}};
  const main={...pair(D,4e6,2e6,1e5),dexId:'liberty-swap',quoteToken:{address:C},priceUsd:'0.012',priceNative:'0.92',...trades}, crumb={...pair(D,900,10,20),dexId:'pulsex',priceUsd:'0.011'};
  ctx.scanGet=async()=>[{token:{type:'ERC-20',address:D,symbol:'DEX',decimals:'0'},value:'500000'}];
  ctx.fetchWithTimeout=async u=>({ok:true,json:async()=>u.includes('/tokens/v1/')?[crumb]:[main,crumb]});
  ctx.loadVia=async()=>vm.runInContext(`viaTok['${C}']={usd:0.013,out:400000,at:1,pairs:[]}`,ctx);
  await ctx.wwLoad(true);
  let t=ctx.ww.tokens.find(x=>x.address===D);
  assert.equal(t.trapped,false); assert.equal(Math.round(t.usd),6000); assert.equal(t.away,'Liberty'); assert.ok(t.liq>40000&&t.liq<60000,String(t.liq));
  // ...and its price is there for the profit figures too, though it isn't in the token list
  ctx.priceAgeOk=()=>false; ctx.ww.at=Date.now(); assert.equal(vm.runInContext(`walletPx('${D}')`,ctx),0.012); ctx.ww.at=1; assert.equal(vm.runInContext(`walletPx('${D}')`,ctx),null,'an old price is no price');
  // when PCOCK's own pools can't be read, nothing is made up: it stays out, as before
  ctx.loadVia=async()=>{}; vm.runInContext(`delete viaTok['${C}']`,ctx); await ctx.wwLoad(true); t=ctx.ww.tokens.find(x=>x.address===D); assert.ok(t.trapped&&t.usd===0&&!t.px);
  // a website in the name: a scam when no pool stands behind it, a normal holding when one does, no accusation when nobody answered
  { const X='0x'+'5'.repeat(40), P='0xa1077a294dde1b09bb078844df40758a5d0f9a27', was=ctx.scanGet, old=ctx.fetchWithTimeout;
    ctx.scanGet=async()=>[{token:{type:'ERC-20',address:X,decimals:'0',symbol:'XGAME',name:'XGAME.IO'},value:'3'}];
    const pool={chainId:'pulsechain',dexId:'pulsex',pairAddress:'0x77',priceUsd:'2',priceNative:'4',pairCreatedAt:Date.now()-400*864e5,baseToken:{address:X,symbol:'XGAME'},quoteToken:{address:P,symbol:'WPLS'},liquidity:{usd:9000,base:1000,quote:2e8}};
    const see=async(f)=>{ ctx.fetchWithTimeout=f; await ctx.wwLoad(true); const x=ctx.ww.tokens.find(x=>x.address===X); return [x.scam,!!x.site]; };
    assert.deepEqual(await see(async()=>({ok:true,json:async()=>[]})),[true,false]);
    assert.deepEqual(await see(async()=>({ok:true,json:async()=>[pool]})),[false,true]);
    assert.deepEqual(await see(async()=>({ok:true,json:async()=>[{...pool,pairCreatedAt:Date.now()-864e5}]})),[true,false],'a pool from yesterday proves nothing');
    assert.deepEqual(await see(async()=>({ok:false})),[false,true]);
    assert.deepEqual(await see(async u=>({ok:!u.includes('/token-pairs/'),json:async()=>[]})),[false,true]);
    ctx.scanGet=was; ctx.fetchWithTimeout=old; }
  // trades made on Liberty, found through the token's own transfers in and out of the wallet
  const W='0x'+'9'.repeat(40), hash=n=>'0x'+String(n).padStart(64,'0'), src=fs.readFileSync('js/12-wallet.js','utf8'); let asked=[], fail=false;
  const c2=vm.createContext({wallet:{address:W,revision:1,subTrades:[{tx:hash(1),time:5,usd:1,buyTok:'x',sellTok:'y',buyAmt:1,sellAmt:1}]},walletChain:{addr:W,trades:[{tx:hash(3),time:9,usd:9,src:'chain',buyTok:'x',sellTok:'y',buyAmt:1,sellAmt:1}]},
    ww:{tokens:[{address:D,symbol:'DEX',away:'Liberty',usd:50},{address:C,symbol:'PCOCK',away:'',usd:90}]},isAddr:()=>true,plsHistoryReady:async()=>{},renderWalletModal(){},renderNativeCanvasChart(){},cleanLabel:x=>x,URLSearchParams,
    scanGet:async p=>{ if(fail) throw Error('busy'); asked.push(p); return asked.length===1?{items:[1,2,3].map(n=>({tx_hash:hash(n)})),next_page_params:{index:7}}:{items:[{tx_hash:hash(4)}]}; },
    chainDecode:async(a,h,strict)=>{ assert.equal(strict,true); return h.map((tx,i)=>({tx,time:6+i,usd:tx===hash(4)?0:10,buyTok:D,sellTok:'pls',buyAmt:2,sellAmt:1})); }});
  vm.runInContext('const OLD_ALL = 900;', c2);
  vm.runInContext(src.slice(src.indexOf('function walletPnl('),src.indexOf('// Did this buy line up'))+src.slice(src.indexOf('const AWAY_TOKENS'),src.indexOf('async function scanWalletChain')),c2);
  await c2.loadAwayTrades();
  assert.equal(asked.length,2,'only the token that trades elsewhere, all its pages'); assert.match(asked[1],/&index=7$/);
  assert.equal(c2.wallet.trades.map(x=>x.tx).join(),[hash(3),hash(2),hash(1)].join(),'the last days\' own reading is kept, each trade once');
  assert.equal(c2.wallet.trades.find(x=>x.tx===hash(1)).src,'away'); assert.equal(c2.wallet.pnl[D].buys,2);
  assert.match(vm.runInContext('awayPartNote()',c2),/DEX couldn't be read or valued/,'the trade nobody could value is said');
  await c2.loadAwayTrades(); assert.equal(asked.length,2,'not asked again for half an hour');
  fail=true; c2.wallet.away=null; await c2.loadAwayTrades(); assert.match(vm.runInContext('awayPartNote()',c2),/DEX/); assert.equal(c2.wallet.awayBusy,false);
})().catch(e=>{console.error(e);process.exitCode=1});
