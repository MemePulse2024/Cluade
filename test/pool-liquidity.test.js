// node test/pool-liquidity.test.js: what a pool can really pay out, and prices from real pools only (js/02c)
const assert = require("node:assert");
const { realLiq, poolPrice } = require("../js/02c-pool-liquidity.js");
const DAI = "0xefd766ccb38eaf1dfd701853bfce31359239f305", WPLS = "0xa1077a294dde1b09bb078844df40758a5d0f9a27", X = "0x" + "1".repeat(40), Y = "0x" + "2".repeat(40);
const pool = (b, q, usd, native, base, quote, liq, ch = 5) => ({ chainId: "pulsechain", baseToken: { address: b }, quoteToken: { address: q }, priceUsd: String(usd), priceNative: String(native), liquidity: { usd: liq, base, quote }, priceChange: { h24: ch } });
// the live example: billions of a made-up token against $14 of DAI, listed as $9.6 billion
const fake = pool(X, DAI, 1, 1, 9.63e9, 14.17, 9.63e9);
assert.ok(Math.abs(realLiq(fake) - 28.34) < 0.01);
const honest = pool(Y, WPLS, 0.5, 100000, 1000, 1e8, 1000);
assert.ok(Math.abs(realLiq(honest) - 1000) < 1e-6, "an honest pool keeps its figure");
assert.equal(realLiq(pool(X, Y, 1, 1, 1e9, 1e9, 2e9)), 0, "two unknown tokens: nothing to rely on");
assert.equal(realLiq({ liquidity: { usd: 500 } }), 500, "no breakdown: the site's figure");
// DAI's price comes from its real pool, not the fake one, and works when DAI is the second side (24h change unknown then)
const plsDai = pool(WPLS, DAI, 0.000005, 0.000005, 6e10, 3e5, 6e5, -6);
const d = poolPrice(DAI, [fake, plsDai]);
assert.ok(Math.abs(d.usd - 1) < 1e-9 && d.ch24 === null && Math.abs(d.liq - 6e5) < 1);
const w = poolPrice(WPLS, [fake, plsDai]);
assert.deepEqual([w.usd, w.ch24], [0.000005, -6]);
assert.deepEqual(poolPrice(Y, [fake, plsDai]), { usd: 0, ch24: null, liq: 0 });
assert.equal(poolPrice(Y, [{ ...honest, chainId: "ethereum" }]).usd, 0, "PulseChain pools only");
console.log("pool-liquidity: all checks passed");

{ // pools of billions of pDAI (live example, 26 Dec: "$15.1M", where a $10,000 sale lost 42%)
  const { sumLiq, viaPdai, PDAI_OUT } = require("../js/02c-pool-liquidity.js"), P = "0x6b175474e89094c44da98b954eedeac495271d0f";
  const big = pool(X, P, 0.02871, 19.95, 263102054, 5249867103, 15109150), small = pool(X, P, 0.02839, 19.95, 4274331, 85338712, 242741), direct = pool(X, WPLS, 0.0287, 5600, 100000, 5.6e8, 5740);
  assert.ok(realLiq(big) < PDAI_OUT && realLiq(big) > 0.98 * PDAI_OUT, "never more than pDAI itself can pay out");
  assert.ok(realLiq(small) < realLiq(big) && realLiq(small) > 60000, "the deeper pool still comes first");
  assert.ok(sumLiq([big, small]) < PDAI_OUT, "two pDAI pools share one way out");
  assert.ok(Math.abs(sumLiq([big, direct]) - realLiq(big) - 5740) < 1, "a direct pool is added on top");
  const tiny = pool(X, P, 1, 700, 500, 350000, 1000); assert.ok(realLiq(tiny) > 980 && realLiq(tiny) < 1000, "small pDAI pools barely change");
  const own = pool(P, DAI, 0.00144, 0.00144, 30852189, 44396, 88792); assert.ok(!viaPdai(own) && Math.abs(realLiq(own) - 88792) < 1, "pDAI's own pools are left alone");
  const src = require("node:fs").readFileSync(__dirname + "/../js/11b-contract-check.js", "utf8"), a = src.indexOf("function pdaiLiqLine("), b = src.indexOf("async function checkSelectedContract(");
  const line = new Function("formatCompactUsd", "PDAI_OUT", src.slice(a, b) + "; return pdaiLiqLine;")((v) => "$" + Math.round(v), PDAI_OUT);
  assert.match(line({ siteUsd: 15109150, liquidityUsd: realLiq(big) }), /really about \$89\d+, not the \$15109150/); assert.equal(line({ siteUsd: 1000, liquidityUsd: 989 }), ""); assert.equal(line({ liquidityUsd: 5 }), ""); assert.equal(line(undefined), "");
  console.log("pDAI pool checks passed");
}
