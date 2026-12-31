// Keeping data/hex-chain.json fresh on the visitor's phone (js/12i-hex-top-up.js). Run: node test/hex-top-up.test.js
// With LIVE=1 it also asks PulseChain's HEX records and the HEX contract what changed since the real file.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'); Object.assign(globalThis, require('../js/12c-hex-stakes.js'), { HEX_C: '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39' });
const S = require('../js/08n-stake-or-hold.js'), { hbdSplit, hbdPast } = require('../js/12h-hex-big-dates.js'); Object.assign(globalThis, { stkLater: S.stkLater });
const X = require('../js/12i-hex-top-up.js'), ZERO = 1575331200, DAY = 86400, at = (d, h = 0) => ZERO + d * DAY + h * 3600, B = 1e9;

// ---- days, and how old the file is
assert.equal(X.hxtDay(at(2585, 23)), 2585); assert.equal(X.hxtAge({ made: '2026-12-31' }, Date.UTC(2026, 11, 31, 23) / 1000), 0); assert.equal(X.hxtAge({ made: '2026-12-31' }, Date.UTC(2027, 0, 10) / 1000), 10); assert.equal(X.hxtAge({ made: '2026-12-31' }, Date.UTC(2026, 11, 1) / 1000), 0, 'a phone whose clock is behind');

// ---- a small made-up world: 600B staked; 33B due on day 2652 (one stake), 33B on 3017 (one stake), 16B on 7453 (many)
const F = { made: '2026-12-31', block: 1000, big: { locked: 600 * B, days: [{ day: 2652, hex: 33 * B, n: 3, one: true }, { day: 3017, hex: 33 * B, n: 5, one: true }, { day: 7453, hex: 16 * B, n: 200, one: false }], few: { n: 2, owners: 1, hex: 66 * B } } };
const st = (hex, startDay, days, end) => ({ h: String(Math.round(hex * 1e8)), d: String(days), t: String(at(startDay, 5)), e: end ? { t: String(end) } : null });       // started on startDay: due on startDay + 1 + days
const ans = (on, off, number = 2000) => ({ on, off, _meta: { block: { number, timestamp: at(2700) } } });
let T = X.hxtTake(F, ans([], []), 600 * B); assert.deepEqual(T, { file: 1000, to: at(2700), on: [], off: [], locked: 600 * B });
assert.deepEqual(X.hxtBig(F, T), { ...F.big, gone: [] }, 'nothing changed: the file as it is');
// taken out on time, taken out early, and a stake that came and went (it has an end, so it isn't added)
T = X.hxtTake(F, ans([st(5 * B, 2600, 20, at(2625))], [st(33 * B, 2286, 365, at(2654, 3)), st(33 * B, 2651, 365, at(2660))]), 534 * B); assert.equal(T.on.length, 0);
let R = X.hxtBig(F, T); assert.deepEqual(R.days.map((x) => x.day), [7453]); assert.deepEqual(R.gone.map((x) => [x.hex / B, x.day, x.early]), [[33, 2652, false], [33, 3017, true]]); assert.equal(R.few, null, 'the very large stakes changed: the old count of them goes');
// a new 10B stake on its own day, 4B + 4B sharing a day, 3B on a day of its own (under 1%), 1B onto a day the file has
T = X.hxtTake(F, ans([st(10 * B, 2600, 899), st(4 * B, 2600, 999), st(4 * B, 2601, 998), st(3 * B, 2600, 1099), st(1 * B, 2600, 4852)], []), 622 * B); R = X.hxtBig(F, T);
assert.deepEqual(R.days.map((x) => [x.day, x.hex / B, x.n, x.one, !!x.least]), [[2652, 33, 3, true, false], [3017, 33, 5, true, false], [3500, 10, 1, true, true], [3600, 8, 2, false, true], [7453, 17, 201, false, false]]);
assert.ok(R.days.every((x) => !('max' in x))); assert.equal(F.big.days[2].hex, 16 * B, 'the file itself is never changed');
// a second big stake on a "one stake" day: no longer nearly all one
T = X.hxtTake(F, ans([st(30 * B, 2600, 51)], []), 630 * B); R = X.hxtBig(F, T); assert.deepEqual([R.days[0].hex / B, R.days[0].one], [63, false]);
// part of a day taken out: it stays while 1% or more is left, goes below that
T = X.hxtTake(F, ans([], [st(9 * B, 2600, 4852, at(2690))]), 591 * B); assert.equal(X.hxtBig(F, T).days.at(-1).hex / B, 7); T = X.hxtTake(F, ans([], [st(11 * B, 2600, 4852, at(2690))]), 589 * B); assert.equal(X.hxtBig(F, T).days.length, 2);
// a due day that has come: still there = "hadn't been taken out yet", and a day the records haven't reached = "we haven't read the chain since"
const split = (today, to) => { const s = hbdSplit({ made: new Date(to * 1000).toISOString(), big: X.hxtBig(F, X.hxtTake(F, ans([], []), 600 * B)) }, today); return [s.left.length, s.since.length, s.next.length]; };
assert.deepEqual(split(2700, at(2700)), [1, 0, 2]); assert.deepEqual(split(2700, at(2640)), [0, 1, 2]);

// ---- answers that can't be trusted add nothing
assert.equal(X.hxtTake(F, ans([], []), 560 * B), null, 'the contract says 40B less is staked than these changes explain'); assert.equal(X.hxtTake(F, ans([], []), 0), null, 'no answer from the contract');
assert.equal(X.hxtTake(F, ans([], [], 999), 600 * B), null, 'records that stop before the file'); assert.equal(X.hxtTake(F, undefined, 600 * B), null); assert.equal(X.hxtTake(F, { on: [], off: null, _meta: { block: { number: 2000, timestamp: 1 } } }, 600 * B), null);
assert.equal(X.hxtTake(F, ans(Array(1000).fill(st(6e7, 2600, 10)), []), 660 * B), null, 'a full page may be cut off'); assert.equal(X.hxtTake(F, ans([{ h: 'x', d: '1', t: '1', e: null }], []), 600 * B), null);
assert.match(X.hxtQuery(1000), /blockNumber_gt: "1000", stakedHearts_gte: "6000000000000000"/); assert.doesNotMatch(X.hxtQuery(1000), /stakerAddr|address/i, 'no addresses asked for');
assert.match(hbdPast({ n: 181, lower: 98, others: 1126, othersLower: 631 }, 'Dec 2026'), /^From May 2023 to Dec 2026 there were 181 days/);

// ---- share rates: a day more than the file's block, kept, and checked against the contract
(async () => {
  const log = (t, r) => ({ data: `0x${((BigInt(r) << 40n) | BigInt(t)).toString(16).padStart(64, '0')}` }), G = (r) => `0x${[1n, 0n, BigInt(r)].map((v) => v.toString(16).padStart(64, '0')).join('')}`, made = Math.floor(Date.now() / 1000 / DAY - ZERO / DAY) - 120;
  const file = { block: 1e6, rateTopic: '0xt', from: made - 2, rates: [100, 100, 110] }; let calls = 0, from = 0, now = 130;
  // changed at 06:00 on the day the file was made (after its midnight rate, before its block), and again 10 days later
  globalThis.rpcBatch = async (c) => { calls++; from = parseInt(c[0].params[0].fromBlock, 16); return [[log(at(made, 6), 120), log(at(made + 10, 6), 130)], G(now)]; };
  const start = at(made + 1), L = await X.hxtRates(file, start); assert.ok(1e6 - from >= 8640, 'at least a whole day before the file'); assert.equal(S.stkRateAt(file, L, start), 120, 'not the 110 of the file, nor the 130 of later'); assert.equal(S.stkRateAt(file, L, at(made + 11)), 130);
  await X.hxtRates(file, at(made + 20)); assert.equal(calls, 1, 'kept'); now = 140; await assert.rejects(X.hxtRates({ ...file, block: 2e6 }, start), /network/, 'ends at another rate than the contract holds: not used'); assert.equal(calls, 2, 'another file: asked again');
  globalThis.rpcBatch = async () => null; await assert.rejects(X.hxtRates({ ...file, block: 3e6 }, start), /network/);
  console.log('hex-top-up: all checks passed (LIVE=1 also asks the chain)');
  if (!process.env.LIVE) return;
  const real = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/hex-chain.json'))), post = async (u, b) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json();
  const d = await post('https://graph.pulsechain.com/subgraphs/name/pulsechain/hex', { query: X.hxtQuery(real.block) }), g = await post('https://rpc.pulsechain.com', { jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: HEX_C, data: '0xf04b5fa0' }, 'latest'] }), live = X.hxtTake(real, d.data, Number(hxWords(g.result)[0]) / 1e8);
  assert.ok(live, 'the records and the contract agree'); console.log(`LIVE: ${live.on.length} big stakes started and ${live.off.length} ended since ${real.made}; ${X.hxtBig(real, live).days.length} big dates`);
})().catch((e) => { console.error(e); process.exit(1); });
