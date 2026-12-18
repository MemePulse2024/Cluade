// PulseSignal Pro payments (supabase/functions/pro-check/pro.mjs). Run: node test/pro.test.mjs
import assert from "node:assert/strict";
import { paymentsFrom, proDays, proMessage, PAY_TOKENS } from "../supabase/functions/pro-check/pro.mjs";
let n = 0; const ok = (name, fn) => { fn(); n++; console.log("  ✔ " + name); };
const ME = "0x50C7b09ef1a255BB0D286799F8212859bBBDEf04", W = "0x1111111111111111111111111111111111111111";
const since = Date.parse("2026-12-16T00:00:00Z"), at = "2026-12-17T10:00:00.000000Z", before = "2026-12-15T10:00:00.000000Z";
const DAI = "0xEfD766cCb38EaF1dfd701853BFCe31359239F305", USDC = "0x15D38573d2feeb82e7ad5187aB8c1D52810B1f07", PDAI = "0x6B175474E89094C44Da98b954EedeAC495271d0F";
const tx = (o) => ({ hash: "0xaa", status: "ok", result: "success", value: "0", timestamp: at, from: { hash: W, is_contract: false }, to: { hash: ME }, ...o });
const tr = (token, value, decimals, o = {}) => ({ tx_hash: "0xbb", log_index: "3", timestamp: at, from: { hash: W, is_contract: false }, to: { hash: ME }, token: { address: token, decimals: String(decimals) }, total: { decimals: String(decimals), value }, ...o });

ok("PLS sent from a wallet counts at PLS's dollar price", () => {
  const p = paymentsFrom([tx({ value: "500000000000000000000000" })], [], ME, since, 0.00004);   // 500,000 PLS at $0.00004
  assert.equal(p.length, 1); assert.equal(p[0].sym, "PLS"); assert.equal(p[0].amount, 500000); assert.ok(Math.abs(p[0].usd - 20) < 1e-9);
  assert.equal(p[0].wallet, W.toLowerCase()); assert.equal(p[0].id, "0xaa");
});
ok("bridged DAI and USDC count as dollars (with their own decimals)", () => {
  const p = paymentsFrom([], [tr(DAI, "10000000000000000000", 18), tr(USDC, "25000000", 6, { log_index: "4" })], ME, since, 0.00004);
  assert.deepEqual(p.map((x) => [x.sym, x.usd]), [["DAI", 10], ["USDC", 25]]);
  assert.deepEqual(p.map((x) => x.id), ["0xbb:3", "0xbb:4"]);
});
ok("the worthless fork copy of DAI (pDAI) and other tokens are ignored", () => {
  assert.deepEqual(paymentsFrom([], [tr(PDAI, "1000000000000000000000", 18), tr("0xF651E3978f1F6ec38a6da6014caA6AA07fBae453", "9", 18)], ME, since, 1), []);
  assert.ok(!(PDAI.toLowerCase() in PAY_TOKENS));
});
ok("ignored: before launch, failed, sent elsewhere, sent by a contract (your own trading), dust, wrong decimals", () => {
  const p = paymentsFrom(
    [tx({ value: "500000000000000000000000", timestamp: before }), tx({ value: "500000000000000000000000", status: "error", result: "reverted" }), tx({ value: "500000000000000000000000", to: { hash: W } }), tx({ value: "500000000000000000000000", from: { hash: "0xpool", is_contract: true } })],
    [tr(DAI, "500000000000000000", 18), tr(USDC, "10000000", 18)], ME, since, 0.00004);
  assert.deepEqual(p, []);
});
ok("Pro time is in proportion to what was paid", () => {
  assert.equal(proDays(10, 10, 30), 30); assert.equal(proDays(5, 10, 30), 15); assert.equal(proDays(25, 10, 30), 75); assert.equal(proDays(10, 0, 30), 0);
});
ok("the thank-you says what arrived, the days added and the new end date", () => {
  const m = proMessage({ amount: 500000, sym: "PLS", usd: 20 }, { days: 60, pro_until: "2027-02-15T12:00:00Z" });
  assert.equal(m.title, "💎 PulseSignal Pro: thank you!");
  assert.match(m.body, /Received 500,000 PLS \(\$20\.00\): 60 days of Pro added\.\nPro until 15 February 2027\./);
});
console.log(`pro: all ${n} checks passed`);
