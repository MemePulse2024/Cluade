// Checks the HEX stake maths. With LIVE=1 it also takes real stakes that ended recently on PulseChain and checks
// that our numbers match exactly what the HEX contract itself paid out and charged (from its StakeEnd records).
const assert = require("assert");
const H = require("../js/12c-hex-stakes.js");
const ok = (m) => console.log("  ✔ " + m);

// --- synthetic: 1000 days, every day pays 1% of shares' worth (pay = shares/100 when total shares = 1e6)
const days = { base: 0, pay: [], shares: [], sats: [] };
for (let d = 0; d < 1000; d++) { days.pay.push(10000n); days.shares.push(1000000n); days.sats.push(0n); }
const g = { unclaimedSats: 0n, claimedSats: 0n, claimedBtcAddrs: 0n };
const st = { hearts: 100000n, shares: 1000n, lockedDay: 400, stakedDays: 300, unlockedDay: 0 };  // earns 10 hearts/day
assert.strictEqual(H.hxPayout(days, g, 1000n, 400, 410), 100n); ok("interest = shares' slice of each day's payout");
let o = H.hxOutcome(st, 700, days, g);
assert.strictEqual(o.status, "ready"); assert.strictEqual(o.payout, 3000n); assert.strictEqual(o.penalty, 0n); ok("ended on time: full interest, no penalty");
o = H.hxOutcome(st, 714, days, g); assert.strictEqual(o.penalty, 0n); ok("up to 14 days late: still no penalty");
o = H.hxOutcome(st, 724, days, g);
assert.strictEqual(o.status, "late"); assert.strictEqual(o.penalty, (100000n + 3000n) * 10n / 700n); ok("10 days past the grace period: 10/700 of principal+interest");
o = H.hxOutcome(st, 600, days, g);        // served 200 of 300; penalty days = 150 < 200
assert.strictEqual(o.payout, 2000n); assert.strictEqual(o.penalty, 1500n); assert.strictEqual(o.back, 100500n); ok("ended early after 200/300 days: penalty = first 150 days' interest");
o = H.hxOutcome(st, 450, days, g);        // served 50; penalty days 150 > 50 → payout × 150/50
assert.strictEqual(o.payout, 500n); assert.strictEqual(o.penalty, 1500n); assert.strictEqual(o.back, 99000n); ok("ended very early: the penalty eats into the principal");
const short = { ...st, stakedDays: 30 };
o = H.hxOutcome(short, 410, days, g); assert.strictEqual(o.penalty, 100n * 90n / 10n); ok("short stakes: the penalty is at least 90 days' worth");
o = H.hxOutcome(st, 400, days, g); assert.strictEqual(o.payout, 0n); assert.strictEqual(o.penalty, 10n * 150n); ok("ended on its first day: estimated penalty for the penalty days");
o = H.hxOutcome(st, 399, days, g); assert.strictEqual(o.status, "pending"); assert.strictEqual(o.back, 100000n); ok("not started yet: everything back");
const huge = { ...st, hearts: 10n, shares: 1000000n };
o = H.hxOutcome(huge, 450, days, g); assert.strictEqual(o.back, 0n); ok("a penalty can't take more than the stake holds");

if (!process.env.LIVE) { console.log("hex-stakes: all checks passed (LIVE=1 also checks real stakes)"); return; }
(async () => {
  const HEXC = "0x2b591e99afe9f32eaa6214f7b7629768c40eeb39", LAUNCH = 1575331200;
  const rpc = async (method, params) => { const j = await (await fetch("https://rpc.pulsechain.com", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json(); if (j.error) throw new Error(j.error.message); return j.result; };
  const gw = (await rpc("eth_call", [{ to: HEXC, data: "0xf04b5fa0" }, "latest"])).slice(2).match(/.{64}/g).map((w) => BigInt("0x" + w));
  const G = { unclaimedSats: gw[7], claimedSats: gw[8], claimedBtcAddrs: gw[9] }, count = Number(gw[4]);
  const all = H.hxDecodeDays(await rpc("eth_call", [{ to: HEXC, data: "0x6a210a0e" + "0".padStart(64, "0") + count.toString(16).padStart(64, "0") }, "latest"]), 0);
  const END = "0x72d9c5a7ab13846e08d9c838f9e866a1bb4a66a2fd3ba3c9e7da3cf9e394dfd7";   // StakeEnd(uint256,uint256,address,uint40)
  const START = "0x14872dc760f33532684e68e1b6d5fd3f71ba7b07dee76bdb2b084f28b74233ef";
  const bn = parseInt(await rpc("eth_blockNumber", []), 16);
  const ends = await rpc("eth_getLogs", [{ address: HEXC, topics: [END], fromBlock: "0x" + (bn - 30000).toString(16), toBlock: "latest" }]);
  let checked = 0, early = 0, late = 0, onTime = 0, bpd = 0;
  for (const l of ends.slice(-60)) {
    const d0 = BigInt(l.data.slice(0, 66)), d1 = BigInt("0x" + l.data.slice(66, 130)), M = (1n << 72n) - 1n;
    const ts = Number(d0 & ((1n << 40n) - 1n)), hearts = (d0 >> 40n) & M, shares = (d0 >> 112n) & M, payout = d0 >> 184n;
    const penalty = d1 & M, served = Number((d1 >> 72n) & 0xffffn), prevUnlocked = (d1 >> 88n) & 1n;
    const starts = await rpc("eth_getLogs", [{ address: HEXC, topics: [START, l.topics[1], l.topics[2]], fromBlock: "0x0", toBlock: "latest" }]).catch(() => []);
    if (!starts.length || prevUnlocked) continue;
    const s0 = BigInt(starts[0].data.slice(0, 66)), sTs = Number(s0 & ((1n << 40n) - 1n)), stakedDays = Number((s0 >> 184n) & 0xffffn);
    const lockedDay = Math.floor((sTs - LAUNCH) / 86400) + 1, endDay = Math.floor((ts - LAUNCH) / 86400);
    const o = H.hxOutcome({ hearts, shares, lockedDay, stakedDays, unlockedDay: 0 }, endDay, all, G);
    assert.strictEqual(o.servedDays, served, `served days for stake ${BigInt(l.topics[2])}`);
    assert.strictEqual(o.payout, payout, `interest for stake ${BigInt(l.topics[2])}: ours ${o.payout} vs HEX ${payout}`);
    assert.strictEqual(o.rawPenalty, penalty, `penalty for stake ${BigInt(l.topics[2])}: ours ${o.rawPenalty} vs HEX ${penalty}`);
    checked++; if (served < stakedDays) early++; else if (penalty > 0n) late++; else onTime++; if (lockedDay <= 352 && lockedDay + served > 352) bpd++;
  }
  assert(checked >= 5, "not enough recent stake ends to check");
  ok(`${checked} real stakes ended on PulseChain recently: our interest and penalty match HEX's to the last heart (${early} ended early, ${onTime} on time, ${late} late, ${bpd} through Big Pay Day)`);
  console.log("hex-stakes: all checks passed");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
