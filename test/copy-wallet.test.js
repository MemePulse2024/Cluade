// "Copy a wallet" (js/08n-copy-wallet.js): what counts as a swap, the share sold, the price after the wait, what is left out, and the words.
const assert = require('assert'), fs = require('fs'), path = require('path');
const C = require('../js/08n-copy-wallet.js'), { CWL_W: W, CWL_DAI: DAI, CWL_STABLE } = C;
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); }, near = (a, b, e = 1e-9) => assert(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const id = (c) => `0x${c.repeat(40)}`, ME = id('1'), A = id('a'), B = id('b'), POOL = id('c'), ZERO = id('0'), t32 = (a) => `0x${a.slice(2).padStart(64, '0')}`, hex = (v) => `0x${BigInt(v).toString(16).padStart(64, '0')}`;
const T = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', OUT = '0x7fcf532c15f0a6db0bd6d0e038bea71d30d808c7d98cb3bf7268a95bf5081b65', IN = '0xe1fffcc4923d04b559f4d29a8bfc6cda04eb5b0d3c460751c2402c5c5cc9109c';
const mv = (tok, from, to, v) => ({ address: tok, topics: [T, t32(from), t32(to)], data: hex(v) }), wpls = (topic, v) => ({ address: W, topics: [topic, t32(POOL)], data: hex(v) }), dec = (logs, tx = {}) => C.cwlDecode({ value: '0x0', input: '0x', ...tx }, { logs }, ME);

// ---- one transaction ----
ok('buying with PLS: the PLS sent along is what was paid', () => { const d = dec([wpls(IN, 500), mv(A, POOL, ME, 70)], { value: hex(500) }); assert.deepStrictEqual([d.k, d.sell, d.sold, d.buy, d.got], ['swap', W, 500n, A, 70n]); });
ok('"exactly this much": the PLS handed back was not spent', () => assert.strictEqual(dec([wpls(IN, 400), mv(A, POOL, ME, 70)], { value: hex(500), input: '0xfb3bdb41' }).sold, 400n));
ok('selling for PLS: what was unwrapped at the end', () => { const d = dec([mv(A, ME, POOL, 70), wpls(OUT, 450)]); assert.deepStrictEqual([d.k, d.sell, d.sold, d.buy, d.got], ['swap', A, 70n, W, 450n]); });
ok('sent, received and staked are not swaps', () => { const d = dec([mv(A, ME, B, 70)]); assert.strictEqual(d.k, 'move'); assert.strictEqual(d.out[A], 70n); assert.strictEqual(dec([mv(A, B, ME, 5)]).k, 'move'); });
ok('a pool share made or destroyed is not a swap', () => { assert.strictEqual(dec([mv(A, ME, POOL, 70), mv(B, ZERO, ME, 9)]).k, 'farm'); assert.strictEqual(dec([mv(B, ME, ZERO, 9), mv(A, POOL, ME, 70)]).k, 'farm'); });
ok('a 1% burn on a sale is still a sale', () => assert.strictEqual(dec([mv(A, ME, ZERO, 1), mv(A, ME, POOL, 99), wpls(OUT, 450)]).k, 'swap'));
ok('a little PLS on top is kept as an extra; four tokens are too many', () => { const d = dec([mv(A, ME, POOL, 70), mv(B, POOL, ME, 9)], { value: hex(3) }); assert.deepStrictEqual([d.k, d.sell, d.buy, d.extra], ['swap', A, B, { tok: W, v: 3n, with: 'sell' }]); assert.strictEqual(dec([mv(A, ME, POOL, 1), mv(B, ME, POOL, 1), mv(id('d'), POOL, ME, 1)]).k, 'odd'); });
ok('an address nobody used: nothing, no crash', () => assert.strictEqual(dec([]).k, 'move'));

// ---- the share it sold: today's balance walked back ----
ok('share of the holding: 100 in, 40 sold, 10 sent on, 50 left today', () => { const h = C.cwlHeld([{ h: 'x', tok: A, v: 100n }, { h: 'y', tok: A, v: -40n }, { h: 'z', tok: A, v: -10n }], { [A]: 50n }); assert.strictEqual(h.get(`y:${A}`), 100n); assert.strictEqual(h.get(`x:${A}`), 0n); });
ok('a balance that could not be read is not made up', () => assert.strictEqual(C.cwlHeld([{ h: 'y', tok: A, v: -40n }], {}).size, 0));

// ---- a swap in the pools, by hand ----
const F = 1 - 0.0029, one = (x, i, o) => x * F * o / (i + x * F);
const pA = { id: 'pa', a: A, b: W }, pD = { id: 'pd', a: W, b: DAI };
ok('one pool: 0.29% fee and the push of your own amount', () => { const q = C.cwlQuote([pA], { pa: [1000, 1000] }, W, A, 100); near(q.out, 99.71 * 1000 / 1099.71); near(q.fair, 100); });
ok('dollars go through PLS: both pools are paid', () => near(C.cwlQuote([pA, pD], { pa: [1000, 1000], pd: [5000, 500] }, DAI, A, 10).out, one(one(10, 500, 5000), 1000, 1000)));
ok('the better of two pools', () => near(C.cwlQuote([pA, { id: 'p2', a: W, b: A }], { pa: [1000, 1000], p2: [1000, 2000] }, W, A, 10).out, one(10, 1000, 2000)));
ok('a pool that is empty, or was not there yet: no price', () => { assert.strictEqual(C.cwlQuote([pA], { pa: [0, 0] }, W, A, 10), null); assert.strictEqual(C.cwlQuote([pA], {}, W, A, 10), null); assert.strictEqual(C.cwlQuote([pA], { pa: null }, W, A, 10), null); assert.strictEqual(C.cwlQuote([pA], { pa: [1, 1] }, W, A, 0), null); });
ok('through another token only where the wallet\'s own pool shows the way', () => { const via = { id: 'ab', a: A, b: B }, s = { pa: [1000, 1000], ab: [1000, 1000] }; assert.strictEqual(C.cwlQuote([pA, via], s, W, B, 10), null); near(C.cwlQuote([{ ...pA, via: new Set([A]) }, { ...via, via: new Set([A]) }], s, W, B, 10).out, one(one(10, 1000, 1000), 1000, 1000)); });

// ---- the copy, in PLS, in a pool so deep that only the fee is left ----
const deep = (px, tok = 'pa') => ({ [tok]: [1e15, 1e15 * px] }), pools = [pA], core = new Set([A]), opt = { amt: 100, unit: 'pls', core, days: 90 };
const buy = (px, x = {}) => ({ id: `b${px}`, sell: W, sold: 1e6, buy: A, got: 1e6, part: 0, before: null, after: deep(px), ...x }), sell = (px, part, x = {}) => ({ id: `s${px}`, sell: A, sold: 5, buy: W, got: 5, part, before: null, after: deep(px), ...x });
ok('bought at 1, half sold at 2, the rest worth 0.5 now: 100 became 125, less the fees', () => {
  const r = C.cwlRun([buy(1), sell(2, 0.5)], pools, deep(0.5), opt);
  near(r.back, 100 * F * F, 1e-6); near(r.left, 25 * F * F, 1e-6); near(r.end, 125 * F * F, 1e-6); near(r.hold, 50 * F * F - 100, 1e-6); assert.deepStrictEqual([r.buys, r.sells, r.copied, r.put, r.tied], [1, 1, 2, 100, 100]);
});
ok('the size of the wallet\'s own buy changes nothing: its share does', () => { const a = C.cwlRun([buy(1), sell(2, 0.25)], pools, deep(1), opt), b = C.cwlRun([buy(1, { sold: 1e9, got: 1e9 }), sell(2, 0.25, { sold: 2.5e8 })], pools, deep(1), opt); near(a.end, b.end); });
ok('the wallet\'s own price is never used', () => near(C.cwlRun([buy(4, { got: 9e9 })], pools, deep(4), opt).ret, (F * F - 1) * 100, 1e-6));
ok('money that came back is used again: two rounds of 100 tie up 100 and a bit', () => { const r = C.cwlRun([buy(1), sell(1, 1), buy(1), sell(1, 1)], pools, deep(1), opt); assert.strictEqual(r.put, 200); near(r.tied, 100 + 100 * (1 - F * F), 1e-6); assert.strictEqual(r.left, 0); });
ok('a token that keeps 5% both ways', () => near(C.cwlRun([buy(1, { cutBuy: 0.05 }), sell(1, 1, { cutSell: 0.05 })], pools, deep(1), opt).end, 100 * F * F * 0.95 * 0.95, 1e-6));
ok('the pool was emptied: the sale brings nothing', () => { const r = C.cwlRun([buy(1)], pools, { pa: [0, 0] }, opt); assert.strictEqual(r.end, 0); assert.strictEqual(r.ret, -100); });
ok('one token for another: sells its share of the first, puts the usual amount in the second', () => { const p = [pA, { id: 'pb', a: B, b: W }], s = { ...deep(1), pb: [1e15, 1e15] }, r = C.cwlRun([buy(1, { after: s }), { id: 'x', sell: A, sold: 1, buy: B, got: 1, part: 1, after: s }], p, s, { ...opt, core: new Set([A, B]) }); assert.deepStrictEqual([r.buys, r.sells, r.copied, r.put], [2, 1, 2, 200]); near(r.end, 200 * F * F, 1e-6); });

// ---- what is left out ----
ok('left out, each for its own reason', () => {
  const r = C.cwlRun([sell(1, 1), { id: 'd', sell: W, sold: 1, buy: DAI, got: 1, part: 0, after: deep(1) }, { id: 'n', sell: W, sold: 1, buy: B, got: 1, part: 0, after: deep(1) }, buy(1), buy(1, { after: null })], pools, deep(1), { ...opt, odd: 2, unread: 1 });
  assert.deepStrictEqual(r.why, { base: 1, old: 1, pool: 1, away: 0, odd: 2, late: 1, unread: 1 }); assert.strictEqual(r.copied, 1); assert.strictEqual(r.missing, 4); assert.strictEqual(r.tone, 'gaps'); assert.strictEqual(C.cwlLeft(r).length, 6);
});
ok('it got 50% more than PulseX would have given: another exchange, so not copied', () => { const at = { before: deep(1), sold: 100 }; assert.strictEqual(C.cwlRun([buy(1, { ...at, got: 150 })], pools, deep(1), { ...opt, core: new Set() }).why.away, 1); assert.strictEqual(C.cwlRun([buy(1, { ...at, got: 99.7 })], pools, deep(1), { ...opt, core: new Set() }).why.away, 0); });
ok('PLS on top: a fee when small, not a plain swap when it is half of the trade', () => { const p = [pA, pD], s = { ...deep(1), pd: [1e15, 1e15] }, t = (v) => ({ id: 'e', sell: A, sold: 100, buy: DAI, got: 100, part: 1, after: s, extra: { tok: W, v, with: 'sell' } }); assert.strictEqual(C.cwlRun([buy(1, { after: s }), t(3)], p, s, opt).sells, 1); assert.strictEqual(C.cwlRun([buy(1, { after: s }), t(90)], p, s, opt).why.odd, 1); });

// ---- the answer ----
const many = (k, px, now, o = {}) => C.cwlRun(Array.from({ length: k }, () => buy(px)), pools, deep(now), { ...opt, ...o });
ok('too early to tell: under 10 buys or under 14 days', () => { assert.strictEqual(many(9, 1, 2).tone, 'few'); assert.strictEqual(many(10, 1, 2, { days: 13 }).tone, 'few'); assert.strictEqual(many(10, 1, 0.5).tone, 'lose'); });
ok('no answer when most of it was sent on or staked', () => { const r = many(12, 1, 2, { moved: new Map([[A, 0.8]]) }); assert.strictEqual(r.tone, 'gaps'); assert(/80% of what it bought left/.test(C.cwlSay(r, {}).text)); });
ok('ahead on one token is not called a win', () => { const r = many(12, 1, 2); assert.strictEqual(r.tone, 'mixed'); assert.strictEqual(C.cwlSay(r, { amt: '', put: '', end: '', mins: 5, pct: String, unit: 'pls' }).title, 'Ahead, on a single token'); });
ok('ahead with and without its best token: ahead', () => { const p = [pA, { id: 'pb', a: B, b: W }], s = { ...deep(1), pb: [1e15, 1e15] }, r = C.cwlRun(Array.from({ length: 12 }, (_, i) => buy(1, { after: s, buy: i % 2 ? A : B })), p, { ...deep(2), pb: [1e15, 1.5e15] }, { ...opt, core: new Set([A, B]) }); assert.strictEqual(r.tone, 'win'); assert(/luck could explain it/.test(C.cwlSay(r, { amt: '', put: '', end: '', mins: 5, pct: String, unit: 'pls' }).text)); });
ok('nothing bought: says so, no numbers', () => { const r = C.cwlRun([sell(1, 1)], pools, deep(1), opt); assert.strictEqual(r.tone, 'none'); assert(/only sold tokens it already had/.test(C.cwlSay(r, {}).text)); assert.strictEqual(C.cwlRun([], pools, deep(1), opt).tone, 'none'); });
ok('the post: address masked, inside 280, costs and the warning in it', () => { const addr = `0x${'9d09a1b2c3'.repeat(4)}`, r = many(140, 1, 0.5), t = C.cwlPost(r, { addr, amt: '$100,000', mins: 60, days: 90, unit: 'usd', pct: (v) => `${v.toFixed(1)}%`, url: 'https://garage369.win/#copy' }); assert(t.includes('0x9d09…b2c3') && !t.includes(addr)); assert(/after costs/.test(t) && /already won/.test(t)); assert([...t.replace(/https:\S+/, 'u'.repeat(23))].length <= 280, t); });
ok('pDAI is not a dollar coin here', () => assert(!CWL_STABLE.includes('0x6b175474e89094c44da98b954eedeac495271d0f') && CWL_STABLE.length === 3));
ok('the wait is never shorter than it says: 6 blocks of 10 seconds or more', () => assert.strictEqual(C.CWL_MIN, 6));
ok('nothing about the address is saved or put in a link', () => { const s = fs.readFileSync(path.join(__dirname, '../js/08n-copy-wallet.js'), 'utf8'); assert(!/localStorage|idbPut/.test(s)); assert(/\/#copy`/.test(s)); });
console.log(`${n} checks passed`);
