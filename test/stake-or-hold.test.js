// "Stake it, hold it or trade it" (js/08n-stake-or-hold.js). Run: node test/stake-or-hold.test.js
// With LIVE=1 it also reads recent real stakes that ended on PulseChain and checks our payout against what the HEX contract paid, to the last heart.
const assert = require('node:assert/strict'), H = require('../js/12c-hex-stakes.js');
const D = require('../js/08c-bt-data.js'), T = require('../js/08l-test-my-trade.js'), M = require('../js/08b-backtest-machine.js'); Object.assign(globalThis, H, D, T, M, { tmtDay: (t) => new Date(t * 1000).toISOString().slice(0, 10),
  rpAmt: (v) => `$${v.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, rpPct: (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}%`, rpCompact: (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : `${(v / 1e3).toFixed(1)}K`) });
const S = require('../js/08n-stake-or-hold.js'), DAY = 86400, ZERO = 1575331200, near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);

// ---- real finished stakes, kept here (no addresses): hearts, days, share rate, first day, day it was ended, then what the contract recorded: shares, payout, penalty
const REAL = [["11377704089020761",29,435442,2204,2233,"2851300523599570","13781896265486","0"],
  ["5028000000000000",7,435409,2200,2207,"1197291370682696","1304411457936","0"],
  ["127533822547078",1,436258,2212,2213,"29258433095332","5496239371","0"],
  ["900000000000000",19,435442,2204,2243,"209970811015266","651029170690","7719865964320"],
  ["7835045979631",200,438287,2231,2237,"1983208337454","1849804679","30830077983"],
  ["1000000000000000",15,435442,2203,2218,"232949273234776","551179667998","0"]];
// the contract's own daily payouts for HEX days 2200 to 2244 (dailyDataRange)
const DAYS = '25c18b1d53dfe941e000017fb478d76a6b9 25c0ce2b077caafe1000017f7a072f793a4 25c02c2b1bf99e36f0000187ef02887664b 25bf608ba8d46706c000017b97351f0ccc1 25bfdaceddeb639060000182aee28f3b7b0 25bda73005c26a98c0000180f83d22eb390 25bfe54153e0bfa560000180f10d883bc2d 25bee978a6f33754a000017f911a9e0091b 25bec2d42f0a50cea000017d088d1e96175 25beb2a29a521374f000017b4c9a19418a6 25bdbed1d456e186e0000182b4e2d824f58 25bd92a2eeffa154d0000193a18070979b6 25bd07939be26080300001d09941bfaf49a 25bd06a38312a0f6c000017cf9a5a5db76b 25bc3d1a0d4933fef0000187d0262174e2e 25bc3848a8b7a268d000017df3f8e62479f 25bbd1c7b5eba1748000017b1aea563e866 25bbad0c4e01365f0000017f72e3ade70f2 25b6c0279db6a196e000019bfb66d85f14d 25b6be65f8a1ba46800001a63e8ef3a99c1 25b2461b903b30d140000237ca5cccf27f8 25ae4bfe3c0ae62e8000019a6f6be9bff62 25ac73cf47847a292000017d1d2dfa64cdf 25a80c37c03a4a65a00001991f8c1e1bcbf 259a39732df91698b00002fd7f9c0452548 2597e210dcfa6f41200001995fc6fde28df 2599117817bd479fb0000182a54fc6c6747 259998cc3deb89305000017d5f1fe295a6c 2599c3eaea6f3c188000017d27bdc02ab95 2598f03b72bbc9c9b000017f81022f706cf 259619481d298cedf0000184f6e99a953cb 25971d5961551e61c000017f97a7478eb90 2597335f738def340000017d4e70a93e229 259666179f84cac4b000017c12c9ab7e113 2595a4e0206eb451c0000184dbfcfe299d6 2595afabb673c9661000017fc85505a9d71 259531262fe37ee33000017bf9425a61f3f 259508cc0897cb44a00001861164c710e79 25956448156c835ab000017b55d2aff6619 259537bfaed9bb166000017eb3c5583356e 2594a3084016bfa28000018ca65f1c00317 25947454403b39f6e000018f56507a9ad94 259472d6798e1c1ff000017b6c0ec4d913a 25946118fae7e0055000017e5d9da2bde82 2594610ea618444c0000017bfbafe25dbf4'.split(' ');
const dd = H.hxDecodeDays(`0x${(32).toString(16).padStart(64, '0')}${DAYS.length.toString(16).padStart(64, '0')}${DAYS.map((w) => w.padStart(64, '0')).join('')}`, 2200);
assert.equal(dd.pay.length, 45);
let onTime = 0; for (const [h, days, rate, first, out, shares, paid, pen] of REAL) {
  const s = S.stkShares(BigInt(h), days, rate).shares; assert.equal(s, BigInt(shares));
  const o = H.hxOutcome({ hearts: BigInt(h), shares: s, lockedDay: first, stakedDays: days, unlockedDay: 0 }, out, dd, null); assert.equal(o.payout, BigInt(paid)); assert.equal(o.rawPenalty, BigInt(pen));
  if (out !== first + days) continue; onTime++;                               // the same through stkRun, which adds the stake to each day's total: so this one is taken out first
  const less = { ...dd, shares: dd.shares.map((x, i) => (i + 2200 >= first && i + 2200 < out ? x - s : x)) }, r = S.stkRun(Number(h) / 1e8, days, ZERO + (first - 1) * DAY, rate, less);
  near(r.earned, Number(paid) / 1e8, 1e-7); near(r.back, (Number(h) + Number(paid)) / 1e8, 1e-5); assert.equal(r.first, first);
}
assert.ok(REAL.length >= 5 && onTime >= 3);

// ---- by hand
const HEART = 100000000n; let x = S.stkShares(1000n * HEART, 1, 100000); assert.equal(x.longer, 0);                                     // one day: no bonus for length
assert.equal(x.shares, 1000n * HEART + 1000n * HEART * 1000n * HEART / (15000000000000000n * 10n));                                       // 1,000 HEX at rate 100000: only the tiny size bonus
x = S.stkShares(1000n * HEART, 1821, 100000); near(x.longer, 100); assert.ok(x.shares >= 2000n * HEART);                                  // 1,820 extra days = twice the shares
near(S.stkShares(1000n * HEART, 5555, 100000).longer, 200); assert.equal(S.stkShares(1000n * HEART, 5555, 100000).shares, S.stkShares(1000n * HEART, 3641, 100000).shares);   // length stops counting at 3,641 days
near(S.stkShares(150000000n * HEART, 1, 1e5).bigger, 10); near(S.stkShares(900000000n * HEART, 1, 1e5).bigger, 10);                        // size stops at 150M HEX, +10%
// every day pays 1,000 HEX to 1,000,000 shares' worth. A 10-day stake that gets s shares earns 10 x 1,000 x s / (all + s)
const flat = { base: 1262, pay: Array(40).fill(1000n * HEART), shares: Array(40).fill(10n ** 14n), sats: Array(40).fill(0n) }, t0 = ZERO + 1262 * DAY, r = S.stkRun(1e4, 10, t0, 100000, flat), s = Number(r.shares);
near(r.earned, 10 * 1000 * s / (1e14 + s), 1e-6); near(r.back, 1e4 + r.earned, 1e-6); assert.deepEqual([r.first, r.end], [1263, 1273]);
near(r.half.back, 1e4 + r.earned / 2 - r.earned / 2 * 90 / 5, 1e-5); assert.equal(r.half.days, 5);                                        // ended after 5 days: 90 days' worth is taken
assert.equal(S.stkRun(1e4, 10, ZERO + 1200 * DAY, 1e5, flat), null); assert.equal(S.stkRun(1e4, 10, ZERO + 1292 * DAY, 1e5, flat), null); assert.notEqual(S.stkRun(1e4, 10, ZERO + 1291 * DAY, 1e5, flat), null);   // a day missing at either end: no answer, never a guess
assert.equal(S.stkEnd(t0, 365), t0 + 366 * DAY); assert.equal(S.stkLast(t0 + 5000, 365), t0 - 366 * DAY);

// ---- the share rate of a day
const F = { from: 1260, rates: [100, 110, 110, 130] }, at = (d) => ZERO + d * DAY; assert.deepEqual([1259, 1260, 1263, 1264].map((d) => S.stkRateAt(F, [], at(d))), [0, 100, 130, 130]);
assert.equal(S.stkRateAt(F, [[at(1264) - 5, 140], [at(1265), 150]], at(1264)), 140); assert.equal(S.stkRateAt(F, [[at(1264) - 5, 140], [at(1265), 150]], at(1265)), 140); assert.equal(S.stkRateAt(F, [[at(1264) - 5, 140], [at(1265), 150]], at(1266)), 150);   // set at midnight sharp or later: not yet for that day
assert.deepEqual(S.stkLater([{ data: `0x${((482422n << 40n) | 1798527365n).toString(16).padStart(64, '0')}` }]), [[1798527365, 482422]]);

// ---- what each way comes to, in dollars, PLS and HEX (no pools: no costs)
const e = S.stkEnds({ cfg: { unit: 'usd' }, b: { t: [0], c: [0.01] }, i: 0, pos: { qty: 300 }, cash: 7 }, { reserves: null, plsReserves: null }, 1000, 1500, 1000), k = 1 - 0.0029;
near(e.hold.pls, 1000 * 1000 * k, 1e-6); near(e.hold.usd, 1000 * 0.01 * k * k); near(e.stake.usd / e.hold.usd, 1.5); assert.deepEqual([e.stake.hex, e.hold.hex], [1500, 1000]);
near(e.trade.usd, 7 + 3 * k * k); near(e.trade.pls, 7 / 0.01 * 1000 * k + 300 * 1000 * k, 1e-6); near(e.trade.hex, 300 + 7 * k * k / 0.01, 1e-9);

// ---- wrong entries, links, words
const now = Date.UTC(2026, 11, 31, 12) / 1000, ok = { hex: 1e5, days: 365, start: Date.UTC(2024, 0, 1) / 1000, strat: 'tscore', q: 'usd' };
assert.equal(S.stkWrong(ok, now), ''); assert.match(S.stkWrong({ ...ok, hex: NaN }, now), /My HEX/); assert.match(S.stkWrong({ ...ok, hex: 0 }, now), /My HEX/); assert.match(S.stkWrong({ ...ok, start: 0 }, now), /Pick the day/); assert.match(S.stkWrong({ ...ok, start: S.STK_FIRST - DAY }, now), /earliest/);
assert.equal(S.stkWrong({ ...ok, start: S.stkLast(now, 365) }, now), ''); assert.match(S.stkWrong({ ...ok, start: S.stkLast(now, 365) + DAY }, now), /hasn't finished yet/); assert.match(S.stkWrong({ ...ok, start: Math.floor(now / DAY) * DAY }, now), /hasn't finished/);
assert.deepEqual(S.stkParse(S.stkText(ok), now), ok);
for (const bad of ['', 'h=1e5', S.stkText({ ...ok, days: 100 }), S.stkText({ ...ok, strat: 'pair' }), S.stkText({ ...ok, strat: 'manual' }), S.stkText({ ...ok, strat: 'constructor' }), S.stkText({ ...ok, q: 'eur' }), S.stkText({ ...ok, start: S.STK_FIRST - DAY }), S.stkText({ ...ok, start: now }), 'h=100000&d=365&s=20240231&g=tscore&q=usd', '<img>']) assert.equal(S.stkParse(bad, now), null, bad);
const usd = { start: 1000, stake: 500, hold: 400, trade: 900 }; let A = S.stkSay({ usd, strat: 'Trend Score' }); assert.match(A.title, /Trading \(Trend Score\) ended with more dollars this time/); assert.match(A.text, /All three lost money.*one start day/);
A = S.stkSay({ usd: { ...usd, stake: 902 }, strat: 'Trend Score' }); assert.match(A.title, /Very little between/); A = S.stkSay({ usd: { ...usd, stake: 1500 }, strat: 'Trend Score' }); assert.match(A.title, /^The stake/); assert.doesNotMatch(A.text, /All three/);
assert.ok([...S.stkPost({ usd: { start: 123456.78, stake: 123456.78, hold: 123456.78, trade: 123456.78 }, strat: 'Slow trend + PLS filter', hex: 1e8, days: 1095, start: ok.start, url: 'u'.repeat(23) })].length <= 280);
for (const f of [JSON.stringify(S.stkSay({ usd, strat: 'Trend Score' })), S.stkPost({ usd, strat: 'x', hex: 1e5, days: 365, start: ok.start, url: '' })]) assert.doesNotMatch(f, /APY|per year|a year from now|will earn/i);
console.log('stake-or-hold: all checks passed (LIVE=1 also checks real stakes)');

if (process.env.LIVE) (async () => {
  const C = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', RATE = '0x9861fa0ed101659f7a59b4583fcc798dfa4f3b419bea371c8ee2ad0ffe13a31e', END = '0x72d9c5a7ab13846e08d9c838f9e866a1bb4a66a2fd3ba3c9e7da3cf9e394dfd7', START = '0x14872dc760f33532684e68e1b6d5fd3f71ba7b07dee76bdb2b084f28b74233ef';
  const rpc = async (method, params) => { const j = await (await fetch('https://rpc.pulsechain.com', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json(); if (j.error) throw new Error(j.error.message); return j.result; };
  const hex = (n) => n.toString(16).padStart(64, '0'), day = (t) => Math.floor((t - ZERO) / DAY), pos = (l) => parseInt(l.blockNumber, 16) * 1e5 + parseInt(l.logIndex, 16), M72 = (1n << 72n) - 1n, M40 = (1n << 40n) - 1n, today = parseInt(await rpc('eth_call', [{ to: C, data: '0x5c9302c9' }, 'latest']), 16);
  const all = H.hxDecodeDays(await rpc('eth_call', [{ to: C, data: `0x6a210a0e${hex(1262)}${hex(today)}` }, 'latest']), 1262), bn = parseInt(await rpc('eth_blockNumber', []), 16);
  const rates = (await rpc('eth_getLogs', [{ address: C, topics: [RATE], fromBlock: `0x${(16900000).toString(16)}`, toBlock: 'latest' }])).map((l) => [pos(l), Number((BigInt(l.data) >> 40n) & M40)]), ends = await rpc('eth_getLogs', [{ address: C, topics: [END], fromBlock: `0x${(bn - 40000).toString(16)}`, toBlock: 'latest' }]);
  let n = 0, long = 0; for (const l of ends) {
    if (n >= 25) break; const d0 = BigInt(l.data.slice(0, 66)), d1 = BigInt(`0x${l.data.slice(66, 130)}`), out = day(Number(d0 & M40)), served = Number((d1 >> 72n) & 0xffffn); if (served < 30 || out - served <= 1262 || (d1 >> 88n) & 1n) continue;
    const st = (await rpc('eth_getLogs', [{ address: C, topics: [START, l.topics[1], l.topics[2]], fromBlock: '0x0', toBlock: 'latest' }]))[0], s0 = BigInt(st.data.slice(0, 66)), hearts = (s0 >> 40n) & M72, days = Number((s0 >> 184n) & 0xffffn), first = day(Number(s0 & M40)) + 1, rate = rates.filter(([p]) => p < pos(st)).at(-1)[1];
    if (first < 1263) continue; const sh = S.stkShares(hearts, days, rate).shares; assert.equal(sh, (s0 >> 112n) & M72);
    const o = H.hxOutcome({ hearts, shares: sh, lockedDay: first, stakedDays: days, unlockedDay: 0 }, out, all, null); assert.equal(o.payout, d0 >> 184n); assert.equal(o.rawPenalty, d1 & M72); n++; long += days >= 365;
  }
  assert.ok(n >= 5, 'too few recent stake ends'); console.log(`LIVE: ${n} real stakes (${long} of a year or more): shares, payout and penalty equal to the contract's to the last heart`);
})().catch((err) => { console.error('FAILED:', err.message); process.exit(1); });
