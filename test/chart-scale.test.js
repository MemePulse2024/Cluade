// The chart's price range (js/05-chart.js autoYRange): one freak wick can't squash the chart. Run: node test/chart-scale.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../js/05-chart.js'), 'utf8');
const ctx = vm.createContext({}); vm.runInContext(src.slice(src.indexOf('function autoYRange'), src.indexOf('function recomputeAutoYBounds')) + '\nthis.f = autoYRange;', ctx);
const f = ctx.f; let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
const bars = Array.from({ length: 100 }, (_, i) => ({ open: 1, close: 1.01, low: 0.99, high: 1.02 }));
ok('normal candles: the full wick range', () => assert.deepEqual([...f(bars, 0, 99)], [0.99, 1.02]));
ok('one freak wick down to 0.6 is ignored', () => { const b = bars.map(x => ({ ...x })); b[40].low = 0.6; assert.deepEqual([...f(b, 0, 99)], [0.99, 1.02]); });
ok('a real move (many candles) is kept', () => { const b = bars.map((x, i) => i > 60 ? { open: 1.2, close: 1.3, low: 1.19, high: 1.31 } : x); assert.deepEqual([...f(b, 0, 99)], [0.99, 1.31]); });
ok('a candle body is never cut, however extreme', () => { const b = bars.map(x => ({ ...x })); b[10] = { open: 1, close: 1.8, low: 1, high: 1.8 }; assert.equal(f(b, 0, 99)[1], 1.8); });
ok('few candles on screen: nothing ignored', () => { const b = bars.slice(0, 20).map(x => ({ ...x })); b[5].low = 0.6; assert.equal(f(b, 0, 19)[0], 0.6); });
console.log(`chart-scale: all ${n} checks passed`);
