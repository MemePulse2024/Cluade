// Checks which price alerts fire.
const assert = require("assert");
const { paDue } = require("../js/14c-price-alerts.js");
const ok = (m) => console.log("  ✔ " + m);
const list = [
  { id: 1, t: "a", dir: "above", usd: 1.0 }, { id: 2, t: "a", dir: "below", usd: 0.5 },
  { id: 3, t: "b", dir: "below", usd: 2.0 }, { id: 4, t: "b", dir: "above", usd: 3.0, firedAt: 1 },
];
const ids = (px) => paDue(list, (t) => px[t] || 0).map((a) => a.id).join(",");
assert.strictEqual(ids({ a: 0.8, b: 2.5 }), ""); ok("nothing rings between the lines");
assert.strictEqual(ids({ a: 1.0, b: 2.5 }), "1"); ok("'above' rings when the price reaches the line");
assert.strictEqual(ids({ a: 0.49, b: 1.99 }), "2,3"); ok("'below' rings when the price falls to the line");
assert.strictEqual(ids({ a: 0, b: 0 }), ""); ok("no price (or a stale one) never rings");
assert.strictEqual(ids({ a: 0.8, b: 3.5 }), ""); ok("an alert that already rang doesn't ring again");
console.log("price-alerts: all checks passed");
