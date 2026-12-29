// The trade plan's size from the pot and the risk % (planSize, planSizeSay, riskRead). Run: node test/plan-size.test.js
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), read = (f) => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8');
const w = read('07-watchlist.js'), h = read('02-helpers.js'), a = w.indexOf('function planOutcome('), b = w.indexOf('function planFeeWarning('), c = h.indexOf('function riskRead('), d = h.indexOf('function loadState()'); assert.ok(a > 0 && b > a && c > 0 && d > c);
const { planOutcome, planSize, planSizeSay, riskRead } = new Function('formatCompactUsd', `${w.slice(a, b)}${h.slice(c, d)}; return { planOutcome, planSize, planSizeSay, riskRead };`)((v) => `$${Math.round(v)}`);
const near = (x, y, m) => assert.ok(Math.abs(x - y) < 1e-6 * Math.max(1, Math.abs(y)), `${m}: ${x} vs ${y}`), per = (sl) => planOutcome(1, 1, 1.2, 1.4, sl).loss;
// what the plan says the stop costs is exactly the risk asked for, fees included, and it grows with the %
for (const risk of [0.5, 1, 2, 3, 5]) { const z = planSize(2000, risk, per(0.9)); near(planOutcome(z.put, 1, 1.2, 1.4, 0.9).loss, 2000 * risk / 100, `${risk}%`); assert.equal(z.most, null); }
near(planSize(2000, 2, per(0.9)).put, 2 * planSize(2000, 1, per(0.9)).put, 'twice the risk, twice the size'); assert.ok(planSize(2000, 1, per(0.98)).put > planSize(2000, 1, per(0.9)).put, 'a closer stop allows more');
{ const z = planSize(1000, 5, per(0.99)); assert.equal(z.put, 1000, 'never more than the pot'); near(z.most, per(0.99) * 100, 'the most the stop can cost'); assert.ok(z.loses < z.want); }
assert.equal(planSize(0, 1, 0.1), null); assert.equal(planSize(100, 1, 0), null); assert.equal(planSize(100, NaN, 0.1), null);
// typed numbers
assert.deepEqual(riskRead('2.5'), { v: 2.5, note: '' }); assert.equal(riskRead('0,5').v, 0.5); assert.equal(riskRead('10').v, 5); assert.match(riskRead('10').note, /5% is the most/); assert.equal(riskRead('0.01').v, 0.1); for (const x of ['', '0', '-3', 'abc']) assert.equal(riskRead(x).v, null);
// always a sentence that says what the two boxes did, or what is missing
const say = (o) => planSizeSay({ pot: 2000, risk: 1, by: 'risk', ready: true, z: planSize(2000, 1, 0.1), ...o });
assert.match(say({}), /^Risking 1% of \$2,000 is \$20, so you'd put in \$200 \(10% of your pot\)\.$/); assert.match(say({ risk: 3, z: planSize(2000, 3, 0.1) }), /3% of \$2,000 is \$60, so you'd put in \$600 \(30% of your pot\)\. That is a lot/);
assert.match(say({ pot: 0 }), /Type your pot/); assert.match(say({ ready: false, z: null }), /as soon as/); assert.match(say({ by: 'own', lossUsd: 8 }), /your own size.*\$8, which is 0\.4% of your pot/); assert.match(say({ risk: 3, z: planSize(2000, 3, 0.02) }), /Risking 3% would be \$60, but .*whole \$2,000 would lose \$40 \(2%\)/); assert.match(say({ risk: 5, z: planSize(2000, 5, 0.02) }), /Risking 5% would be \$100, but/); assert.match(say({ by: 'own', lossUsd: 0.001 }), /lose less than a cent, which is under 0\.01%/); assert.match(say({ note: '5% is the most you can risk here.' }), /^5% is the most/); assert.match(say({ poolUsd: 18000 }), /big trade for its \$18000 pools/);
console.log('plan-size: risk % to amount, limits and wording OK');
