// Until the other coin's own past prices arrive, a PLS chart is only a dollar chart at today's PLS price (1 Jan 2027: for the first second the
// PLSX chart said EMA20 0.68524, then 0.68035). It may be shown, marked as rough; nothing may be worked out from it. Run: node test/chart-rough.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const read = (f) => fs.readFileSync(`${__dirname}/../js/${f}`, 'utf8'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const bar = (i, c) => ({ time: i * 900, open: c, high: c, low: c, close: c, volume: 1 });
const ctx = vm.createContext({ state: { candleCache: {} }, histKey: (a, t) => `${a}_${t}`, USDC_NATIVE: '0xU', PLS_NATIVE: '0xP', wplsHourlyVer: 0, wplsHourlyRows: null, getTimeframeSeconds: () => 900, getQuoteUsdPrice: () => 2, sanitizeOhlcvBars: (x) => x, fillGaps: (x) => x, pairCandle: (t, q) => ({ ...t, close: t.close / q.close }), wplsRange: () => null, despikeBars: (x) => x });
vm.runInContext(cut(read('04-history.js'), 'const pairMemo = new Map();', '// Real candles only. Returns []') + ';this.derive = derivePairBars;', ctx);
const C = ctx.state.candleCache; C['0xt_15m'] = { version: 1, bars: Array.from({ length: 40 }, (_, i) => bar(i, 10 + i)) };
const bare = ctx.derive('0xt', '0xp', '15m', false); assert.equal(bare, null, 'levels, signals and past changes get nothing');
const shown = ctx.derive('0xt', '0xp', '15m', false, true); assert.equal(shown.rough, true); assert.equal(shown.bars.length, 40);
assert.equal(ctx.derive('0xt', '0xp', '15m', false), null, 'the chart having asked first changes nothing');
assert.equal(ctx.derive('0xt', '0xu', '15m', false).rough, false, 'dollars need no other coin');
C['0xp_15m'] = { version: 1, exhausted: true, bars: Array.from({ length: 40 }, (_, i) => bar(i, 1 + i / 100)) };
const real = ctx.derive('0xt', '0xp', '15m', false); assert.equal(real.rough, false); assert.ok(Math.abs(real.bars[0].close - 10) < 1e-9, "the other coin's own past price, not today's");
// only the newest 10 candles of the other coin are in: the chart may show the rest, marked; nothing else gets them
C['0xp_15m'] = { version: 2, bars: Array.from({ length: 10 }, (_, i) => bar(30 + i, 2)) };
const part = ctx.derive('0xt', '0xp', '15m', false, true); assert.equal(part.bars.length, 40); assert.equal(part.rough, false); assert.equal(part.roughTo, 29 * 900);
assert.equal(ctx.derive('0xt', '0xp', '15m', false).bars.map((b) => b.time / 900).join(), '30,31,32,33,34,35,36,37,38,39');
// the chart says so, in lines that fit a small phone
const say = new Function(`${cut(read('05-chart.js'), 'function chartRoughSay', 'function fmtShortDate')}; return chartRoughSay;`)(), rows = say('PLS', false, (t) => t.length * 6.6, 170);
assert.equal(rows.join(' '), "Still loading PLS's past prices. These candles are rough until then"); assert.ok(rows.every((r) => r.length * 6.6 <= 170));
const chart = read('05-chart.js'); assert.match(chart, /derivePairBars\(tLow, qLow, tf, inUsd, true\)/); assert.match(chart, /if \(chartRough \|\| chartRoughTo >= bars\[iStart\]\.time\) \{/); assert.equal(say('PLS', true, () => 1, 9).join(' '), "Still loading PLS's past prices. Older candles are rough until then");
const draw = read('05c-chart-draw.js'); assert.match(draw, /if \(chartRough \|\| \(chartRoughTo && bars\[0\]\?\.time <= chartRoughTo\)\) return showToast/, 'no levels drawn from them'); assert.match(draw, /usd < getLivePriceUsd\(.*\) \? 'below' : 'above'/, 'an alert from an older drawing points the right way');
for (const id of ['ema20', 'ema9', 'rsi-top']) assert.match(chart, new RegExp(`\\$\\('hud-${id}'\\)\\.textContent = [^;]*chartRough \\? '[^']*…'`), `${id} is left open meanwhile`);

// no candles: no plan. Before, a stop 2% away was made up and called "worked out from how much it usually moves".
const an = vm.createContext({ state: { orderflowByAddr: {}, analysisByAddr: {}, customPlanOverrides: {}, strategy: 'SCALP', timeframe: '15m', selectedAddress: '0xt', tradeCurrency: '0xp' }, getMarketData: () => ({ liquidityUsd: 1e6, volume24h: 1e6 }), getPairSpotPrice: () => 5, getInstantCachedBars: () => an.bars, computeEma: (x) => x, seriesRsi: (x) => x, tradeLevels: (e, r, a, b) => ({ sl: e - r, tp1: e + a * r, tp2: e + b * r }), $: () => null, priceFeedStatus: 'ok', ownCutOf: () => 0, planOutcome: new Function(`${cut(read('07-watchlist.js'), 'function planOutcome', '\n}\n')}}; return planOutcome;`)() });
vm.runInContext(cut(chart, 'function analyzeToken', 'function recomputeAllAnalyses') + ';this.analyze = analyzeToken;', an);
an.bars = []; assert.equal(an.analyze('0xt', '0xp').measured, false);
an.bars = Array.from({ length: 60 }, (_, i) => ({ ...bar(i, 5), high: 5.1, low: 4.9 })); const p = an.analyze('0xt', '0xp'); assert.equal(p.measured, true); assert.ok(Math.abs(p.stopLoss - (5 - 0.3)) < 1e-9, '1.5 times the average move of 0.2');
an.bars = []; an.state.customPlanOverrides['0xt_0xp_SCALP'] = { buyZone: 5, tp1: 6, tp2: 7, stopLoss: 4 }; assert.equal(an.analyze('0xt', '0xp').measured, true, 'your own lines stay');
// the market checks can fail: the short average under the long one is no uptrend, and a plan that loses more than it wins after fees isn't "2x"
const gate = (q, re) => q.gates.find((g) => re.test(g.name)); an.computeEma = (x, n) => x.map(() => (n === 9 ? 4.99 : 5)); delete an.state.customPlanOverrides['0xt_0xp_SCALP'];
const wild = Array.from({ length: 60 }, (_, i) => ({ ...bar(i, 5), high: 5.1, low: 4.9 })), calm = wild.map((b) => ({ ...b, high: 5.005, low: 4.995 }));
an.bars = calm; const low = an.analyze('0xt', '0xp'); assert.equal(gate(low, /^Short trend up/).pass, false); assert.equal(gate(low, /^Win beats loss/).pass, false, 'the fees eat a 0.6% move');
an.bars = wild; assert.equal(gate(an.analyze('0xt', '0xp'), /^Win beats loss/).pass, true); assert.equal('confidence' in low, false, 'no made-up confidence figure');
// scrolled back on a phone: a way back to today that isn't folded away in the settings
assert.match(chart, /newest\.hidden = !\(n && chartView\.endIdx < n - 1\)/); assert.match(fs.readFileSync(`${__dirname}/../index.html`, 'utf8'), /id="native-chart-stage"[\s\S]{0,500}id="chart-newest" hidden/);
console.log('chart-rough: marked as rough, nothing worked out from it, no plan without candles');
