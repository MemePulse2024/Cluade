// "Did levels like these work before?" (js/05e-level-test.js). Run: node test/level-test.test.js
const assert = require('node:assert/strict');
const D = require('../js/05c-chart-draw.js'); Object.assign(globalThis, { cdSwings: D.cdSwings, cdZones: D.cdZones, cdMed: D.cdMed });
const { ltRun, ltScan, ltScore, ltState, ltSay, ltRace } = require('../js/05e-level-test.js');
const bar = (o, c) => ({ time: 0, open: o, close: c, high: Math.max(o, c) + 0.1, low: Math.min(o, c) - 0.1, volume: 1 });
const line = (f, n) => Array.from({ length: n }, (_, i) => bar(f(i - 1), f(i)));

// the race: up first, down first, and neither
assert.deepEqual(ltRace(line((i) => 100 + i, 50), 0, 5), { way: 1, end: 5 });
assert.deepEqual(ltRace(line((i) => 100 - i, 50), 0, 5), { way: -1, end: 5 });
assert.equal(ltRace(line(() => 100, 80), 0, 5).way, 0);

// a price that always turns at the same floor and ceiling: both held more often than usual
const wave = (i, p = 40) => Math.abs((((i % p) + p) % p) / (p / 2) - 1), zig = line((i) => 100 + 20 * wave(i), 1600), R = ltRun(zig);
assert.ok(R.support.n >= 20 && R.support.up > 0.9 && R.support.verdict === 1, JSON.stringify(R));
assert.ok(R.resistance.up < 0.1 && R.resistance.verdict === 1);

// nothing is known early: changing later candles never changes the levels touched earlier
const a = ltState(), b = ltState(), cut = zig.map((x, i) => (i > 800 ? bar(500, 500) : x));
ltScan(zig, 140, 700, a); ltScan(cut, 140, 700, b); assert.deepEqual(a, b);

// scanning in short bursts gives the same answer as in one go
const c = ltState(); for (let i = 140; i < 700; i += 20) ltScan(zig, i, i + 20, c); assert.deepEqual(a, c);

// verdicts and wording
const st = (s, r) => ({ any: [500, 500], support: s, resistance: r });
let q = ltScore(st([70, 30], [70, 30])); assert.equal(q.support.verdict, 1); assert.equal(q.resistance.verdict, -1);
assert.equal(ltSay('resistance', q.resistance, q.any)[0], 'Broke more often than usual');
assert.match(ltSay('resistance', q.resistance, q.any)[1], /100 touches\. It turned back down 30% .* down first 50%/);
q = ltScore(st([52, 48], [3, 2])); assert.equal(q.support.verdict, 0); assert.equal(q.resistance.verdict, null); assert.match(ltSay('resistance', q.resistance, q.any)[1], /Only 5 touches/);
assert.equal(ltRun(zig.slice(0, 200)), null);
console.log('level-test: race, touches, no early knowledge and verdicts OK');
