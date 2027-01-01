// The swap calculator (js/15d-swap-calc.js). Run: node test/swap-calc.test.js
const assert = require('node:assert/strict');
const { swcCut, swcBoth, swcBest, swcCompare, swcCost, swcBreakEven, swcAmt, swcPct } = require('../js/15d-swap-calc.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
// a made-up pool: 1,000,000 PLS against 500,000 tokens, PulseX's formula
const pool = (x, a = 1e6, b = 5e5) => { const n = x * 0.9971; return b * n / (a + n); };

assert.equal(swcBest([{ out: 0, hops: 1 }, { out: 5, hops: 2 }, { out: 4, hops: 1 }]).out, 5);
assert.equal(swcBest([{ out: 0, hops: 1 }]), null);
// a tiny trade costs the fee and nothing else; a trade 10% the size of the pool moves the price as the formula says
const tiny = { out: pool(1e-3), keep: 0.9971 }, c0 = swcCost(1, { out: pool(1), keep: 0.9971 }, 1e-3, tiny), c1 = swcCost(1e5, { out: pool(1e5), keep: 0.9971 }, 1e-3, tiny);
near(c0.loss, 0.0029, 2e-6); near(c0.move, 0, 2e-6);
near(c1.loss, 1 - pool(1e5) / 1e5 / 0.5, 1e-6); near(c1.fee, 0.0029); near(c1.fee + c1.move, c1.loss);
// two pools: the fee twice
const two = { out: 0.9971 ** 2, keep: 0.9971 ** 2 }; near(swcCost(1, two, 1, two).fee, 1 - 0.9971 ** 2);
assert.equal(swcCost(1, two, 1, { out: 0, keep: 1 }), null, 'no tiny quote on that route: no cost claimed');
// each exchange once, by its best route; the ones with nothing left out
assert.deepEqual(swcCompare([{ name: 'PulseX', out: 50 }, { name: 'Liberty', out: 100 }, { name: 'PulseX', out: 80 }, { name: '9mm', out: 0 }]).map((x) => [x.name, x.out, +x.less.toFixed(3)]), [['Liberty', 100, 0], ['PulseX', 80, 0.2]]);
assert.equal(swcCost(1, null, 1, tiny), null); assert.equal(swcCost(0, tiny, 1, tiny), null);
// 1% lost each way: the price has to rise 2.03%; nothing can win back a total loss
near(swcBreakEven(0.01, 0.01), 1 / 0.9801 - 1); assert.equal(swcBreakEven(1, 0.1), null);
assert.equal(swcPct(0.9993), 'over 99%'); assert.equal(swcPct(1), '100%'); assert.equal(swcPct(0.052), '5.2%'); assert.equal(swcAmt(1234567), '1.23M'); assert.equal(swcAmt(2500), '2,500'); assert.equal(swcAmt(0.0123456), '0.01235');
// a token that keeps 5% of every buy and every sale (pTGC, measured on recent trades): 1 Jan 2027 the calculator said $99.61 back on $100, the Token check beside it $94.23
const fee5 = { buy: 0.05, sell: 0.05 };
assert.equal(swcCut(fee5, true), 0.05); assert.equal(swcCut({ buy: null, sell: 0.05 }, true), null, 'too few buys to measure: not known, never 0'); assert.equal(swcCut(null, true), null); assert.equal(swcCut({ buy: 0, sell: 0 }, false), 0);
near(swcBoth(0.0039, 0.05), 1 - 0.9961 * 0.95); near(swcBoth(0.02, null), 0.02); near(swcBreakEven(swcBoth(0.0039, 0.05), swcBoth(0.0083, 0.05)), 1 / (0.9961 * 0.9917 * 0.9025) - 1);
// the page itself: a stand-in page, a pool of its own and a token that keeps 5%
const vm = require('node:vm'), fs = require('node:fs'), src = fs.readFileSync(`${__dirname}/../js/15d-swap-calc.js`, 'utf8');
async function page(side, fee, usd = 100) {
  const out = { innerHTML: '', classList: { add() {}, remove() {} }, querySelector: () => null }, el = { 'swap-calc': { open: true }, 'swc-out': out, 'swc-amt': { value: String(usd) }, 'swc-unit': {} };
  const R = { pls: 1e9, tok: 5e8 }, seen = [], ctx = { $: (i) => el[i], document: { querySelectorAll: () => [] }, state: { selectedAddress: '0xT' }, SC_WPLS: '0xw', STABLE_TOKENS_SET: new Set(), contractChecks: { '0xt': { items: [], fee } }, measuredFee: async () => fee, sleep: async () => {}, cleanLabel: (x) => x, getTokenMeta: () => ({ symbol: 'TAX' }), getLivePriceUsd: (a) => (a === '0xw' ? 1 : 2), rpEsc: (x) => x, dexName: () => 'PulseX', scLevel: (l) => (l < 0.02 ? 'ok' : l < 0.1 ? 'caution' : 'danger'), feePct: (x) => `${+(x * 100).toFixed(1)}%`, setTimeout,
    scRoutes: async () => [{ dex: 'pulsex', tokens: ['0xt', '0xw'], keep: 0.9971 }], scToWei: (x) => BigInt(Math.round(x * 1e9)), scUnits: (b) => Number(b) / 1e9, rpcBatch: async () => ['0x12'],
    scAsk: async (r, w, buying) => { seen.push(Number(w[0]) / 1e9); return w.map((x) => [BigInt(Math.round((buying ? pool(Number(x) / 1e9, R.pls, R.tok) : pool(Number(x) / 1e9, R.tok, R.pls)) * 1e9))]); } };
  vm.createContext(ctx); vm.runInContext(src.replace(/if \(typeof document !== 'undefined'\) bindSwapCalc\(\);/, ''), ctx); vm.runInContext(`swc.side = '${side}'`, ctx); await vm.runInContext('swcRun()', ctx);
  return { html: out.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), seen };
}
(async () => {
  const b = await page('buy', fee5), s = await page('sell', fee5), plain = await page('buy', { buy: 0, sell: 0 }), blind = await page('buy', null);
  assert.match(plain.html, /worth \$99\.71 /); assert.match(b.html, /worth \$94\.72 /, 'a buy: 5% of the coins never arrive'); assert.match(b.html, /own cut, about 5% \$4\.99/); assert.match(b.html, /for what you paid 11%/); near(b.seen[1], pool(100, 1e9, 5e8) * 0.95 * 0.95, 1e-3);
  assert.match(s.html, /worth \$94\.72 /); near(s.seen[0], 47.5, 1e-6, 'a sale: the pool only sees what is left after the cut'); assert.match(s.html, /own cut, about 5% \$5\.00/);
  assert.doesNotMatch(plain.html, /own cut|couldn't measure/); assert.match(blind.html, /couldn't measure whether TAX keeps a cut/);
  console.log('swap-calc: costs, routes and break-even OK');
})().catch((e) => { console.error(e); process.exit(1); });
