// node terminal/test/trend-shield.test.js   (uses research/data from research/fetch.js when present)
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { shieldCompute } = require("../js/13b-trend-shield.js");

// 1. a clean uptrend reads "Uptrend", a downtrend "Downtrend"
const mk = (f) => Array.from({ length: 400 }, (_, i) => ({ time: i * 86400, close: f(i) }));
assert.equal(shieldCompute(mk((i) => 1 + i / 100)).on, true);
assert.equal(shieldCompute(mk((i) => 5 - i / 100)).on, false);
// 2. too little history: not ready
assert.equal(shieldCompute(mk((i) => 1).slice(0, 100)).ready, false);
// 3. a crash: the shield loses far less than holding
{
  const days = mk((i) => (i < 300 ? 1 + i / 300 : 2 * Math.pow(0.98, i - 300)));
  const r = shieldCompute(days);
  assert.ok(r.track.rule > r.track.hold + 0.3, `shield ${r.track.rule} vs hold ${r.track.hold}`);
}
// 4. same numbers as the research on real PulseChain data (PLS, daily, in USD)
const f = path.join(__dirname, "..", "research", "data", "PLS.json");
if (fs.existsSync(f)) {
  const byDay = new Map();
  for (const [t, p] of JSON.parse(fs.readFileSync(f))) byDay.set(Math.floor(t / 86400), p);
  const days = [...byDay.entries()].sort((a, b) => a[0] - b[0]).filter(([d]) => d >= Date.UTC(2023, 5, 1) / 86400000).map(([d, p]) => ({ time: d * 86400, close: p }));
  const r = shieldCompute(days);
  console.log(`PLS: shield ${(r.track.rule * 100).toFixed(0)}% vs holding ${(r.track.hold * 100).toFixed(0)}% since ${new Date(r.track.from * 1000).toISOString().slice(0, 10)}; now ${r.on ? "uptrend" : "downtrend"} (${r.N}-day average)`);
  assert.ok(Math.abs(r.track.first.rule - -0.19) < 0.02 && Math.abs(r.track.first.hold - -0.96) < 0.02, "the first start date matches research/test.js");
  console.log(`  across 4 start dates: middle ${(r.track.rule * 100).toFixed(0)}%, range ${(r.track.min * 100).toFixed(0)}% to ${(r.track.max * 100).toFixed(0)}%, beat holding ${r.track.beat}/${r.track.starts}`);
}
console.log("trend-shield: all checks passed");
