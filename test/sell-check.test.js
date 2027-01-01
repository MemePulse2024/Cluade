// Checks the selling check's on-chain call encoding against ethers (if available), the maths, and (with
// LIVE=1) asks the real PulseX routers about the app's core tokens.
const assert = require("assert");
const S = require("../js/11c-sell-check.js");
const ok = (m) => console.log("  ✔ " + m);
const near = (a, b, e = 1e-9) => assert(Math.abs(a - b) < e, `${a} vs ${b}`);
const PLSX = "0x95b303987a60c71504d99aa1b13b4da07b0790ab", WPLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27";

const data = S.scEncode(123456789012345678901234n, [PLSX, WPLS]);
let ethers; try { ethers = require("ethers"); } catch (_) { try { ethers = require("/home/user/passit/core/node_modules/ethers"); } catch (_) {} }
if (ethers) {
  const iface = new ethers.Interface(["function getAmountsOut(uint256,address[]) view returns (uint256[])"]);
  assert.strictEqual(data, iface.encodeFunctionData("getAmountsOut", [123456789012345678901234n, [PLSX, WPLS]]));
  const res = iface.encodeFunctionResult("getAmountsOut", [[5n, 77n]]);
  assert.strictEqual(S.scLastOut(res), 77n);
  ok("call encoding and result decoding match ethers exactly");
} else ok("(ethers not installed: encoding cross-check skipped)");
assert.strictEqual(S.scLastOut("0x"), null); assert.strictEqual(S.scLastOut(null), null); ok("a failed quote (no pool) counts as no answer");
assert.strictEqual(S.scToWei(1.5, 18), 1500000000000000000n); assert.strictEqual(S.scToWei(0.12345678, 8), 12345678n); ok("token amounts convert exactly (18 and 8 decimals)");
near(S.scUnits(1234567n, 6), 1.234567); ok("amounts back to numbers");

// A pool with reserves x/y and the 0.29% fee: the loss must match the textbook formula.
const fee = 0.0029, R = 1e6;                                    // $1M on each side, price $1
const quote = (usd) => { const a = usd * (1 - fee); return (a * R) / (R + a); };
const rows = S.scSummarise([10, 100, 1000, 10000].map((usd) => ({ usd, got: quote(usd) })));
for (const r of rows) near(r.loss, 1 - (1 - fee) * R / (R + r.usd * (1 - fee)) / (1 - fee) * (1 - fee) * (R + 10 * (1 - fee)) / R, 1e-4);
assert(rows[0].loss < 0.005 && rows[2].loss > 0.01 && rows[2].loss < 0.02); ok(`a $1M pool: $100 loses ${(rows[0].loss * 100).toFixed(2)}%, $10,000 loses ${(rows[2].loss * 100).toFixed(2)}%`);
assert.strictEqual(S.scLevel(0.01), "ok"); assert.strictEqual(S.scLevel(0.05), "caution"); assert.strictEqual(S.scLevel(0.2), "danger"); ok("colours: under 2% fine, under 10% careful, more is dangerous");
assert.strictEqual(S.scSummarise([{ usd: 10, got: 0 }]), null); ok("no quote at all: reported as unsellable, not as fine");

if (process.env.LIVE) (async () => {
  const call = async (to, d) => (await (await fetch("https://rpc.pulsechain.com", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data: d }, "latest"] }) })).json()).result;
  const out = S.scLastOut(await call("0x98bf93ebf5c380c0e6ae8e192a7e2ae08edacc02", S.scEncode(10n ** 24n, [PLSX, WPLS])));
  assert(out > 0n); ok(`live: 1,000,000 PLSX → ${S.scUnits(out, 18).toFixed(0)} PLS on PulseX v1`);
  console.log("sell-check: all checks passed");
})(); else console.log("sell-check: all checks passed");
// the sentence under the figures fits them (1 Jan 2027: losing 2.1% on $100 was "very thin, moves the price a lot", and pTGC, which keeps 5% of every sale, was "fine for small amounts")
{ const src = require("fs").readFileSync(require.resolve("../js/11c-sell-check.js"), "utf8"), body = src.slice(src.indexOf("function sellCheckHtml"), src.indexOf("if (typeof module"));
  const say = (losses, cut) => new Function("sellChecks", "scAsked", "SC_WPLS", "scCut", "scRows", "scLevel", "feePct", `${body}; return sellCheckHtml("t");`)({ t: { rows: [100, 1000, 10000].map((usd, i) => ({ usd, loss: losses[i], got: 1, dex: "PulseX" })) } }, () => "PulseX", "w", () => cut, () => [], S.scLevel, () => "5%");
  assert.match(say([0.021, 0.05, 0.3], 0), /Thin: even a small sale moves the price a little/); assert.match(say([0.2, 0.7, 0.9], 0), /Very thin: even a small sale moves the price a lot/);
  assert.match(say([0.004, 0.01, 0.09], 0), /Fine for small amounts; from about \$10,000/); const taxed = say([0.004, 0.01, 0.09], 0.05); assert.doesNotMatch(taxed, /Fine for small/); assert.match(taxed, /the token keeps its cut of every one; from about \$10,000/);
  ok("the sentence under the selling check fits the figures"); }
