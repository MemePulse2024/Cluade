// "Its low and its high" (js/08k-low-high.js). Run: node test/low-high.test.js
const assert = require('node:assert/strict'), { lhFind, lhX, lhUnder, lhShort, lhChart } = require('../js/08k-low-high.js');
const DAY = 86400, T0 = 1700006400, bars = (c) => c.map((close, i) => ({ time: T0 + i * DAY, close })), vol = (b, v) => new Map(b.map((x, i) => [x.time, v(i)]));
{ const b = bars([...Array(10).fill(10), 5, 20, ...Array(8).fill(8)]), r = lhFind(b, vol(b, () => 5000), 10);
  assert.equal(r.x, 2); assert.equal(r.under, 50); assert.equal(r.need, 2); assert.equal(r.lo.time, T0 + 10 * DAY); assert.equal(r.hi.time, T0 + 11 * DAY); assert.equal(Math.round(r.pos * 100), 50, 'halfway in times, not in money');
  assert.equal(r.days, 20); assert.equal(r.ahead, 9, 'the same price is not ahead'); assert.equal(r.thin, null); assert.equal(lhShort(r), '2.00× from its low · 50% under its high'); assert.ok(!/NaN|Infinity/.test(lhChart(r))); }
// a price nobody could buy at isn't the low (pDAI, 7 Jun 2023: $257 traded all day)
{ const b = bars([0.001, ...Array(20).fill(10), 5]), r = lhFind(b, vol(b, (i) => (i ? 5000 : 257)), 10); assert.equal(r.lo.close, 5); assert.deepEqual(r.thin, { t: T0, close: 0.001, vol: 257 }); assert.equal(r.days, 21);
  const m = vol(b, () => 5000); m.delete(T0); assert.equal(lhFind(b, m, 10).lo.close, 5, 'nor is a day whose trading is unknown'); }
// below every close, or above it
{ const b = bars(Array(20).fill(0).map((_, i) => 10 + i)), v = vol(b, () => 5000), lo = lhFind(b, v, 4), hi = lhFind(b, v, 40); assert.ok(lo.atLow && lo.x === 1 && lo.pos === 0 && lo.ahead === 0); assert.match(lhShort(lo), /^at its lowest yet · 86% under/); assert.ok(hi.atHigh && hi.under === 0 && hi.pos === 1 && hi.ahead === 20); assert.match(lhShort(hi), /^4\.00× from its low · at its highest yet$/);
  const flat = bars(Array(20).fill(1)); assert.ok(!/NaN|Infinity/.test(lhChart(lhFind(flat, vol(flat, () => 5000), 1)))); }
// too little to go on
{ const b = bars(Array(13).fill(1)); assert.deepEqual(lhFind(b, vol(b, () => 5000), 1), { few: true, days: 13 }); const c = bars(Array(40).fill(1)); assert.equal(lhFind(c, vol(c, () => 90), 1).few, true); assert.equal(lhFind(c, vol(c, () => 5000), 0).few, true); }
assert.equal(lhX(1.6), '1.60×'); assert.equal(lhX(9.996), '10.0×'); assert.equal(lhX(99.96), '100×'); assert.equal(lhX(15272.6), '15,273×'); assert.equal(lhUnder(99.96), '99.9%', 'never 100%'); assert.equal(lhUnder(96.3), '96%');
console.log('low-high: thin days, new lows and highs, share of days ahead and wording OK');
