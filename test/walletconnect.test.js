const assert = require('node:assert/strict');
const vm = require('node:vm');
const timers = new Map();
const set = (fn,ms) => {timers.set(ms,fn);return ms};
const clear = ms => timers.delete(ms);
const env = vm.createContext({setInterval:set,setTimeout:set,clearInterval:clear,clearTimeout:clear});
vm.runInContext(require('node:fs').readFileSync('js/24b-walletconnect.js','utf8'),env);
(async()=>{
  let off = 0;
  const kit = {
    getState:()=>({open:true}),
    subscribeAccount:fn=>{fn({isConnected:true,address:'0xAB'});return ()=>off++}
  };
  assert.equal(await env.wcWaitConnected(kit),'0xab');
  assert.equal(off,1);
  assert.equal(timers.size,0);
  let state;
  kit.subscribeAccount=()=>()=>off++;
  kit.subscribeState=fn=>{state=fn;return ()=>off++};
  const cancel=env.wcWaitConnected(kit);
  state({open:false});state({open:true});
  assert.ok(!timers.has(400));
  state({open:false});timers.get(400)();
  await assert.rejects(cancel,{code:4001});
  assert.equal(timers.size,0);
  const timeout=env.wcWaitConnected(kit);
  timers.get(120000)();
  await assert.rejects(timeout,/timed out/);
  assert.equal(off,5);
  assert.equal(timers.size,0);
  console.log('WalletConnect closes, immediate responses and timeouts passed');
})().catch(e=>{console.error(e);process.exitCode=1});
