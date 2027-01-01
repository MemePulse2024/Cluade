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
test('found once, kept on the device: the next visit asks nothing', async () => {
  const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40), store = {}, localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, isAddr = (a) => /^0x[a-f0-9]{40}$/i.test(a);
  const visit = (created, urls) => { const a = app((u) => (u === 'v1' ? { data: { pair: { id: 'p', timestamp: created, token0: { id: A }, token1: { id: B } } } } : { data: { pair: null } })); Object.assign(a, { localStorage, isAddr }); if (urls) a.sgUrls = () => urls; return a; };
  const first = visit('1762454400'), r = await first.sgResolvePair('poolA', null); assert.equal(first.calls.length, 2);
  const again = visit('1'); assert.equal(JSON.stringify(await again.sgResolvePair('poolA', null)), JSON.stringify(r)); assert.equal(again.calls.length, 0);
  const other = visit('1762454400', ['mine']); await other.sgResolvePair('poolA', null); assert.equal(other.calls.length, 1, 'another address for PulseX records set by hand: asked there');
  const noAge = visit(undefined); await noAge.sgResolvePair('poolC', null); assert.ok(!('poolC' in JSON.parse(store.pulsesignal_pro_sg_pairs)), 'an answer without the pool\'s age is not kept');
  store.pulsesignal_pro_sg_pairs = '{"poolA":["v1","x"]}'; const bad = visit('5'); await bad.sgResolvePair('poolA', null); assert.equal(bad.calls.length, 2, 'a damaged note is ignored');
});
test('PulseX records down: the page\'s cards don\'t each ask again, and the internet coming back starts at once', async () => {
  let t = 1e6, down = true; const a = app(() => (down ? { error: 'network x' } : pair('5'))); a.Date = { now: () => t };
  for (let i = 0; i < 10; i++) assert.equal(await a.sgResolvePair('pool' + i, null), null);
  assert.equal(a.calls.length, 4, 'two versions, each twice; it was 40');
  t += 8001; await a.sgResolvePair('pool1', null); assert.equal(a.calls.length, 8, 'and again a little later');
  const wake = src.slice(src.indexOf('function histAwake()'), src.indexOf('function resetHistory')); a.state.candleCache = { x: { failStreak: 14, gaveUp: true, retryAt: t + 30000, error: 'unreachable' }, y: { failStreak: 0, exhausted: true, error: 'no-data' } };
  down = false; assert.equal(vm.runInContext(wake + '; histAwake()', a), true); const { x, y } = a.state.candleCache; assert.ok(!x.gaveUp && !x.retryAt && !x.failStreak); assert.equal(y.error, 'no-data');
  assert.equal((await a.sgResolvePair('pool1', null)).created, 5);
});
