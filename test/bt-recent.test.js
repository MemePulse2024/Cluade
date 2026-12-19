const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
let now = 0, calls = 0;
const ctx = vm.createContext({ Date: { now: () => now }, AbortSignal, TextDecoder, fetch: async (_, opts) => {
  assert.ok(opts.signal);
  return Response.json({ version: ++calls });
}});
vm.runInContext(fs.readFileSync('js/08c-bt-data.js', 'utf8'), ctx);
const file = { cutoff: 100, updated: 800, rows: [[400,1,1,1,1]] };
const usable = ctx.btRecentUsable;
assert.equal(usable(file, null, 100, true), false);
assert.equal(usable(file, file, 99, true), false);
for (const diff of [{days:{missing:{ok:false}}},{rows:[]},{cutoff:99},{updated:300},{rows:[[400,0,0,0,0]]}])
  assert.equal(usable(file, {...file,...diff}, 100, true), false);
assert.equal(usable(file, null, 100, false), true);
assert.equal(usable(file, file, 100, true), true);
(async () => {
  const get = () => ctx.btFetchJson('recent', { onBytes() {} });
  assert.equal((await get()).version, 1);
  assert.equal((await get()).version, 1);
  now += 301000;
  assert.equal((await get()).version, 2);
  console.log('Recent coverage, streamed JSON and cache expiry passed');
})();
