// Server alerts (supabase/functions/alerts-check/check.mjs): trade alerts, whale swaps, the person's choices.
// Run: node test/server-alerts.test.mjs
import assert from "node:assert/strict";
import { tradeEvents, tradePrice, whaleMoves, prefsOf, tradeLink } from "../supabase/functions/alerts-check/check.mjs";

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("  ✔ " + name); };
const P = prefsOf({ prefs: {} });
const keys = (tr, px, prefs = P, now) => tradeEvents(tr, px, prefs, now).map((e) => e.key);
const T = { kind: "open", sym: "HEX/USD", entry: 1, stop: 0.9, tp1: 1.1, tp2: 1.2, tp1_done: false, fired: {}, quote: null, deadline: null };

ok("default choices: everything on except 'nearing the stop' and whales", () => {
  assert.deepEqual([P.price, P.trade.tp1, P.trade.stop, P.trade.near, P.whale.on, P.whale.min_usd], [true, true, true, false, false, 25000]);
});
ok("holding between the lines: no alert", () => assert.deepEqual(keys(T, 1.02), []));
ok("TP1 reached", () => assert.deepEqual(keys(T, 1.1), ["tp1"]));
ok("TP2 reached (says TP2, not TP1 as well)", () => assert.deepEqual(keys(T, 1.25), ["tp2"]));
ok("TP1 already sent: not again", () => assert.deepEqual(keys({ ...T, fired: { tp1: "x" } }, 1.15), []));
ok("after selling part (TP1 done), TP1 doesn't ring", () => assert.deepEqual(keys({ ...T, tp1_done: true, stop: 1 }, 1.15), []));
ok("stop reached", () => assert.deepEqual(keys(T, 0.89), ["stop"]));
ok("stop reached after TP1 = 'back at entry'", () => assert.deepEqual(keys({ ...T, tp1_done: true, stop: 1 }, 0.99), ["be"]));
ok("nearing the stop rings only if the person turned it on", () => {
  assert.deepEqual(keys(T, 0.92), []);
  const p2 = prefsOf({ prefs: { trade: { near: true, near_pct: 3 } } });
  assert.deepEqual(keys(T, 0.92, p2), ["near"]);
  assert.deepEqual(keys(T, 0.95, p2), []);                       // 5.6% above the stop: not near
});
ok("max hold time", () => assert.deepEqual(keys({ ...T, deadline: "2026-01-01T00:00:00Z" }, 1.02, P, Date.parse("2026-01-02")), ["time"]));
ok("switched-off alerts never ring", () => {
  const off = prefsOf({ prefs: { trade: { tp1: false, stop: false } } });
  assert.deepEqual(keys(T, 1.1, off), []); assert.deepEqual(keys(T, 0.8, off), []);
});
ok("buy-order plan: entry price reached (and not after the plan expires)", () => {
  const plan = { ...T, kind: "plan", entry: 0.95 };
  assert.deepEqual(keys(plan, 0.96), []); assert.deepEqual(keys(plan, 0.95), ["entry"]);
  assert.deepEqual(keys({ ...plan, deadline: "2026-01-01T00:00:00Z" }, 0.9, P, Date.parse("2026-01-02")), []);
});
ok("trades priced in another token use the ratio of the two US-dollar prices", () => {
  assert.equal(tradePrice({ token: "a", quote: null }, { a: 2 }), 2);
  assert.equal(tradePrice({ token: "a", quote: "b" }, { a: 2, b: 0.5 }), 4);
  assert.equal(tradePrice({ token: "a", quote: "b" }, { a: 2 }), 0);
});
ok("messages show the trade's own units", () => {
  const e = tradeEvents({ ...T, sym: "HEX/PLS", quote: "b" }, 1.1, P)[0];
  assert.match(e.body, /1\.1000 PLS/); assert.doesNotMatch(e.body, /\$/);
});
ok("whale swaps: buy/sell from the token's side, one trade through two pools = one move", () => {
  const tok = "0xhex";
  const sw = [
    { id: "0xt1-1", timestamp: "1", amountUSD: "6000", amount0In: "0", amount0Out: "100", amount1In: "5", amount1Out: "0", from: "0xW", transaction: { id: "0xt1" }, pair: { token0: { id: tok } } },
    { id: "0xt1-2", timestamp: "1", amountUSD: "4000", amount0In: "3", amount0Out: "0", amount1In: "0", amount1Out: "60", from: "0xW", transaction: { id: "0xt1" }, pair: { token0: { id: "0xpls" } } },
    { id: "0xt2-1", timestamp: "2", amountUSD: "9000", amount0In: "50", amount0Out: "0", amount1In: "0", amount1Out: "4", from: "0xV", transaction: { id: "0xt2" }, pair: { token0: { id: tok } } },
  ];
  const m = whaleMoves(sw, tok);
  assert.equal(m.length, 2);
  assert.deepEqual([m[0].side, m[0].usd, m[0].amt, m[0].who], ["buy", 10000, 160, "0xw"]);
  assert.deepEqual([m[1].side, m[1].usd], ["sell", 9000]);
});
ok("each trade alert offers the right one-tap action and links to it", () => {
  const acts = (tr, px, pr = P) => tradeEvents(tr, px, pr).map((e) => e.act);
  assert.deepEqual(acts(T, 1.1), ["part"]); assert.deepEqual(acts(T, 1.25), ["all"]); assert.deepEqual(acts(T, 0.8), ["all"]);
  assert.deepEqual(acts({ ...T, kind: "plan", entry: 0.95 }, 0.9), ["buy"]);
  const ev = tradeEvents({ ...T, client_id: "pos_1", token: "0xaa", quote: "0xbb" }, 1.1, P)[0];
  const url = tradeLink({ ...T, client_id: "pos_1", token: "0xaa", quote: "0xbb" }, ev);
  assert.match(url, /#act=part&id=pos_1&k=tp1&t=0xaa&q=0xbb&s=HEX%2FUSD$/);
});
console.log(`server-alerts: all ${n} checks passed`);
