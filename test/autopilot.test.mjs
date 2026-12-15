// Paper League Autopilot (supabase/functions/shield-daily/autopilot.mjs). Run: node test/autopilot.test.mjs
import assert from "node:assert/strict";
import { autopilotPlan, fill, COST } from "../supabase/functions/shield-daily/autopilot.mjs";
let n = 0; const ok = (name, fn) => { fn(); n++; console.log("  ✔ " + name); };
const A = "0xa", B = "0xb", C = "0xc", today = "2026-12-15";
const px = { [A]: 1, [B]: 2, [C]: 4 };
const up = (day = "2026-12-14") => ({ on: true, day }), down = (day = "2026-12-14") => ({ on: false, day });
const ap = { tokens: [A, B, C], size_pct: 25 };

ok("fresh start: buys a 25% slot of each token in its uptrend, keeps the rest in cash", () => {
  const p = autopilotPlan(ap, {}, 10000, px, { [A]: up(), [B]: down(), [C]: up() }, today);
  assert.deepEqual(p.map((o) => [o.token, o.side, o.amount]), [[A, "buy", 2500], [C, "buy", 2500]]);
});
ok("a token that turned down is sold completely; sells come before buys", () => {
  const p = autopilotPlan(ap, { [B]: 1000 }, 500, px, { [A]: up(), [B]: down() }, today);
  assert.deepEqual(p.map((o) => [o.token, o.side]), [[B, "sell"], [A, "buy"]]);
  assert.equal(p[0].amount, 1);
});
ok("already holding an uptrend token: no change (no churn)", () => {
  assert.deepEqual(autopilotPlan(ap, { [A]: 2500 }, 7500, px, { [A]: up() }, today), []);
});
ok("never spends more cash than it has", () => {
  const p = autopilotPlan({ tokens: [A, B, C], size_pct: 60 }, {}, 1000, px, { [A]: up(), [B]: up(), [C]: up() }, today);
  assert.ok(p.reduce((a, o) => a + o.amount, 0) <= 1000);
  assert.equal(p.length, 2);                      // 600 + 400; nothing left for the third
});
ok("a reading older than 3 days (data late) is ignored", () => {
  assert.deepEqual(autopilotPlan(ap, {}, 10000, px, { [A]: up("2026-12-10") }, today), []);
});
ok("no price: does nothing for that token", () => {
  assert.deepEqual(autopilotPlan(ap, {}, 10000, { [A]: 0 }, { [A]: up() }, today), []);
});
ok("only touches the tokens it was given", () => {
  assert.deepEqual(autopilotPlan({ tokens: [A], size_pct: 25 }, { [B]: 100 }, 100, px, { [A]: down(), [B]: down() }, today), []);
});
ok("fills use the same cost as place_trade()", () => {
  const b = fill({ side: "buy", amount: 1000 }, 5000, 0, 2);
  assert.equal(b.cash_delta, -1000); assert.equal(b.qty, (1000 * (1 - COST)) / 2);
  const s = fill({ side: "sell", amount: 1 }, 0, 500, 2);
  assert.equal(s.qty, 500); assert.equal(s.cash_delta, 1000 * (1 - COST));
  assert.equal(fill({ side: "sell", amount: 1 }, 0, 0, 2), null);
});
console.log(`autopilot: all ${n} checks passed`);
