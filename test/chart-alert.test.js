// Tap the chart for a price alert (PUL-15): js/05-chart.js chartAlertAt turns a height on the chart into a price,
// keeps alerts in US dollars, and picks above/below from today's price. Run: node test/chart-alert.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../js/05-chart.js'), 'utf8');
const fn = src.slice(src.indexOf('function chartAlertAt'), src.indexOf('function offerChartAlert'));
const ctx = vm.createContext({}); vm.runInContext(fn + '\nthis.chartAlertAt = chartAlertAt;', ctx);
const { chartAlertAt } = ctx;
let n = 0; const ok = (name, f) => { f(); n++; console.log('  ✔ ' + name); };
const view = { plotH: 400, yMin: 1, yMax: 2 };   // the plot runs from y=16 (price 2) to y=416 (price 1)
ok('top of the plot is the highest price', () => assert.equal(chartAlertAt(16, view, 1.5, 1, true).px, 2));
ok('middle of the plot is halfway', () => assert.equal(chartAlertAt(216, view, 1.5, 1, true).px, 1.5));
ok('above today\'s price: an "above" alert', () => assert.equal(chartAlertAt(56, view, 1.5, 1, true).dir, 'above'));
ok('below today\'s price: a "below" alert', () => assert.equal(chartAlertAt(400, view, 1.5, 1, true).dir, 'below'));
ok('outside the plot (time axis, padding): nothing', () => { assert.equal(chartAlertAt(5, view, 1.5, 1, true), null); assert.equal(chartAlertAt(430, view, 1.5, 1, true), null); });
ok('pair chart: the level is turned into dollars at the pay-with price', () => {
  const a = chartAlertAt(16, view, 0.0000035, 0.0000051, false);   // 2 PLS per token, PLS at $0.0000051
  assert.ok(Math.abs(a.usd - 0.0000102) < 1e-12); assert.equal(a.dir, 'above');
});
ok('no live price yet: nothing', () => assert.equal(chartAlertAt(216, view, 0, 1, true), null));
console.log(`chart-alert: all ${n} checks passed`);
