// The trade plan's "what it means for your money" (planOutcome in js/07-watchlist.js): half sold at target 1, the
// rest at target 2, PulseX's 0.29% fee on the buy and on each sell. Run: node test/plan-outcome.test.js
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', '07-watchlist.js'), 'utf8');
const m = src.match(/function planOutcome\([\s\S]*?\n}\n/);
assert.ok(m, 'planOutcome is in js/07-watchlist.js');
const planOutcome = new Function(`${m[0]}; return planOutcome;`)();

let pass = 0;
const check = (name, fn) => { fn(); pass++; console.log('  ✔', name); };
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${msg}: ${a} vs ${b}`);

check('tokens bought: the money in, less the 0.29% fee, at the buy price', () => {
  near(planOutcome(1000, 2, 2.2, 2.4, 1.9).tokens, 1000 * 0.9971 / 2, 'tokens');
});
check('both targets: half sold at target 1, half at target 2, each sale paying the fee', () => {
  const o = planOutcome(100, 1, 1.01, 1.02, 0.99), tok = 100 * 0.9971;
  near(o.win, tok * 1.015 * 0.9971 - 100, 'win');
  assert.ok(o.win < 2 && o.win > 0.9, `about +0.91, not the +2 a "sell it all at target 2, no fees" sum gives (${o.win})`);
});
check('the stop: everything sold at the stop, paying the fee: a bit more than the stop distance', () => {
  const o = planOutcome(100, 1, 1.01, 1.02, 0.99);
  near(o.loss, 100 - 100 * 0.9971 * 0.99 * 0.9971, 'loss');
  assert.ok(o.loss > 1 && o.loss < 1.7, `${o.loss}`);
});
check('targets too close to cover the fees show as a loss, not a gain', () => {
  assert.ok(planOutcome(100, 1, 1.002, 1.004, 0.99).win < 0);
});
const warning = new Function(src.match(/function planFeeWarning\([\s\S]*?\n}/)[0] + '; return planFeeWarning;')();
check('warn when the stop costs more than the split exit earns', () => {
  assert.match(warning(planOutcome(100, 1, 1.01, 1.02, 0.99)), /loses more/);
});
check('distinguish no profit from a small gain', () => {
  assert.match(warning(planOutcome(100, 1, 1.002, 1.004, 0.99)), /no profit/);
  assert.match(warning({win: 0, loss: 1}), /no profit/);
});
check('clear warning for missing levels or sufficient reward', () => {
  assert.equal(warning(null), '');
  assert.equal(warning({win: 1, loss: 1}), '');
  assert.equal(warning(planOutcome(100, 1, 1.04, 1.08, 0.99)), '');
});
check('a token that keeps 5% of every trade: taken off the buy and off each sale', () => {
  const inn = 1 - 0.9971 * 0.95, o = planOutcome(100, 1, 1.1, 1.2, 0.9, inn, 0.5, inn);
  near(o.win, 100 * 0.9971 * 0.95 * 1.15 * 0.9971 * 0.95 - 100, 'win'); near(o.loss, 100 - 100 * 0.9971 * 0.95 * 0.9 * 0.9971 * 0.95, 'loss');
  assert.match(src, /feeIn = 1 - 0\.9971 \* \(1 - \(ownCut\?\.buy \|\| 0\)\)/, 'the plan card uses what the Token check measured');
});
console.log(`plan-outcome: all ${pass} checks passed`);
