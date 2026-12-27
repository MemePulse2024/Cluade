// The strip for people who come back: right movers, only after 8 hours, nothing invented for tokens it had no price for.
const assert = require('node:assert/strict'), { svMoves, svAgo } = require('../js/23d-since-visit.js'), H = 36e5, now = 1.8e12;
const px = { a: 1.05, b: 0.9, c: 2.02, d: 5, e: 0 }, was = { at: now - 30 * H, px: { a: 1, b: 1, c: 2, e: 1, z: 9 } };
const m = svMoves(was, px, now);
assert.deepEqual(m.list.map((x) => [x.t, +x.pct.toFixed(2)]), [['b', -10], ['a', 5], ['c', 1]]);   // d is new and e has no price now: left out
assert.equal(m.h, 30);
assert.equal(svMoves({ ...was, at: now - 7.9 * H }, px, now), null);
assert.equal(svMoves({ ...was, at: now - 61 * 24 * H }, px, now), null);
assert.equal(svMoves({ ...was, at: now + H }, px, now), null);
assert.equal(svMoves(was, { c: 2.02 }, now), null);   // 1% isn't news
for (const bad of [null, {}, { at: 'x', px: {} }, { at: now - 9 * H }]) assert.equal(svMoves(bad, px, now), null);
assert.equal(svAgo(9), '9 hours ago'); assert.equal(svAgo(47), '2 days ago');
console.log('since-visit: all checks passed');
