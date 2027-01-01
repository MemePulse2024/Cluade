// Current corrected candles have a different input series from the original
// vault. Compare both implementations on exactly those prices, with all costs.
// CI also runs the unchanged score-check.js against the original input series.
const assert = require('node:assert/strict');
const C = require('../lib/candles.js'), F = require('../lib/families.js'), V = require('../lib/vault.js');
const T = require('../../js/13c-trend-score.js');
const grid = F.gridRefine();
assert.deepEqual(T.tsGrid(), grid.map(({ id, ...cfg }) => cfg));
const hourly = C.candles('PLS', '1h', 'usd');
const ph = { t: hourly.map(x => x.time), c: hourly.map(x => x.close) };
assert.equal(C.SYMS.length, 6);
for (const sym of C.SYMS) {
  const bars = C.candles(sym, '1D', 'usd'), n = bars.length, start = V.devEnd(n);
  assert.ok(start > 0 && start < n);
  const lab = F.view(bars), app = T.tsView(bars);
  let sum = 0;
  for (const cfg of grid) {
    const signals = F.wantOf(lab, cfg, F.regimeFor(lab, ph, cfg.regime, 86400));
    assert.deepEqual(T.tsWant(app, cfg, T.tsRegime(app, ph, cfg.regime, 86400)), signals, sym + ' signals');
    sum += F.simulate(lab, signals, start, n, 0.0059, cfg.trail).ret;
  }
  const actual = T.tsBacktest(bars, ph, start, n);
  assert.ok(Math.abs(actual - sum / grid.length) < 1e-9, sym + ' corrected history split return');
  console.log(sym, grid.length, 'settings and corrected split agree');
}
