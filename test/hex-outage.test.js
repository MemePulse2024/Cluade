const assert = require('node:assert/strict'), vm = require('node:vm');
const src = require('fs').readFileSync(require.resolve('../js/12c-hex-stakes.js'), 'utf8');
const hex = (...ns) => '0x'+ns.map(n=>n.toString(16).padStart(64,'0')).join('');
const addr = '0x'+'a'.repeat(40);
let view='', results=[];
const ctx=vm.createContext({
  wallet:{address:addr,revision:1}, isAddr:()=>true, WST_HSIM:'h', pad32:x=>x,
  wstHsi:async()=>({list:[],missed:1}), rpcBatch:async()=>results.shift(),
  $:()=>({classList:{remove(){}}}), setHTML:(_,s)=>{view=s;}, hbdHtml:()=>'', ico:()=>'',
  formatCompactUnits:String,priceAgeOk:()=>false,HEX_ADDR:'hex'
});
vm.runInContext(src.slice(0,src.indexOf('function hexOverviewHtml')),ctx);
(async()=>{
 const info=[hex(0),hex(15),hex(0,0,0,0,12,0,0,0,0,0),null,null];
 results=[info];
 await ctx.loadHexStakes(addr,true);
 assert.match(view,/Hedron stakes/);
 assert.doesNotMatch(view,/No PulseChain HEX stakes/);
 const stake=hex(1,2000,1000,10,10,0,0);
 info[0]=hex(1);
 results=[info,[stake],[hex(32,2,123,432)]];
 await ctx.loadHexStakes(addr,true);
 assert.match(view,/Partial total/);
 for (const history of [null,hex(32,1,123)]) {
   results=[info,[stake],[history]];
   await ctx.loadHexStakes(addr,true);
   assert.match(view,/Couldn't read HEX/);
   assert.equal(vm.runInContext('hexStakes.stakes.length',ctx),0);
 }
 console.log('Unread Hedron counts and missing daily payouts cannot masquerade as no stakes or zero interest');
})().catch(e=>{console.error(e);process.exitCode=1;});
