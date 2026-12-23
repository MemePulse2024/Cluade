// "Draw this chart for me" (js/05c-chart-draw.js). Run: node test/chart-draw.test.js
const assert = require('node:assert/strict');
const { cdRead, cdLine, cdSwings, cdShape, cdSay } = require('../js/05c-chart-draw.js');
const make = (f, n = 140, vol = () => 10) => Array.from({ length: n }, (_, i) => { const o = f(i - 1), c = f(i); return { time: 1000 + i * 60, open: o, close: c, high: Math.max(o, c) + 0.2, low: Math.min(o, c) - 0.2, volume: vol(i) }; });
const wave = (i, p = 20) => Math.abs((((i % p) + p) % p) / (p / 2) - 1);                  // 0..1..0 zigzag

// bouncing between 100 and 110: a floor, a ceiling and going sideways
const flat = cdRead(make((i) => 100 + 10 * wave(i))), by = (R, k) => R.items.find((x) => x.key === k);
assert.equal(flat.shape[0], 'Going sideways'); assert.ok(Math.abs(by(flat, 'support').px - 99.8) < 0.5 && Math.abs(by(flat, 'resistance').px - 110.2) < 0.5); assert.ok(by(flat, 'support').touches >= 4);
// the same zigzag climbing, falling, and squeezing
assert.equal(cdRead(make((i) => 100 + i * 0.3 + 10 * wave(i))).shape[0], 'Moving up between two lines');
assert.equal(cdRead(make((i) => 200 - i * 0.3 + 10 * wave(i))).shape[0], 'Moving down between two lines');
assert.equal(cdRead(make((i) => 100 + (wave(i) - 0.5) * (30 - i * 0.18))).shape[0], 'A squeeze (triangle)');
// a straight climb has no turning points: nothing is forced
const up = cdRead(make((i) => 100 + i)); assert.equal(up.items.length, 0); assert.equal(up.shape[0], 'No clear trend lines');
// a floor that has been broken at the end is not drawn as a line that held
const broke = make((i) => (i > 133 ? 100 - (i - 133) * 3 : 100 + 10 * wave(i))), sw = cdSwings(broke); assert.equal(cdLine(broke, sw.lows, 1, sw.size), null);
// one wild wick doesn't become a level; one busy candle is circled
const wick = make((i) => 100 + 10 * wave(i), 140, (i) => (i === 70 ? 90 : 10)); wick[70].high = 500; const W = cdRead(wick); assert.ok(W.items.every((x) => !(x.px > 120))); assert.equal(by(W, 'busy').times, 9); assert.equal(by(W, 'busy').t0, wick[70].time);
assert.equal(by(flat, 'busy'), undefined); assert.equal(cdRead(make((i) => 100, 30)), null);
assert.match(cdSay(by(flat, 'support'), 105, (v) => v.toFixed(0))[1], /Around 100, 5\.0% below now\. The price turned here \d+ times/);
assert.match(cdShape(null, null, 100, 1)[1], /better than forcing one/);
// trend, RSI and what to watch
const { cdTrend, cdTrendSay, cdWatch } = require('../js/05c-chart-draw.js');
const T1 = cdTrend(make((i) => 100 + i + wave(i, 5))), T2 = cdTrend(make((i) => 300 - i - wave(i, 5))); assert.ok(T1.dir === 1 && T1.rsi > 60 && T2.dir === -1 && T2.rsi < 40);
assert.equal(cdTrend(make(() => 100, 140)).dir, 0); assert.equal(cdTrendSay({ dir: 0, rsi: 50 })[1][0], 'RSI 50');
const w = cdWatch(flat.items, (v) => v.toFixed(0)); assert.match(w[0], /turned before is 110/); assert.match(w[1], /turned before is 100/); assert.match(cdWatch([], String)[0], /no level to watch/);
for (const k of ['support', 'resistance']) assert.ok(flat.items.filter((x) => x.key === k).length <= 2);
console.log('chart-draw: levels, lines, shapes and wording OK');
