const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const events={}, state={positions:[],lineWatch:[],marketByAddr:{},selectedAddress:'x'};
let polls=0,checks=0,telemetry=0,awake=0,charts=0,tick,server=false,now=100000;
const on=(name,fn)=>events[name]=fn;
const ctx=vm.createContext({isAddr:()=>false,wallet:{},
  document:{hidden:true,addEventListener:on,body:{dataset:{}}},window:{addEventListener:on},navigator:{onLine:true},
  Date:{now:()=>now},state,pa:{list:[]},srvOn:()=>server,setInterval:fn=>{tick=fn},clearInterval(){},
  syncChainTelemetry:()=>{telemetry++;return new Promise(()=>{})},syncDexScreenerPrices:async()=>{polls++},
  step:(_,fn)=>fn(),checkAlerts:()=>{checks++},paCheck(){},isPhone:()=>true,afterScroll(){},fetchPoolSwapsForSelected(){},
  priceFeedStatus:'down',histAwake:()=>{awake++;return true},chartHistoryState:'unreachable',startChartHistory:()=>{charts++}
});
const src=fs.readFileSync('js/20-diagnostics.js','utf8');
vm.runInContext(src.slice(src.indexOf('function needsBackgroundQuotes'),src.indexOf("window.addEventListener('load', bootstrap)")),ctx);
vm.runInContext(fs.readFileSync('js/05b-price-trust.js','utf8'),ctx);
(async()=>{
  ctx.bindMarketRefresh();
  for(let i=0;i<40;i++){now+=15000;await tick()}
  assert.equal(polls,0);
  state.lineWatch=[{until:now-1}];assert.equal(ctx.needsBackgroundQuotes(),false);
  state.lineWatch=[{until:now+1}];assert.equal(ctx.needsBackgroundQuotes(),true);
  state.lineWatch=[];state.positions=[{}];await tick();assert.equal(polls,1);
  state.positions=[];ctx.pa.list=[{}];now+=15000;await tick();assert.equal(polls,2);
  server=true;now+=15000;await tick();assert.equal(polls,2);
  assert.equal(telemetry,0);
  ctx.document.hidden=false;
  events.visibilitychange();events.visibilitychange();await tick();
  assert.equal(polls,3);assert.equal(checks,3);
  ctx.navigator.onLine=false;now+=15000;await tick();assert.equal(polls,3);
  assert.match(ctx.priceTrustHtml(),/Offline/);
  ctx.navigator.onLine=true;events.online();await tick();
  assert.equal(checks,4);assert.equal(telemetry,1);assert.equal(awake,1);assert.equal(charts,1);   // the candles too, not only the price
  assert.match(ctx.priceTrustHtml(),/unavailable/);
})().catch(e=>{console.error(e);process.exitCode=1});
