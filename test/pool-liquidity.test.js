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
