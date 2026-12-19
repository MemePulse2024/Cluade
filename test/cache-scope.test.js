const assert = require('node:assert/strict');
const vm = require('node:vm');
const events = {}, removed = [];
vm.runInNewContext(require('node:fs').readFileSync(require.resolve('../sw.js'),'utf8'),{
  self:{addEventListener:(event,fn)=>{events[event]=fn},clients:{claim(){}}},
  caches:{keys:async()=>['other-app','pulsesignal-v2','pulsesignal-v3','pulsesignal-assets'],
    delete:key=>removed.push(key)}
});
events.activate({waitUntil:promise=>promise.then(()=>{
  assert.deepEqual(removed,['pulsesignal-v2']);
  console.log('Service worker preserves unrelated caches');
})});
