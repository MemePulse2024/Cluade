// "Liquidity in and out" and "Biggest liquidity moves" (js/06e-liquidity-moves.js). Run: node test/liquidity-moves.test.js
// Real records of 30 and 31 December 2026, shortened; the amounts were checked against the coins that really moved in each transaction.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = (f) => fs.readFileSync(path.join(__dirname, '../js/' + f), 'utf8'), near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const LP_TOPICS = { v3: ['0x7a53080ba414158be7ec69b987b5fb7d07dee101fe85488f0853ae16239d0bde', '0x0c396cd989a39f4459b5fa1aed6a9a8dcdbc45908acfd67e028cd568da98982c'], v2: ['0x4c209b5fc8ad50758f13e2e1088ba56a560dff690a1c6fef26394f4c03821c4f', '0xdccd412f0b1252819cb1fd330b93224ca42612892bb3f4f789976e6d81936496'] };
for (const t of [...LP_TOPICS.v3, ...LP_TOPICS.v2]) assert.ok(src('06b-other-dexes.js').includes(t), 'the same four records as js/06b');
Object.assign(globalThis, require('../js/02c-pool-liquidity.js'), { LP_TOPICS });
const { lqmLogs, lqmRecords, lqmUsd, lqmRows, lqmTell, lqmSum, lqmShare, lqmShareText, lqmBare, lqmBiggest, lqmFlat, lqmFake, LQM_COINS } = require('../js/06e-liquidity-moves.js');
const PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', PLSX = '0x95b303987a60c71504d99aa1b13b4da07b0790ab', DAI = '0xefd766ccb38eaf1dfd701853bfce31359239f305';
const VSD = '0xa54c05ebba92fa461003abee4cb3b2027e293af6', PCOCK = '0xc10a4ed9b4042222d69ff0b374eddd47ed90fc1f', px = { [PLS]: 0.000004625, [HEX]: 0.001071, [PLSX]: 0.000003069, [DAI]: 1, [PDAI]: 0.001112 };
const log = (topic, data, tx, address = '0x475e1f945427cc02bfb2d76f111c5541413505c0') => ({ topics: [topic], data, transactionHash: tx, blockNumber: '0x1b1f3b7', address }), W = (...n) => '0x' + n.map((x) => BigInt(x).toString(16).padStart(64, '0')).join('');

// ---- the chain's records
const real = log(LP_TOPICS.v3[1], '0x000000000000000000000000000000000000000000065b54abdb6012d72154a4000000000000000000000000000000000000000000020744931a3e82068ecdf00000000000000000000000000000000000000000000000000000000000000000', '0x0217');
let [e] = lqmLogs([real]); near(e.a0 / 1e18, -2452173.183059759); assert.equal(Math.abs(e.a1), 0); assert.equal(e.v3, true); assert.equal(e.block, 28439479);
assert.equal(lqmLogs([log(LP_TOPICS.v3[1], W(0, 0, 0), '0x37c9')]).length, 0, 'a V3 "Burn" of nothing only updates the fees');
assert.equal(lqmLogs([log('0x70935338e69775456a85ddef226c395fb668b63fa0115f5f20610b388e6ca9c0', W(1, 5, 6), '0x1')]).length, 0, 'fees or money being paid out ("Collect") is not a second removal');
assert.equal(lqmLogs([{ ...real, removed: true }]).length, 0, 'a record the chain took back'); assert.deepEqual(lqmLogs(null), []);
[e] = lqmLogs([log(LP_TOPICS.v3[0], W(0, 9, 40, 50), '0x2')]); assert.deepEqual([e.a0, e.a1], [40, 50], 'a V3 deposit has the sender and the position first');
[e] = lqmLogs([log(LP_TOPICS.v2[0], '0x000000000000000000000000000000000000000000011bb6956d8b8cb175dff10000000000000000000000000000000000000000036223dfc27251defcea72ea', '0x488f')]); assert.ok(e.a0 > 0 && e.a1 > e.a0 && !e.v3);
// PulseX's own records; the ones without amounts (a removal still being written) are left out
const rec = (id, a0, a1, t0 = VSD, t1 = DAI, pool = '0x5605') => ({ timestamp: '1798664395', amount0: a0, amount1: a1, transaction: { id, block: '28441906' }, pair: { id: pool, token0: { id: t0, symbol: 'VSD' }, token1: { id: t1, symbol: 'DAI' } } });
const vsd = lqmRecords([rec('0x5127', '9270.191536915512', '9251.581405910378'), rec('0x9', '0', '0'), rec('0x8', null, null)], -1, 'V2'); assert.equal(vsd.length, 1); near(vsd[0].a0, -9270.191536915512);

// ---- dollars: 9,251.58 DAI came out, and the VSD half is worth the same = $18,503.16
near(lqmUsd(-9270.19, -9251.581405910378, vsd[0], px), 18503.162811820756);
near(lqmUsd(1000, 200, { t0: HEX, t1: DAI }, px), 1.071 + 200);                                              // two well-known coins: just their sum
assert.equal(lqmUsd(5, 6, { t0: VSD, t1: PCOCK }, px), null, 'no well-known coin: no price, not a guess');
// V3, both coins: 100 DAI and 1,000 of a coin the pool itself prices at 0.05 = $50 more. At 5 it would be $5,000: never more than the DAI
near(lqmUsd(100, 1000, { t0: DAI, t1: VSD, v3: true }, px, 20), 150); near(lqmUsd(100, 1000, { t0: DAI, t1: VSD, v3: true }, px, 0.2), 200); near(lqmUsd(1000, 100, { t0: VSD, t1: DAI, v3: true }, px, 0.05), 150);
assert.equal(lqmUsd(0, 1e12, { t0: DAI, t1: VSD, v3: true }, px, 0.2), 0, 'only a made-up coin: no money, whatever its price says');
near(lqmUsd(100, 1000, { t0: DAI, t1: VSD, v3: true }, px), 100);                                             // the pool's price didn't arrive: only what is sure
const pd = lqmUsd(-2452173.183059759, 0, { t0: PDAI, t1: PCOCK, v3: true }, px); near(pd, 2726.8165795624524 * 460000 / (460000 + 2726.8165795624524)); assert.ok(pd < 2800, 'pDAI is not $1');

// ---- what people did
const ev = (tx, pool, a0, a1, x = {}) => ({ tx, pool, a0, a1, t: 100, block: 10, t0: HEX, t1: DAI, v3: true, ...x }), tell = (list, rates) => lqmTell(lqmRows(list, px, rates));
let r = tell(vsd); assert.deepEqual([r.length, r[0].kind], [1, 'remove']); near(r[0].usd, 18503.16281182);
// a real price range change: 9mm HEX/PLSX, HEX out and PLSX in, a few cents apart. Nothing left, nothing arrived
r = tell([ev('0x5d96', 'p', -60412.05, -42.69, { t1: PLSX }), ev('0x5d96', 'p', 28690.58, 10993967.55, { t1: PLSX })]); assert.deepEqual([r.length, r[0].kind, r[0].net], [1, 'range', 0]); near(lqmSum(r).net, 0);
// taken out and put back smaller: the difference did leave
r = tell([ev('0xa', 'p', 0, -1000), ev('0xa', 'p', 0, 400)]); assert.deepEqual([r[0].kind, r[0].usd], ['remove', 600]);
// from one pool to another in one transaction: a move of 900, and 100 really taken out
r = tell([ev('0xb', 'old', 0, -1000), ev('0xb', 'new', 0, 900)]); assert.equal(r.length, 1); assert.deepEqual([r[0].kind, r[0].usd, r[0].net], ['move', 900, -100]);
assert.deepEqual(lqmSum(r), { added: 0, removed: 100, moved: 900, blank: 0, net: -100 });
// in and out again exactly, in one transaction: nothing happened
assert.equal(tell([ev('0xc', 'p', 5, 7), ev('0xc', 'p', -5, -7)]).length, 0);
// only the little-known coin of a V3 pool: out is told as out although it counts as $0
r = tell([ev('0xd', 'p', 0, -5000, { t0: DAI, t1: VSD })]); assert.deepEqual([r[0].kind, r[0].usd], ['remove', 0]); assert.equal(lqmBare(r[0].rows[0], VSD), 5000); assert.equal(lqmBare(r[0].rows[0], DAI), 0, 'told on the page of the coin that moved');
r = tell([ev('0xd', 'p', 0, 5000, { t0: DAI, t1: VSD })]); assert.equal(r[0].kind, 'add');
r = tell([ev('0xe', 'p', -5, -6, { t0: PCOCK, t1: VSD })]); assert.deepEqual([r[0].kind, r[0].usd], ['remove', null]); assert.deepEqual(lqmSum(r), { added: 0, removed: 0, moved: 0, blank: 1, net: 0 }, 'without a price: counted, never added in');
r = lqmTell([{ ...ev('0x1', 'p', 1, 1), usd: 1, in: true, t: 5 }, { ...ev('0x2', 'p', 1, 1), usd: 1, in: true, t: 9 }]); assert.deepEqual(r.map((x) => x.t), [9, 5], 'newest first');

// ---- how much of the pool
const row = { ...vsd[0], ...lqmRows(vsd, px)[0] }; let s = lqmShare(row, [20713.916024215752, 20672.33234287487]); near(s.part, 0.44753447518461154); assert.equal(lqmShareText(row, s), 'That was 45% of this pool. After that, selling there moved the price more.');
const v3 = { ...ev('0x1', 'p', 0, -8, { t0: DAI, t1: PCOCK }), s0: 'DAI', s1: 'PCOCK' };
assert.equal(lqmShare({ ...v3, usd: 0, out: true }, [50, 10], 0), null, 'none of the DAI went: no share of the money');
assert.equal(lqmShareText({ ...v3, a0: -4 }, lqmShare({ ...v3, a0: -4, usd: -8, out: true }, [50, 10], 0)), 'That was 8% of the DAI in this pool.');
const big = lqmRows([ev('0x98', 'p', 12688.07326162, 57589.35992866405, { v3: false, t1: VSD })], px)[0]; assert.equal(lqmShareText(big, lqmShare(big, [2188.78620049, 9934.58925620345])), 'Made this pool 6.8 times as big.');
assert.equal(lqmShareText({ ...big, s1: 'USDC' }, { put: true, part: 4985000, coin: 1 }), 'The pool was all but empty before it.', 'not "4985001 times as much USDC"');
assert.equal(lqmShareText(big, lqmShare(big, [100000, 1])), 'Made this pool 13% bigger.'); assert.equal(lqmShareText(big, lqmShare(big, [1e7, 1])), '');
assert.equal(lqmShareText(big, lqmShare(big, [0, 0])), 'The first money in this pool: a new pool.'); assert.equal(lqmShare(big, [0, null]), null, 'half an answer proves no new pool'); assert.equal(lqmShare(big, [null, null]), null); assert.equal(lqmShare(big, null), null);
assert.equal(lqmShare({ ...row, a0: -1e6 }, [1000, 1]).part, 1, 'never more than all of it');

// ---- the whole chain: one line per wallet
const R = (who, pool, usd, a = 1) => ({ ...ev('0x' + who + pool + usd, pool, Math.sign(usd) * a, Math.sign(usd) * a), who, usd });
let L = lqmBiggest([R('a', '1', 1000), R('a', '1', -900), R('b', '1', -5000), R('b', '2', -700), R('b', '3', 600), R('c', '1', null), R('d', '1', 100)], 250, 10);
assert.deepEqual(L.map((x) => [x.who, x.usd, x.times, x.more, x.moreUsd]), [['b', -5000, 1, 1, 700], ['b', 600, 1, 0, 0]], 'in and out again is $100, not $1,900; the same wallet adding is its own line');
L = lqmFlat([{ ...ev('0xb', 'old', 0, -1000), usd: -1000, out: true }, { ...ev('0xb', 'new', 0, 900), usd: 900, in: true }]); assert.equal(L.length, 1); assert.deepEqual([L[0].pool, L[0].usd], ['old', -100]); near(L[0].a1, -100);
// a record anybody can write: "a million came out" of a pool that held ten
assert.equal(lqmFake({ usd: -1e6, a0: -1e6, a1: 0, had: [10, 5] }), true); assert.equal(lqmFake({ usd: -9, a0: -10, a1: -5, had: [10, 5] }), false); assert.equal(lqmFake({ usd: -9, a0: -10, a1: 0, had: [null, 5] }), false, 'no answer is no proof'); assert.equal(lqmFake({ usd: 50, a0: 99, a1: 0, had: [0, 0] }), false);

// ---- the little program that asks 600 pools for their two coins (LQM_COINS), from its source
const OP = { ADD: 1, SUB: 3, GT: 17, ISZERO: 21, SHL: 27, SHR: 28, CODESIZE: 56, CODECOPY: 57, POP: 80, MLOAD: 81, MSTORE: 82, JUMP: 86, JUMPI: 87, STATICCALL: 250, RETURN: 243, DUP1: 128, DUP2: 129, DUP4: 131, DUP5: 132, SWAP1: 144, SWAP2: 145 };
const ask = (sel) => `${sel} 0xe0 SHL 0x00 MSTORE  0x00 0x20 MSTORE  0x20 0x20 0x04 0x00 DUP5 0xc350 STATICCALL POP  0x20 MLOAD 0x60 SHL DUP4 MSTORE  SWAP2 0x14 ADD SWAP2`;   // ask one pool, write 20 bytes of its answer (nothing if it doesn't answer)
const SOURCE = `0x81 @end   loop: DUP1 CODESIZE GT ISZERO @done JUMPI   0x20 DUP2 0x00 CODECOPY 0x00 MLOAD 0x60 SHR
  ${ask('0x0dfe1681')}  ${ask('0xd21220a7')}  POP 0x14 ADD @loop JUMP   done: POP 0x80 SWAP1 SUB 0x80 RETURN`;   // 0x80 stays zero: an answer that is stored as a contract may not start with 0xEF
const out = [], at = {}, fix = [];
for (const t of SOURCE.trim().split(/\s+/)) { if (t.endsWith(':')) { at[t.slice(0, -1)] = out.length; out.push(91); } else if (t[0] === '@') { out.push(97, 0, 0); fix.push([out.length - 2, t.slice(1)]); } else if (t.startsWith('0x')) { const b = Buffer.from(t.slice(2), 'hex'); out.push(95 + b.length, ...b); } else { assert.ok(t in OP, t); out.push(OP[t]); } }
at.end = out.length; for (const [i, k] of fix) { out[i] = at[k] >> 8; out[i + 1] = at[k] & 255; }
assert.equal('0x' + Buffer.from(out).toString('hex'), LQM_COINS);

// ---- on the page: nothing is read until a fold is opened, and another token closes them
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8'); for (const id of ['lqm', 'apl', 'lqm-big']) { assert.match(html, new RegExp(`<details id="${id}"`)); assert.doesNotMatch(html, new RegExp(`<details id="${id}"[^>]* open`)); }
assert.match(src('06-orderflow.js'), /lqmFollow\(tLow\)/); assert.doesNotMatch(src('06e-liquidity-moves.js').replace(/amountUSD_gt|\/\/.*/g, ''), /amountUSD|reserveUSD/, 'nobody else\'s dollar figures');
console.log('liquidity-moves: all checks passed');
