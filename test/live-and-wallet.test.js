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
const R = replayShieldLog(log);
assert.equal(R.dates.length, 4);
const near = (a, b) => Math.abs(a - b) < 1e-9;
assert.ok(near(R.per.A.hold, -0.4), "A holding: 100 -> 60");
assert.ok(near(R.per.A.shield, 0.994 * 1.1 * 1.1 * 0.994 - 1), "A: in for two up days, out before the crash");
assert.ok(near(R.per.B.hold, -0.1));
assert.ok(near(R.per.B.shield, 0.994 * 1.5 - 1), "B: out for the drop, in for the rise");
assert.equal(R.per.A.on, false); assert.equal(R.per.B.inDays, 1);
assert.equal(replayShieldLog({ days: { "2026-12-13": { A: { on: true, close: 1 } } } }).per.A.days, 0, "one day: no result yet");
// scam airdrops
for (const [s, n] of [["https://dai.free.nf", ""], ["https://pcock.page.gd", ""], ["$ CLAIM", "Visit pls-rewards.com"], ["VOUCHER", "t.me/getpls"]]) assert.ok(looksLikeScamAirdrop(s, n), s);
for (const [s, n] of [["PLSX", "PulseX"], ["HEX", "HEX"], ["INC", "Incentive"], ["eHEX", "HEX from Ethereum"], ["PRVX", "ProveX"], ["LOAN", "LOAN Liquid Lending"]]) assert.ok(!looksLikeScamAirdrop(s, n), s);
console.log("live-and-wallet: all checks passed");
