// node test/live-and-wallet.test.js
const assert = require("node:assert");
const { replayShieldLog } = require("../js/14b-live-record.js");
const { looksLikeScamAirdrop } = require("../js/12b-wallet-watch.js");
// replay: in on uptrend days, out on downtrend days, 0.6% per switch, compared with holding
const log = { days: {
  "2026-12-01": { A: { on: true, close: 100 }, B: { on: false, close: 10 } },
  "2026-12-02": { A: { on: true, close: 110 }, B: { on: false, close: 5 } },
  "2026-12-03": { A: { on: false, close: 121 }, B: { on: true, close: 6 } },
  "2026-12-04": { A: { on: false, close: 60 }, B: { on: true, close: 9 } },
} };
for (const [d, tokens] of Object.entries(log.days)) {
  for (const r of Object.values(tokens)) r.recorded_at = new Date(Date.parse(d) + 87600000).toISOString();
}
const R = replayShieldLog(log);
assert.equal(R.dates.length, 4);
const near = (a, b) => Math.abs(a - b) < 1e-9;
assert.ok(near(R.per.A.hold, 0.994 ** 2 * 60 / 110 - 1));
assert.ok(near(R.per.A.shield, R.per.A.hold), "A cannot avoid the crash using a late sell signal");
assert.ok(near(R.per.B.hold, 0.994 ** 2 * 9 / 5 - 1));
assert.equal(R.per.B.shield, 0, "B could only enter at the endpoint");
assert.equal(R.per.A.periods, 2);
assert.equal(replayShieldLog({ days: { "2026-12-01": log.days["2026-12-01"] } }).per.A.shield, null);
// scam airdrops
for (const [s, n] of [["https://dai.free.nf", ""], ["https://pcock.page.gd", ""], ["$ CLAIM", "Visit pls-rewards.com"], ["VOUCHER", "t.me/getpls"]]) assert.ok(looksLikeScamAirdrop(s, n), s);
for (const [s, n] of [["PLSX", "PulseX"], ["HEX", "HEX"], ["INC", "Incentive"], ["eHEX", "HEX from Ethereum"], ["PRVX", "ProveX"], ["LOAN", "LOAN Liquid Lending"]]) assert.ok(!looksLikeScamAirdrop(s, n), s);
// a website in the name is fine when a real market stands behind it (these are real, long-running tokens); a lure in the name never is
for (const [s, n] of [["XGAME", "XGAME.IO"], ["DMND", "HEX.COM DIAMOND"], ["LOVE", "Love.io"], ["uPLS", "www.PlusX.app"], ["HBR", "Hex Bond Rewards"], ["rETH2", "StakeWise Reward ETH2"]]) assert.ok(!looksLikeScamAirdrop(s, n, true), s);
assert.ok(looksLikeScamAirdrop("XGAME", "XGAME.IO"));
for (const [s, n] of [["$ CLAIM", "x"], ["pDAI", "Claim 50k $pDAI on dai.free.nf"], ["VOUCHER", ""], ["A", "Visit pls-rewards.com"], ["HEX Airdrop", ""]]) assert.ok(looksLikeScamAirdrop(s, n, true), s);
for (const s of ["Reclaim", "Invisitor"]) assert.ok(!looksLikeScamAirdrop(s, ""), s);
console.log("live-and-wallet: all checks passed");
