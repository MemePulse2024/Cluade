// League UI with local fixtures only. No network or real accounts.
const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const ctx=vm.createContext({
  PLS_NATIVE:'a',PLSX_ADDR:'b',HEX_ADDR:'c',INC_ADDR:'d',EHEX_ADDR:'e',PRVX_ADDR:'f',
  PUBLIC_LAUNCH:true,formatPrice:String,getTokenMeta:t=>({symbol:t}),formatCompactUnits:String,
  tokenLogoHtml:()=>'',lgVisitHtml:()=>'',vsBtn:()=>'',vsHtml:()=>'',lgLook:()=>{},
  getLivePriceUsd:()=>2,priceAgeOk:()=>false,lastCompletedDay:()=>'',duelFetch:async()=>({}),duelSync:async()=>{}
});
vm.runInContext(fs.readFileSync('js/23-league.js','utf8')+';this.state=league',ctx);
const state=ctx.state;
const buy={token:'b',qty:12,amount:25,price:2,ts:'2026-12-01',side:'buy',cash_delta:-25,source:'autopilot'};
Object.assign(state,{me:{id:'player'},session:{uid:'player'},trades:[buy]});
Object.assign(ctx,{renderLeague:()=>{},lgMonthChart:()=>'',lgChartLines:()=>[]});
const html=ctx.lgTradeView();
assert.match(html,/You hold 12 \(—\)/);
assert.match(html,/Autopilot · Buy/);
assert.match(ctx.lgRulesView(),/0.59%.*estimated/);
(async()=>{
  let offline=true,orders=0,settingsDown=true;
  ctx.priceAgeOk=()=>true;
  ctx.lgApi=async path=>{
    if(path==='rpc/place_trade'){orders++;return {};}
    if(offline)throw Error('offline');
    if(path.startsWith('league_players?select=id,name'))return [{id:'player'}];
    if(path.startsWith('league_autopilot?')&&settingsDown)throw Error('offline');
    return [];
  };
  await ctx.lgTrade('buy',50);
  assert.match(state.msg.text,/Trade recorded.*Reload/);
  assert.ok(ctx.lgNeedsBalance());
  await ctx.lgTrade('buy',50);
  assert.equal(orders,1);
  offline=false;
  await ctx.lgRefresh();
  assert.equal(ctx.lgNeedsBalance(),false);
  assert.match(ctx.lgAutoView(),/settings unavailable/);
  assert.doesNotMatch(ctx.lgAutoView(),/is off|data-lg-ap-go/);
  settingsDown=false;
  await ctx.lgRefresh();
  assert.match(ctx.lgAutoView(),/Autopilot is off/);
  state.season='2025-01';
  await ctx.lgTrade('buy',50);
  assert.equal(orders,1);
  console.log('League handles missing prices, failed refreshes, missing settings and month changes');
})().catch(e=>{console.error(e);process.exitCode=1});
