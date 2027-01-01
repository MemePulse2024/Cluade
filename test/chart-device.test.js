// Coming back: the candles this device kept are on the chart before anything is asked outside, and never pass for new. 1 Jan 2027: a second visit on a phone
// with GeckoTerminal busy looked at an empty chart for 8 seconds, with yesterday's candles in the phone all along. Run: node test/chart-device.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const read = (f) => fs.readFileSync(`${__dirname}/../js/${f}`, 'utf8'), src = read('04-history.js'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const NOW = 1798816000 - (1798816000 % 900) + 100, bar = (time, px) => ({ time, open: px, high: px, low: px, close: px, volume: 1 });
function app({ age, answer }) {                                                  // age: how many candles ago the device last looked
  const last = NOW - (NOW % 900) - age * 900, arr = new Float64Array(300 * 6); for (let i = 0; i < 300; i++) arr.set([last - (299 - i) * 900, 2, 2, 2, 2, 1], i * 6);
  const asked = [], told = [], ctx = vm.createContext({ Date: { now: () => NOW * 1000 }, state: { candleCache: {}, poolPins: { t: 'p' }, orderflowByAddr: {} }, HIST_DB_VERSION: 5, idbGet: async () => ({ v: 5, pool: 'p', n: 300, data: arr }), savePoolPins() {}, warmSnapshots() {}, getTimeframeSeconds: () => 900,
    USDC_NATIVE: '0xUSD', PLS_NATIVE: '0xp', wplsHourlyRows: null, wplsHourlyVer: 0, despikeBars: (b) => b, fillGaps: (b) => b, sanitizeOhlcvBars: (b) => b, KNOWN_PRIMARY_POOLS: {}, fetchOhlcvPage: async (h) => { asked.push(ctx.see()); return answer(h); } });
  vm.runInContext(`${cut(src, 'const histKey', '\n')}\nconst histListeners = new Set();
    ${cut(src, '// The candles this device kept', 'function loadPoolPins')}
    ${cut(src, 'function ensureHist', '// PULSEX SUBGRAPH SOURCE').split('// =====')[0]}
    ${cut(src, 'function syncLatest', '// One page further back in time')}
    ${cut(src, 'const pairMemo', 'function getInstantCachedBars')}
    this.h = ensureHist('t', '15m'); this.see = () => ({ chart: derivePairBars('t', '0xusd', '15m', true, true), rest: derivePairBars('t', '0xusd', '15m', true) });
    this.init = () => initHist(this.h, 0, () => true); this.device = () => histFromDevice(this.h);`, ctx);
  return { ctx, asked, told, last };
}
(async () => {
  // an hour and more away: the chart has them before the first answer, everything that counts with candles waits
  let a = app({ age: 40, answer: () => ({ status: 'ok', bars: [bar(a.last, 2), bar(NOW - (NOW % 900), 3)] }) });
  await a.ctx.device(); let s = a.ctx.see(); assert.equal(s.chart.bars.length, 300); assert.equal(s.chart.old, a.last, 'says up to when'); assert.equal(s.rest, null, 'plans, levels and signals don\'t count with old candles');
  assert.equal(a.asked.length, 0); assert.equal(await a.ctx.init(), 'ok');
  assert.equal(a.asked[0].chart.bars.length, 300, 'on screen before the answer'); s = a.ctx.see(); assert.equal(s.chart.old, 0); assert.equal(s.rest.bars.length, 301); assert.equal(s.rest.bars.at(-1).close, 3);
  // a minute away: nothing is missing but the candle that is being made, so they count at once
  a = app({ age: 1, answer: () => ({ status: 'ok', bars: [] }) }); await a.ctx.device(); assert.ok(a.ctx.see().rest); await a.ctx.init();
  // nothing answers: they stay on the chart, still marked; a quiet token nobody traded since is up to date, not old
  a = app({ age: 40, answer: () => ({ status: 'fail' }) }); assert.equal(await a.ctx.init(), 'fail'); s = a.ctx.see(); assert.equal(s.chart.old, a.last); assert.equal(s.rest, null);
  a = app({ age: 40, answer: () => ({ status: 'ok', bars: [] }) }); assert.equal(await a.ctx.init(), 'ok'); s = a.ctx.see(); assert.equal(s.chart.old, 0); assert.ok(s.rest);
  // the page: reads them before the download starts, says so on the chart, and no live price is drawn next to them
  const chart = read('05-chart.js'), load = cut(chart, 'async function loadAndRenderSelectedChart', '\n}\n'); assert.ok(load.indexOf('histFromDevice') > 0 && load.indexOf('histFromDevice') < load.indexOf('startChartHistory()'));
  assert.match(cut(chart, 'function applyLiveTick', '\n}\n'), /\|\| chartOld\) return/); assert.match(chart, /if \(chartOld && !chartRough\) onChart\(/); assert.match(read('05c-chart-draw.js'), /if \(chartOld\) return showToast/);
  const say = new Function(`${cut(chart, 'function chartWords', 'function fmtShortDate')}; return [chartOldSay, chartWords];`)(); assert.match(say[0](NOW), /^Candles from your last visit, up to .+\. Newer ones aren't in yet$/); assert.ok(say[1](say[0](NOW), (t) => t.length * 6.6, 170).every((r) => r.length * 6.6 <= 170));
  console.log('chart-device: kept candles first, marked as old until the newest are in');
})().catch((e) => { console.error(e); process.exit(1); });
