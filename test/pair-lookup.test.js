// Finding a pool: asks for the field PulseX really has (its age feeds the "new pool" warning), and the token on screen goes first.
const assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm'), test = require('node:test');
const src = fs.readFileSync(require('path').join(__dirname, '../js/04-history.js'), 'utf8');
const code = src.slice(src.indexOf('async function sgResolvePair'), src.indexOf('// Dollar stablecoins bridged'));
function app(reply) {
  const calls = [], ctx = { calls, state: { selectedAddress: '0xAA' }, primaryPoolOf: (t) => (t === '0xaa' ? 'poolA' : ''), sgUrls: () => ['v2', 'v1'], sgLog() {}, sgNoteFail() {}, Date,
    sgState: { pairs: {}, bad: new Set(), fails: 0 }, sgQuery: async (url, q, active, ms, noPace, prio) => { calls.push({ url, q, prio }); return reply(url, q); } };
  vm.createContext(ctx); vm.runInContext(code, ctx); return ctx;
}
const pair = (t) => ({ data: { pair: { id: 'p', ...(t ? { timestamp: t } : {}), token0: { id: '0xAA' }, token1: { id: '0xBB' } } } });
test('one request per PulseX version, and the pool age is read', async () => {
  const a = app((u, q) => /createdAtTimestamp/.test(q) ? { error: 'Type `Pair` has no field `createdAtTimestamp`' } : u === 'v1' ? pair('1762454400') : { data: { pair: null } });
  const r = await a.sgResolvePair('poolA', null);
  assert.equal(a.calls.length, 2); assert.equal(r.created, 1762454400); assert.equal(r.t0, '0xaa');
});
test('the pool on screen goes ahead of background work', async () => {
  const a = app(() => pair('1')); await a.sgResolvePair('poolA', null); await a.sgResolvePair('poolB', null);
  assert.deepEqual(a.calls.map((c) => c.prio), [-1, -1, 1, 1]);
});
test('still works if the age field ever goes away', async () => {
  const a = app((u, q) => /timestamp/.test(q) ? { error: 'Type `Pair` has no field `timestamp`' } : pair());
  const r = await a.sgResolvePair('poolA', null); assert.equal(r.created, 0); assert.equal(r.t1, '0xbb');
});
