const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const src=fs.readFileSync('js/14d-server-alerts.js','utf8');
let failed=true,removed=false,scheduled;
const calls=[],srv={status:{push:true}};
const ctx=vm.createContext({
  srv,pa:{list:[{id:'example'}]},srvOn:()=>!!srv.status,srvSecret:()=>null,
  srvTradeList:()=>[],paRender(){},setTimeout:fn=>scheduled=fn,clearTimeout(){},
  confirm:()=>true,SRV_KEY:'fixture',localStorage:{removeItem(){removed=true}},navigator:{},
  srvRpc:async fn=>{calls.push(fn);if(failed && fn!=='alerts_sync_trades') throw Error('offline')}
});
vm.runInContext(src.slice(src.indexOf('let srvSyncTimer'),src.indexOf('// Does the server send'))+
 src.slice(src.indexOf('async function srvOff'),src.indexOf('async function srvShield')),ctx);
(async()=>{
 await ctx.srvFlush();assert.equal(srv.syncFailed,true);
 failed=false;await ctx.srvFlush();await ctx.srvFlush();
 assert.equal(srv.syncFailed,false);
 assert.deepEqual(calls,['alerts_sync','alerts_sync_trades','alerts_sync']);
 ctx.pa.list.push({id:'two'});
 let resolve;
 const send=ctx.srvRpc;
 ctx.srvRpc=()=>new Promise(done=>resolve=done);
 const flight=ctx.srvFlush();
 ctx.pa.list.pop();await ctx.srvFlush();
 resolve();await flight;ctx.srvRpc=send;await scheduled();
 assert.equal(JSON.parse(srv.lastAlerts).length,1);
 failed=true;await ctx.srvOff();assert.equal(removed,false);assert.ok(srv.status);
 failed=false;await ctx.srvOff();assert.equal(removed,true);assert.equal(srv.status,null);
 // not linked: nothing is sent, until Telegram is about to be opened. Then the alerts go along, because most people never come back to the page.
 calls.length=0;await ctx.srvFlush();assert.deepEqual(calls,[]);
 await ctx.srvFlush(true);assert.deepEqual(calls,['alerts_sync','alerts_sync_trades']);
})().catch(e=>{console.error(e);process.exitCode=1});
