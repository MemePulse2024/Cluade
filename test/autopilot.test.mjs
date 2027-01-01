// Paper League Autopilot (supabase/functions/shield-daily/autopilot.mjs). Run: node test/autopilot.test.mjs
import assert from "node:assert/strict";
import { autopilotPlan, autopilotPlanScore, fill, COST, autopilotMessage, runAutopilot } from "../supabase/functions/shield-daily/autopilot.mjs";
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
ok("the alert says what it traded, why, and how the pretend account stands", () => {
  const m = autopilotMessage([{ side: "buy", sym: "PLSX", usd: 2500, price: 0.00000309, why: "turned up: in its daily uptrend" }], 10250, 7500);
  assert.equal(m.title, "🤖 Autopilot bought PLSX");
  assert.match(m.body, /▲ Bought PLSX: \$2,500\.00 at \$0\.00000309 \(turned up/);
  assert.match(m.body, /Pretend account: \$10,250\.00 \(\+2\.50% this month\) · cash \$7,500\.00/);
  assert.equal(autopilotMessage([{ side: "sell", sym: "A", usd: 1, price: 1, why: "x" }, { side: "buy", sym: "B", usd: 1, price: 1, why: "y" }], 9000, 1).title, "🤖 Autopilot made 2 trades");
});
// ---------- Trend Score strategy ----------
const sc = (score, day = "2026-12-14") => ({ score, day });
ok("Trend Score: fresh start buys score × slice of each token (70% score -> 70% of a $2,500 slice)", () => {
  const p = autopilotPlanScore(ap, {}, 10000, px, { [A]: sc(0.7), [B]: sc(0), [C]: sc(0.2) }, today);
  assert.deepEqual(p.map((o) => [o.token, o.side, o.amount]), [[A, "buy", 1750], [C, "buy", 500]]);
});
ok("Trend Score: trims a holding when the score falls (sells only the extra share)", () => {
  // holds $2,000 of A (2000 units at $1), equity 10,000, slot 2,500, score 0.4 -> target 1,000: sell half
  const p = autopilotPlanScore(ap, { [A]: 2000 }, 8000, px, { [A]: sc(0.4) }, today);
  assert.equal(p.length, 1); assert.equal(p[0].side, "sell"); assert.ok(Math.abs(p[0].amount - 0.5) < 1e-12);
});
ok("Trend Score: a 0% score sells everything", () => {
  const p = autopilotPlanScore(ap, { [B]: 100 }, 9800, px, { [B]: sc(0) }, today);
  assert.deepEqual(p.map((o) => [o.token, o.side, o.amount]), [[B, "sell", 1]]);
});
ok("Trend Score: small changes (under 5% of the slice) don't trade, so it doesn't churn fees", () => {
  // slot 2,500; holds 1,750 of A; score 0.74 -> target 1,850: gap 100 < 125
  assert.deepEqual(autopilotPlanScore(ap, { [A]: 1750 }, 8250, px, { [A]: sc(0.74) }, today), []);
  assert.equal(autopilotPlanScore(ap, { [A]: 1750 }, 8250, px, { [A]: sc(0.8) }, today).length, 1);
});
ok("Trend Score: stale scores (over 3 days) and missing prices are ignored; cash is never overspent", () => {
  assert.deepEqual(autopilotPlanScore(ap, { [A]: 2000 }, 8000, px, { [A]: sc(0, "2026-12-10") }, today), []);
  assert.deepEqual(autopilotPlanScore(ap, {}, 10000, { [A]: 0 }, { [A]: sc(1) }, today), []);
  const p = autopilotPlanScore({ tokens: [A, B, C], size_pct: 60 }, {}, 1000, px, { [A]: sc(1), [B]: sc(1), [C]: sc(1) }, today);
  assert.ok(p.reduce((a, o) => a + o.amount, 0) <= 1000);
});
ok("the alert says when it sold only part", () => {
  const m = autopilotMessage([{ side: "sell", sym: "HEX", usd: 500, price: 0.001, why: "Trend Score 40%: trimmed to 40% of its slice", share: 0.5 }], 9900, 8500);
  assert.match(m.body, /▼ Sold 50% of HEX: \$500\.00/);
});
ok("one holding without a price: no trims and no buys from a wrong account size, only complete exits", () => {
  // $10,000 in all: $2,500 each of A, B and C, right on target. C's price is missing for an hour.
  const held = { [A]: 2500, [B]: 1250, [C]: 625 }, full = { [A]: sc(1), [B]: sc(1), [C]: sc(1) }, gone = { ...px, [C]: 0 };
  assert.deepEqual(autopilotPlanScore(ap, held, 2500, px, full, today), []);
  assert.deepEqual(autopilotPlanScore(ap, held, 2500, gone, full, today), []);   // it used to sell a quarter of A and of B, and buy them back an hour later
  assert.deepEqual(autopilotPlanScore(ap, held, 2500, gone, { ...full, [A]: sc(0) }, today).map((o) => [o.token, o.side, o.amount]), [[A, "sell", 1]]);
  assert.deepEqual(autopilotPlan(ap, { [C]: 625 }, 7500, gone, { [A]: up(), [B]: down(), [C]: up() }, today), []);
  assert.equal(autopilotPlanScore(ap, { [C]: 1e-9 }, 10000, gone, { [A]: sc(1) }, today).length, 1);   // dust left by rounding doesn't stop it
});
{ // a slice is a share of the whole account, including a token the player bought by hand
  const keep = globalThis.fetch, sent = [], cut = [A, B, C], sym = { [A]: "AA", [B]: "BB", [C]: "CC" };
  globalThis.fetch = async (u) => { const t = String(u).split("/").pop(); return { ok: true, json: async () => ({ pairs: [{ chainId: "pulsechain", priceUsd: String(px[t]), baseToken: { address: t }, quoteToken: { address: "0xq" }, liquidity: { usd: 1e6 } }] }) }; };
  const rest = async (path, o) => {
    if (o?.method === "POST") { sent.push(JSON.parse(o.body)); return null; } if (o?.method === "PATCH") return null;
    if (path.startsWith("league_autopilot?")) return [{ player: "p", tokens: [A], size_pct: 25, strategy: "score" }];
    if (path.startsWith("league_tokens?")) return cut.map((token) => ({ token, sym: sym[token] }));
    if (path.startsWith("trend_score_log?")) return [{ day: "2026-12-14", sym: "AA", score: 1 }];
    if (path.startsWith("league_trades?")) return [{ token: C, side: "buy", qty: 1250, cash_delta: -5000 }];   // $5,000 of C, bought by hand
    return [];
  };
  try { await runAutopilot({ rest, log() {}, now: new Date("2026-12-15T00:50:00Z") }); } finally { globalThis.fetch = keep; }
  ok("a 25% slice is 25% of the whole account, hand-bought tokens included, as the screen says", () => { assert.equal(sent.length, 1); assert.equal(sent[0].amount, 2500); });
}
console.log(`autopilot: all ${n} checks passed`);
