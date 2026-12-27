const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs');
const src=fs.readFileSync('js/11-safety.js','utf8');
const warnings=[], scanned=[];
const ctx=vm.createContext({
  state:{positions:[{address:'A'},{address:'b'}],tradeCurrency:'a',selectedAddress:'c',
    marketByAddr:{},tokens:['c','a','b'].map(address=>({address}))},
  document:{},safety:{unread:{},byToken:{}},sgUsable:()=>true,STABLE_TOKENS_SET:new Set(),
  walletHeldTokens:()=>[],getTokenUsdHourly:async()=>{},getTokenMeta:symbol=>({symbol}),
  safetyCheckToken:async low=>{scanned.push(low);return {level:'DANGER',reasons:['warning']}},
  showSafetyAlarm:msg=>warnings.push(msg),showToast(){},playSonarPing(){},renderSafetyPanel(){},renderWatchlist(){}
});
vm.runInContext(src.slice(src.indexOf('async function safetyScan'),src.indexOf('function safetyOf')),ctx);
(async()=>{
  await ctx.safetyScan();
  assert.deepEqual(scanned,['a','b','c']);
  assert.equal(warnings.length,2);
  assert.ok(warnings.every(x=>x.includes('tracked trade')));
  await ctx.safetyScan();
  assert.equal(warnings.length,2);
})().catch(e=>{console.error(e);process.exitCode=1});
