// The wallet's total and "since you last looked" (31 Dec 2026), and two chain servers instead of one after the other. Run: node test/wallet-worth.test.js
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), read = (f) => fs.readFileSync(__dirname + '/../js/' + f, 'utf8');
const { wsnDiff, wsnNext, wsnWhen, WSN_GAP } = require('../js/12k-wallet-since.js'), { hxWorth } = require('../js/12c-hex-stakes.js'), { wwSellAll, wwThin, wwPlain } = require('../js/12b-wallet-watch.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`), all = (m) => new Set(Object.keys(m));

// by hand: 100 A at $1 -> 100 at $1.50 = +50 from prices. 10 B at $4 -> 6 at $5: prices 10 x 1 = +10, moved -4 x 5 = -20. C came in: 3 x $7 = +21. D left: -2 x $9 = -18
{ const was = { a: [100, 1, 'A'], b: [10, 4, 'B'], d: [2, 9, 'D'] }, now = { a: [100, 1.5, 'A'], b: [6, 5, 'B'], c: [3, 7, 'C'] }, d = wsnDiff(was, now, all(now));
  near(d.prices, 60); near(d.moved, -17); assert.deepEqual(d.ins.map((x) => [x.sym, x.n]), [['C', 3]]); assert.deepEqual(d.outs.map((x) => [x.sym, x.n]), [['B', 4], ['D', 2]]);
  const sum = (m) => Object.values(m).reduce((s, [n, p]) => s + n * p, 0); near(d.prices + d.moved, sum(now) - sum(was)); near(d.then, sum(was)); }
// the two parts always add up to the whole change, whatever the amounts
for (let k = 0; k < 500; k++) {
  const make = () => Object.fromEntries([...'abcdefgh'].filter(() => Math.random() < 0.7).map((x) => [x, [Math.random() * 100 + 5, Math.random() * 9 + 1, x]])), was = make(), now = make(), d = wsnDiff(was, now, all(now)), sum = (m) => Object.values(m).reduce((s, [n, p]) => s + n * p, 0);
  near(d.prices + d.moved, sum(now) - sum(was), 1e-6);
}
// gas is not news; a token whose price is missing now is left out, not called sold; dust that grew isn't "in"
{ const d = wsnDiff({ pls: [1e6, 5e-6, 'PLS'], x: [10, 3, 'X'] }, { pls: [999000, 5e-6, 'PLS'], y: [1, 0.5, 'Y'] }, new Set(['pls', 'x', 'y'])); assert.deepEqual([d.ins, d.outs, d.lost], [[], [], 1]); near(d.moved, -0.005); near(d.then, 5); }
assert.deepEqual(wsnDiff({}, {}, new Set()), { then: 0, prices: 0, moved: 0, lost: 0, ins: [], outs: [] });
// visits: the first shows nothing; a reload keeps the same comparison; hours later the last look takes its place
{ const T = 1e12, a = wsnNext(null, T, 'A'); assert.equal(a.base, undefined); const b = wsnNext(a, T + 6e5, 'B'); assert.equal(b.base, undefined, 'ten minutes later is the same visit');
  const c = wsnNext(b, T + 6e5 + WSN_GAP, 'C'); assert.deepEqual(c.base, { at: T + 6e5, toks: 'B' }); const d = wsnNext(c, c.at + 6e5, 'D'); assert.deepEqual([d.base.toks, d.toks], ['B', 'D']);
  assert.equal(wsnNext(d, d.at + 2 * WSN_GAP, 'E').base.toks, 'D'); assert.equal(wsnNext(a, T + 61 * 864e5, 'Z').base, undefined, 'two months ago is too long ago'); }
assert.equal(wsnWhen(0, 7 * 36e5), '7 hours ago'); assert.equal(wsnWhen(0, 30 * 36e5), 'yesterday'); assert.match(wsnWhen(1e12, 1e12 + 3 * 864e5), /^3 days ago, 9 Sept?$/);

// HEX stakes: put in plus interest; a late one counts for what it pays now
near(Number(hxWorth([{ hearts: 100n, out: { status: 'active', payout: 40n, back: 60n } }, { hearts: 100n, out: { status: 'late', payout: 40n, back: 90n } }, { hearts: 7n, out: { status: 'pending', payout: 0n, back: 7n } }])), 140 + 90 + 7); assert.equal(hxWorth([]), 0n);

// selling it all: checked against the pool's own sum x*y=k, 50 coins of money against 100 tokens, 25 sold
near(wwSellAll(25 * 0.5, 100), 50 - 50 * 100 / 125, 1e-9); assert.equal(wwSellAll(0, 5), 0); assert.equal(wwSellAll(5, 0), 0); near(wwSellAll(37574, 101068), 21541.58, 30);   // the pool's own reserves, read on chain, gave $21,541.58 after its 0.3% fee
{ const t = (symbol, thin) => ({ symbol, thin }); assert.equal(wwThin([t('A', 0)], 100), null); assert.equal(wwThin([t('A', 19)], 20), null); assert.equal(wwThin([t('A', 50)], 1000), null); assert.deepEqual(wwThin([t('A', 5), t('B', 400), t('C', 100)], 1000), { less: 505, names: ['B', 'C'] }); }
assert.equal(wwPlain('HexO&#39;s'), "HexO's"); assert.equal(wwPlain('A &amp; B'), 'A & B'); assert.equal(wwPlain(null), '');

// two servers: whoever answers in full first
(async () => {
  const src = read('12-wallet.js'), make = (answer) => { const asked = [], ctx = vm.createContext({ PULSECHAIN_RPCS: ['one', 'two'], setTimeout, clearTimeout, Date, fetchWithTimeout: async (url) => { asked.push(url); const r = await answer(url, asked.length); return { ok: !!r, json: async () => r }; } });
    vm.runInContext(src.slice(src.indexOf('const RPC_WAIT'), src.indexOf('// hex wei')).replace('RPC_WAIT = 1800', 'RPC_WAIT = 40'), ctx); return { ctx, asked }; };
  const never = new Promise(() => {}), good = (v) => [{ id: 2, result: v + '2' }, { id: 1, result: v + '1' }], bad = [{ id: 1, result: 'x1' }, { id: 2, error: { message: 'historical state is not available' } }], calls = [{}, {}];
  let m = make((u) => good(u)); assert.deepEqual([...await m.ctx.rpcBatch(calls)], ['one1', 'one2']); assert.deepEqual(m.asked, ['one'], 'a quick answer: one server, one request');
  m = make((u) => (u === 'one' ? never : good(u))); assert.deepEqual([...await m.ctx.rpcBatch(calls)], ['two1', 'two2']); assert.deepEqual([...await m.ctx.rpcBatch(calls)], ['two1', 'two2']); assert.deepEqual(m.asked, ['one', 'two', 'two'], 'a slow server is asked second for a while');
  m = make((u) => (u === 'one' ? null : good(u))); assert.equal((await m.ctx.rpcBatch(calls))[0], 'two1');
  m = make((u) => (u === 'two' ? bad : new Promise((r) => setTimeout(() => r(good(u)), 90)))); assert.deepEqual([...await m.ctx.rpcBatch(calls)], ['one1', 'one2'], 'an answer with a gap waits for the slower, full one');
  m = make((u) => (u === 'two' ? null : bad)); assert.deepEqual([...await m.ctx.rpcBatch(calls)], ['x1', null], 'a gap nobody fills stays a gap');
  m = make((u) => (u === 'two' ? [{ id: 1, error: {} }, { id: 2, result: 'y2' }] : bad)); assert.deepEqual([...await m.ctx.rpcBatch(calls)], ['x1', 'y2']);
  m = make(() => [{ id: 1, error: { message: 'execution reverted' } }, { id: 2, result: 'z' }]); assert.deepEqual([...await m.ctx.rpcBatch(calls)], [null, 'z']); assert.equal(m.asked.length, 1, 'the contract said no: asking again changes nothing');
  m = make((u) => (u === 'two' ? [{ id: 1, result: null }, { id: 2, result: 'y2' }] : new Promise((r) => setTimeout(() => r(good(u)), 90)))); assert.deepEqual([...await m.ctx.rpcBatch(calls)], ['one1', 'one2'], '"nothing" about an old transaction is not an answer');
  m = make(() => null); assert.equal(await m.ctx.rpcBatch(calls), null);
  console.log('wallet-worth: total, since you last looked, big holdings and two servers OK');
})().catch((e) => { console.error(e); process.exitCode = 1; });

// No money moved when an existing token regains its quote or a partial refresh omits a balance.
{
  const T = Date.now() - WSN_GAP, saved = wsnNext(null, T, { a: [10, 4, 'A'] }, ['b']);
  const s = wsnNext(saved, T + WSN_GAP, { b: [1, 15, 'B'] }, []);
  const d = wsnDiff(s.base.toks, s.toks, new Set(['a', 'b']), s.base.excluded);
  assert.deepEqual([d.lost, d.ins, d.outs, d.moved], [2, [], [], 0]);
  assert.equal(wsnDiff({}, s.toks, new Set(['b']), null).moved, 0, 'legacy or truncated snapshot');
  assert.equal(wsnDiff({}, s.toks, new Set(['b']), []).moved, 15, 'confirmed new holding');
  const ctx = vm.createContext({ wallet:{address:'X'}, ww:{at:2, err:'incomplete', tokens:[]}, s,
    formatCompactUsd:n=>'$'+n, formatCompactUnits:String });
  vm.runInContext(read('12k-wallet-since.js') + ";Object.assign(wsn,{addr:'X',at:1,s})", ctx);
  assert.equal(ctx.wsnHtml(), '');
  ctx.ww.err = ''; assert.equal(ctx.wsnHtml(), '', 'a newer incomplete read must not leak through at retry');
  vm.runInContext('wsn.at=2', ctx); ctx.ww.loading = true; assert.equal(ctx.wsnHtml(), '');
  ctx.ww.loading = false; assert.match(ctx.wsnHtml(), /Out: 10 A/);
}
