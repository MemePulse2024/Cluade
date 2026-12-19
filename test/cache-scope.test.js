const assert = require('node:assert/strict');
const vm = require('node:vm');
const events = {}, removed = [];
vm.runInNewContext(require('node:fs').readFileSync(require.resolve('../sw.js'),'utf8'),{
  self:{addEventListener:(event,fn)=>{events[event]=fn},clients:{claim(){}}},
  caches:{keys:async()=>['other-app','pulsesignal-v2','pulsesignal-v3','pulsesignal-assets'],
    delete:key=>removed.push(key)}
});
events.activate({waitUntil:promise=>promise.then(()=>{
  assert.deepEqual(removed,['pulsesignal-v2','pulsesignal-v3']);
  console.log('Service worker preserves unrelated caches');
})});
const ctx = vm.createContext({URL,self:{registration:{scope:'https://example.org/app/'},addEventListener(){}}});
vm.runInContext(require('node:fs').readFileSync('sw.js','utf8'),ctx);
function allow(path) {return ctx.shellRequest({method:'GET',url:new URL(path,ctx.self.registration.scope).href});}
for (const path of ['./','index.html','PulseSignal.html','js/01-state.js','icons/icon-192.png']) assert.ok(allow(path));
for (const path of ['../index.html','index.html?token=abc','track/log.json','data/bt/index.json','https://other.invalid/app/','landing/index.html']) assert.equal(allow(path),false);
// The Pages publisher pins the split bundle to the git revision.
for (const path of ['js/01-state.js?v=a69a957','css/app.css?v=12345678']) assert.ok(allow(path));
for (const path of ['js/01-state.js?v=abcdef0&token=abc','css/app.css?v=private','index.html?v=abcdef0']) assert.equal(allow(path),false);
