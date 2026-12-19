// "How much would a trade move the price?" (js/15d-pool-hours.js, PUL-65 reworked in review). Run: node test/pool-hours.test.js
const assert = require('node:assert/strict');
const { tradeImpact, depthHourSpread } = require('../js/15d-pool-hours.js');

// $1,000 into a $100,000 pool ($50,000 a side): after the 0.29% fee, the 997.10 left loses 997.1 / 50,997.1 of itself
assert.ok(Math.abs(tradeImpact(1000, 100000) - 997.1 * 997.1 / 50997.1 / 1000) < 1e-12);
// bigger trades lose more; deeper pools lose less
assert.ok(tradeImpact(10000, 100000) > tradeImpact(1000, 100000));
assert.ok(tradeImpact(1000, 1e6) < tradeImpact(1000, 1e5));
assert.equal(tradeImpact(1000, 0), null);
assert.equal(tradeImpact(0, 1e5), null);

// a week where liquidity never changes but the price doubles: liquidity units stay flat, so the spread is 0
const week = Array.from({ length: 168 }, (_, i) => { const px = 1 + i / 168; return { hourStartUnix: i * 3600, reserve0: 1000 / Math.sqrt(px), reserve1: 1000 * Math.sqrt(px) }; });
assert.ok(depthHourSpread(week) < 1e-9);
// liquidity 10% higher at 03:00 UTC every day: spread ≈ 10%
const bumped = week.map((r) => (new Date(r.hourStartUnix * 1000).getUTCHours() === 3 ? { ...r, reserve0: r.reserve0 * 1.1, reserve1: r.reserve1 * 1.1 } : r));
assert.ok(Math.abs(depthHourSpread(bumped) - 0.1) < 1e-9);
// too few hours to say anything
assert.equal(depthHourSpread(week.slice(0, 30)), null);
console.log('Trade impact checks passed');
