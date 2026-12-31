// Price gaps (js/lazy-price-gaps.js). Run: node test/price-gaps.test.js
// test/fixtures/price-gaps.json: three real round trips of 30 Dec 2026, with the pools as they stood one block before.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), near = (a, b, by = 1e-9, why = '') => assert(Math.abs(a - b) <= Math.abs(b) * by + 1e-12, `${why} ${a} is not ${b}`);
global.cleanLabel = (v, max = 16) => String(v || '').replace(/[^\p{L}\p{N} ._$+\-]/gu, '').slice(0, max) || '?'; global.forkLabel = require('../js/02d-fork-copies.js').forkLabel;
const G = require('../js/lazy-price-gaps.js'), PLS = G.PG_PLS, DAI = G.PG_START[1], HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', EHEX = '0x57fde0a71132198bbec939b98976993d8d89d225', T = '0x' + '7'.repeat(40);
const v2 = (a, t0, t1, x, y, keep = 0.9971) => ({ a, dex: 'PulseX v2', keep, t0, t1, x, y, ok: true });

// 1. real past round trips: our sum on the block before gives what they really made, to a hundredth of a cent
for (const f of JSON.parse(read('test/fixtures/price-gaps.json'))) {
  const loop = G.pgLoops(f.pools).find((l) => l.start === f.start && l.hops.length === f.pools.length && l.hops.every((h, i) => h.p === f.pools[i])); assert(loop, 'the same way round is found');
  near(G.pgGo(loop, f.putIn), f.cameBack, 1e-6, f.tx);
  const made = (f.cameBack - f.putIn) * f.usdPerUnit, best = G.pgBest(loop, null, f.usdPerUnit, 0); assert(made > 20);
  assert(best.left >= made - 1e-4 && best.left < made * 1.01, `best ${best.left} against ${made}`);
  // the same amount after the gap was taken: a loss of about the fees
  const b = G.pgBill(loop, f.putIn, null, f.usdPerUnit, 0.01); near(b.gap - b.fees - b.cut - b.move - b.gas, b.left, 1e-9, 'the lines add up'); near(b.gas, 0.01 * f.pools.length);
}
// 2. V2 by hand: 1000/1000 pool, 0.3% fee, 100 in -> 99.7*1000/1099.7 = 90.6610…; and the best amount by the textbook formula
{
  const p = v2('0xa', PLS, HEX, 1000, 1000, 0.997); near(G.pgSwap(p, true, 100), 99.7 * 1000 / 1099.7); near(G.pgMid(p, true), 1); assert.strictEqual(G.pgSwap(p, true, 0), 0);
  const A = v2('0xa', PLS, HEX, 1e6, 1e6), B = v2('0xb', HEX, PLS, 1e6, 1.1e6), loop = G.pgLoops([A, B]).find((l) => l.hops[0].p === A), g = 0.9971;
  const best = G.pgBest(loop, null, 1, 0), a = g * g * 1e6 * 1.1e6, b = 1e12, c = g * 1e6 + g * g * 1e6, x = (Math.sqrt(a * b) - b) / c;
  near(best.x, x, 1e-5, 'best amount'); near(best.left, a * x / (b + c * x) - x, 1e-9, 'what it leaves'); near(best.raw, 0.1);
  // a losing one: a 0.4% gap is smaller than two fees of 0.29%
  const C = v2('0xc', HEX, PLS, 1e6, 1.004e6), l2 = G.pgLoops([A, C]).find((l) => l.hops[0].p === A), r = G.pgScore({ l: l2, u: 1 }, null, 0, 100);
  assert.strictEqual(r.best, null); assert(r.score < 0 && r.score > -1); near(r.raw, 0.004);
  // a coin that keeps 5% of a buy and 5% of a sale turns the 10% gap into a loss
  const tax = new Map([[HEX, { buy: 0.05, sell: 0.05 }]]), q = G.pgScore({ l: loop, u: 1 }, tax, 0, 100), bill = G.pgBill(loop, 100, tax, 1, 0); assert.strictEqual(q.best, null); assert(bill.left < 0 && bill.cut > 9); near(bill.gap - bill.fees - bill.cut - bill.move, bill.left);
}
// 3. V3: the money is different in each price range, and past the last range read there is no answer
{
  const p = { a: '0xv', v3: true, dex: 'x', keep: 1, t0: PLS, t1: HEX, s: 1, L: 1000, ok: true, down: [{ s: 0.5, net: -400 }, { s: 0.25, net: null }], up: [{ s: 2, net: null }] };
  near(G.pgSwap(p, true, 100), 1000 * (1 - 1 / 1.1)); near(G.pgSwap(p, true, 1000), 500);          // 1000 in takes the price root to 0.5 exactly
  near(G.pgSwap(p, true, 1600), 500 + 600 * (0.5 - 1 / (2 + 1))); assert.strictEqual(G.pgSwap(p, true, 1000 + 1201), null); near(G.pgSwap(p, false, 500), 1000 * (1 - 1 / 1.5)); assert.strictEqual(G.pgSwap(p, false, 1001), null);
  const dust = { ...p, L: 0.001, s: 1.05, down: [{ s: 1, net: null }] }, loop = G.pgLoops([v2('0xa', PLS, HEX, 1e6, 1e6), dust]).find((l) => l.hops[1].p === dust && !l.hops[1].z);
  dust.up = [{ s: 1.1, net: null }]; assert.strictEqual(G.pgScore({ l: loop, u: 1 }, null, 0, 100).score, -1e9, 'a pool with next to nothing at its price never looks best');
}
// 4. ways round: start and end in PLS or a dollar coin, each once, matched by address only
{
  const pools = [v2('0x1', PLS, HEX, 1, 1), v2('0x2', PLS, HEX, 1, 1), v2('0x3', HEX, DAI, 1, 1), v2('0x4', DAI, PLS, 1, 1), v2('0x5', PLS, EHEX, 1, 1)], all = G.pgLoops(pools), sig = all.map((l) => l.hops.map((h) => h.p.a).join());
  assert.strictEqual(new Set(sig).size, sig.length); assert.strictEqual(all.length, 2 + 4); assert(all.every((l) => l.start === PLS)); assert.strictEqual(G.pgLoops(pools, EHEX).length, 0, 'HEX and eHEX are never mixed'); assert.strictEqual(G.pgLoops(pools, DAI).length, 4);
  pools[0].ok = false; assert.strictEqual(G.pgLoops(pools).length, 2, 'a pool that could not be read is left out');
}
// 5. dollars come from the deepest pool with a dollar coin; pDAI is worth what its pools say, not $1; sell / buy is the gap
{
  const L = G.pgList(), pD = '0x6b175474e89094c44da98b954eedeac495271d0f'; L.toks.set(T, { a: T, dec: 9, sym: 'PLS' });
  const pools = [v2('0x1', PLS, DAI, 1e27, 5e21), v2('0x2', PLS, DAI, 1e21, 1e21), v2('0x3', PLS, pD, 1e27, 5e24), v2('0x4', PLS, T, 1e25, 1e12), v2('0x5', T, DAI, 1e12, 5.1e19)], usd = G.pgUsd(pools, L.toks);
  near(usd.get(PLS) * 1e18, 5e-6); near(usd.get(pD) * 1e18, 1e-3); const loop = G.pgLoops(pools, T).find((l) => l.hops[0].p.a === '0x4' && l.hops[2].p.a === '0x1'), e = G.pgEnds(loop, T, usd, L.toks);
  near(e.sell / e.buy - 1, G.pgRate(loop).raw); near(e.buy, 0.05); assert.strictEqual(e.t, T); assert.strictEqual(e.after.length, 1); assert.strictEqual(G.pgAbout(loop), T);
}
// 6. the built-in list, and many questions in one call
{
  const L = G.pgList(); assert(L.pools.length > 100 && L.toks.size > 30); assert.strictEqual(new Set(L.pools.map((p) => p.a)).size, L.pools.length);
  for (const p of L.pools) assert(/^0x[0-9a-f]{40}$/.test(p.a) && L.toks.has(p.t0) && L.toks.has(p.t1) && p.t0 < p.t1 && p.keep > 0.9 && p.keep < 1 && (!p.v3 || p.step > 0) && (G.PG_CORE.has(p.t0) || G.PG_CORE.has(p.t1)), JSON.stringify(p));
  const w = (n) => BigInt(n).toString(16).padStart(64, '0'), hex = '0x' + w(32) + w(2) + w(64) + w(64 + 128) + w(1) + w(64) + w(32) + w(7) + w(0) + w(64) + w(0); assert.deepStrictEqual(G.pgUnpack(hex), ['0x' + w(7), null]);
  assert(G.pgPack([[T, '0x0902f1ac'], [T, '0x0902f1ac']]).startsWith('0x82ad56cb' + w(32) + w(2) + w(64) + w(64 + 160)));
}
// 7. reading: every pool at one block, and the V3 steps at that same block; a node that fails gives no answer, not half a one
(async () => {
  const w = (n) => BigInt.asUintN(256, BigInt(n)).toString(16).padStart(64, '0'), asked = [], P = v2('0x' + '1'.repeat(40), PLS, HEX), V = { a: '0x' + '2'.repeat(40), v3: true, dex: 'Liberty', keep: 0.9975, step: 50, t0: PLS, t1: HEX };
  const reply = (list) => { let off = list.length * 32, head = '', tail = ''; for (const h of list) { const n = h ? h.length / 2 : 0, t = w(h ? 1 : 0) + w(64) + w(n) + (h || ''); head += w(off); tail += t; off += t.length / 2; } return '0x' + w(32) + w(list.length) + head + tail; };
  global.sleep = () => Promise.resolve(); let step = 0;
  global.rpcBatch = async (calls) => { asked.push(calls[0].params[1]); return [reply([[w(777), w(500) + w(900) + w(0), w(2n ** 96n) + w(0), w(10n ** 6n)], [w(1n << 1n), w(1n << 255n)], [w(5) + w(-250000)]][step++]), '0x64'].slice(0, calls.length); };
  const at = await G.pgRead([P, V]); assert.deepStrictEqual([at.block, at.gas, P.x, P.y, V.s, V.L, V.tick], [777, 100, 500, 900, 1, 1e6, 0]);
  assert(await G.pgSteps([{ p: V, z: false }], at.block)); assert.deepStrictEqual(asked, ['latest', '0x309', '0x309']);
  // step 1 (tick 50) holds the first change, and word 1's step is the next one: 511
  assert.strictEqual(V.up[0].net, -250000); near(V.up[0].s, 1.0001 ** 25); assert.strictEqual(V.up[V.up.length - 1].net, null);
  global.rpcBatch = async () => null; assert.strictEqual(await G.pgRead([P]), null);

  // 8. the words on the page, for a losing case, a good one and a coin that takes a cut
  const els = {}, el = (id) => els[id] || (els[id] = { innerHTML: '', open: true, addEventListener() {}, classList: { toggle() {} } });
  const ctx = vm.createContext({ console, Math, Number, Date, setInterval: () => 0, clearInterval() {}, $: el, cleanLabel, forkLabel, state: { selectedAddress: T }, contractChecks: {}, getTokenMeta: () => ({ symbol: '<b>EVIL' }) });
  vm.runInContext(read('js/lazy-price-gaps.js'), ctx); const run = (c) => vm.runInContext(c, ctx);
  const page = (gap, tax, danger) => { ctx.gap = gap; ctx.tx = tax; ctx.contractChecks[T] = danger ? { verdict: { lvl: 'danger' } } : undefined; ctx.T = T;
    run(`{ const toks = pgList().toks; toks.set(T, { a: T, dec: 18, sym: '<b>EVIL' }); const A = { a: '0x1', dex: 'PulseX v1', keep: 0.9971, t0: PG_PLS, t1: T, x: 1e29, y: 1e29, ok: true }, B = { ...A, a: '0x2', dex: '9mm v2', keep: 0.9975, y: 1e29 * (1 - gap) }, tax = new Map([[T, tx]]), pools = [A, B];
      const rows = pgLoops(pools, T).map((l) => pgScore({ l, u: 5e-24, e: pgEnds(l, T, new Map([[PG_PLS, 5e-24]]), toks) }, tax, 0.001, 100)).sort((a, b) => b.score - a.score);
      Object.assign(PG, { mode: 'one', tok: T, busy: false, R: { rows, tax, toks, block: 28447977, gasUsd: 0.001, readAt: Date.now(), pools: 2, tried: 2 } }); pgDraw(); }`); return els['pg-out'].innerHTML; };
  const none = { buy: 0, sell: 0 }, text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  let h = page(0.002, none); assert(/Nothing worth doing right now\. The closest one would lose \$0\.\d\d on \$100\./.test(text(h)), text(h).slice(0, 400)); assert(/You would lose/.test(h) && !/<b>EVIL/.test(h) && /not an offer/.test(h) && /gone one block later/.test(h));
  h = page(0.1, none); assert(/A gap would leave \$[\d.]+ on \$[\d,.]+, if nobody gets there first/.test(text(h)) && /Best amount/.test(h));
  h = page(0.1, { buy: 0.06, sell: 0.06 }); assert(/Nothing worth doing/.test(h) && /takes a cut each time/.test(h) && /takes its own cut/.test(h));
  assert(/couldn't measure whether/.test(page(0.1, null))); assert(/serious warning/.test(page(0.1, none, true)));
  const all = read('js/lazy-price-gaps.js') + read('js/12j-price-gaps.js'); assert(!/free money|guarantee|risk[- ]free|arbitrage/i.test(all)); assert(!/eth_send|eth_sign|personal_sign/.test(all)); assert(!read('index.html').includes('lazy-price-gaps'), 'the big part is only loaded when opened');
  console.log('price gaps: real past trades, sums, tax, V3 ranges, ways round, one block, words OK');
})().catch((e) => { console.error(e); process.exit(1); });
