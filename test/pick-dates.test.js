// "Pick dates" and the 14 October 2026 crash (js/08m-pick-dates.js, hooks in js/08b and js/08e). Run: node test/pick-dates.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const DAY = 86400, at = (s) => Date.parse(s) / 1000, near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const store = {}, c = vm.createContext({ console, setTimeout, clearTimeout, performance, URLSearchParams, cancelAnimationFrame() {}, $: () => null, psSite: () => 'garage369.win', document: { querySelector: () => null, querySelectorAll: () => [] }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)), getTimeframeSeconds: (tf) => ({ '15m': 900, '1h': 3600, '4h': 14400, '1D': 86400 })[tf], getLivePriceUsd: () => 0, PLS_NATIVE: 'x', contractChecks: {}, tokWarnText: () => '', mainElsewhere: () => '' });
for (const f of ['08c-bt-data.js', '08b-backtest-machine.js', '08e-bt-insights.js', '08f-bt-any.js', '08h-bt-other-dex.js', '08g-bt-finder.js', '08i-bt-bounce.js', '08l-test-my-trade.js', '08m-pick-dates.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), c, { filename: f });
const run = (code) => vm.runInContext(code, c), rp = run('rp'), T = run('BT_TOKENS'), J = (x) => JSON.parse(JSON.stringify(x));
const { rpdSay, rpdHist, rpdDayOf, rpdDaySay, rpdAllSay, rpCfgText, rpCfgParse, rpPrepare, rpRunAll, rpStats } = c, rpLink = run('rpLink'), rpPeriodName = run('rpPeriodName'), HEX = T.HEX.token;

// ---- what can be picked: 30 daily candles from 1 Jan, 5 needed first: 6 Jan to 30 Jan
const line = (n, step = DAY, from = at('2026-01-01'), px = () => 1) => Array.from({ length: n }, (_, i) => ({ time: from + i * step, open: px(i), high: px(i), low: px(i), close: px(i), volume: 1 }));
let H = rpdHist(line(30), DAY, 5); assert.deepEqual([H.lo, H.hi], [at('2026-01-06'), at('2026-01-30')]);
H = rpdHist(line(50, 4 * 3600), 4 * 3600, 7); assert.deepEqual([H.lo, H.hi], [at('2026-01-03'), at('2026-01-08')]);      // 50 four-hour candles end 08:00 on 9 Jan: that day isn't finished
assert.equal(rpdHist([], DAY, 5), null); assert.equal(rpdHist(null, DAY, 5), null);
// ---- every kind of wrong date gets its own plain sentence, and a right one gets none
const now = at('2026-06-10') + 5000, base = { from: at('2026-02-01'), to: at('2026-04-01'), step: DAY, now, hist: { first: at('2026-01-01'), lo: at('2026-01-20'), hi: at('2026-06-01') }, name: 'HEX', strat: 'Trend Shield', warm: 55 }, say = (x) => rpdSay({ ...base, ...x });
assert.equal(say({}), ''); assert.equal(say({ hist: null }), '');
assert.match(say({ from: 0 }), /^Pick both/); assert.match(say({ to: NaN }), /^Pick both/); assert.match(say({ from: base.to, to: base.from }), /Swap them round/);
assert.match(say({ to: at('2026-06-10') }), /has finished. The latest one is 9 Jun 2026\.$/, 'today is not over'); assert.match(say({ to: at('2030-01-01') }), /has finished/);
assert.match(say({ to: at('2026-02-19') }), /only 19 daily candles.*at least 20 days, or shorter candles/); assert.equal(say({ to: at('2026-02-20') }), '');
assert.match(say({ to: at('2026-02-03'), step: 14400 }), /only 18 4-hour candles.*at least 4 days/); assert.equal(say({ to: base.from, step: 3600 }), '', 'one whole day of hours is enough'); assert.ok(!/shorter/.test(say({ to: at('2026-02-05'), only: true })));
assert.match(say({ from: at('2026-01-19') }), /earliest From date here is 20 Jan 2026. Prices for HEX begin on 1 Jan 2026/); assert.match(say({ to: at('2026-06-02') }), /only in up to 1 Jun 2026/);
for (const x of [{ from: 0 }, { from: base.to + DAY }, { to: at('2030-01-01') }, { to: base.from }, { from: at('2025-01-01') }, { to: at('2026-06-02'), name: 'eHEX' }]) { const e = Object.assign(new Error(say(x)), { dates: true }), E = c.rpErrSay(e); assert.equal(E.text, say(x)); assert.equal(E.own, true); }
// ---- links: picked dates travel, old links open unchanged, and nothing odd gets through
const cfg = { ...J(rp.cfg), t: HEX, q: 'usd', tf: '4h', days: 180, strat: 'ema', params: { fast: 9, slow: 21 }, against: '', end: 0, from: at('2026-09-14'), to: at('2026-11-13') }, text = rpCfgText(cfg);
assert.match(text, /f=2026-09-14&u=2026-11-13/); assert.ok(!/&e=/.test(text)); assert.deepEqual(J(rpCfgParse(text)), cfg);
assert.deepEqual(J(rpCfgParse(rpLink(cfg, at('2026-11-13') + 72000).split('#bt=')[1])), cfg, 'the link is the same test');
const old = 't=HEX&q=pls&tf=1D&d=365&s=ema&p=fast.9_slow.21&e=1792454400&b=10000000'; assert.deepEqual([rpCfgParse(old).end, rpCfgParse(old).from, rpCfgParse(old).to, rpCfgParse(old).days], [1792454400, 0, 0, 365]); assert.equal(rpCfgText(rpCfgParse(old)), old);
const swap = (k, v) => { const q = new URLSearchParams(text); v == null ? q.delete(k) : q.set(k, v); return rpCfgParse(q.toString()); };
for (const [k, v] of [['f', '2026-12-01'], ['f', '2026-02-31'], ['f', '<b>'], ['f', null], ['u', null], ['u', '2026-9-1'], ['f', '']]) assert.equal(swap(k, v), null, `${k}=${v}`);
assert.equal(rpCfgParse(rpCfgText({ ...cfg, strat: 'manual', params: {} })).from, 0, 'a practice round has no picked dates');
// ---- saved settings: picked dates come back, older ones without them still load, broken ones are ignored
const saved = (x) => { store.pulsesignal_bt_cfg = JSON.stringify(x); Object.assign(rp.cfg, { from: 5, to: 5 }); c.rpRestoreCfg(); return [rp.cfg.strat, rp.cfg.from, rp.cfg.to, rp.cfg.days]; };
assert.deepEqual(saved(cfg), ['ema', cfg.from, cfg.to, 180]); { const { from, to, ...before } = cfg; assert.deepEqual(saved(before), ['ema', 0, 0, 180]); }
for (const bad of [{ from: cfg.to, to: cfg.from }, { from: 'x', to: 9 }, { from: cfg.from + 7, to: cfg.to }]) assert.deepEqual(saved({ ...cfg, ...bad }).slice(1, 3), [0, 0]);
saved(cfg); c.rpSaveCfg(); assert.equal(JSON.parse(store.pulsesignal_bt_cfg).from, cfg.from);
// the crash quick start is a look: your own settings are the ones kept, and "the last ..." gives your currency back
{ const keep = J(rp.cfg), W = run('rpdCrashSpan')(); rp.crashWas = { q: 'pls', strat: 'tscore', params: {}, tf: '1D', days: 730, against: '' }; Object.assign(rp.cfg, { q: 'usd', ...J(W) }); c.rpSaveCfg(); const x = JSON.parse(store.pulsesignal_bt_cfg); assert.deepEqual([x.q, x.strat, x.days, x.from, x.to], ['pls', 'tscore', 730, 0, 0]);
  rp.cfg.to -= DAY; c.rpSaveCfg(); assert.equal(JSON.parse(store.pulsesignal_bt_cfg).from, W.from, 'dates of your own are kept'); rp.crashWas = null; Object.assign(rp.cfg, keep); }
assert.equal(rpPeriodName(cfg), '14 Sept 2026 to 13 Nov 2026'.replace('Sept', new Date(cfg.from * 1000).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }))); assert.equal(rpPeriodName({ ...cfg, from: 0 }), '6 months');
// your last tests: an old entry and a new one side by side
store.pulsesignal_bt_saved = JSON.stringify([{ k: text, ret: 1, bh: 2, dd: -3, at: 1.79e9, u: 'usd' }, { k: old, ret: 1, bh: 2, dd: -3, at: 1.79e9, u: 'pls' }]); assert.equal(c.rpSavedLoad().length, 2);

(async () => {
  // ---- the run itself: only the picked days are traded, the strategy still sees what came before them, nothing after them exists
  const N = 1100, t0 = at('2024-01-01'), px = (i) => 1 + 0.4 * Math.sin(i / 9), all = line(N, DAY, t0, px), res = { t0: t0 - DAY, n: 1, tok: [1e12], quo: [1e12] };
  const load = async (sym, tf) => ({ bars: tf === '1h' ? line(10, 3600, t0) : all, sym, tf, reserves: res, plsReserves: res }), C = { ...cfg, tf: '1D', from: at('2025-03-01'), to: at('2025-06-30') };
  const P = await rpPrepare('HEX', C, 'ema', load), s = rpRunAll(P.sim), st = rpStats(s);
  assert.equal(s.b.t[s.start], C.from); assert.equal(s.b.t.at(-1), C.to); assert.equal(s.equity.length, 122); assert.equal(P.want, 122); assert.equal(s.bars.length, (C.to - t0) / DAY + 1);
  // the same numbers as the engine run by hand on the same candles, and holding worked out separately (0.29% each of 2 swaps, both ways, and next to no slippage in a pool this deep)
  const by = rpRunAll(run('rpNew')(all.slice(0, s.bars.length), { ...s.cfg, ind: null, startIdx: (C.from - t0) / DAY })); near(rpStats(by).ret, st.ret);
  near(st.bh, (px((C.to - t0) / DAY) / px((C.from - t0) / DAY) * 0.9971 ** 4 - 1) * 100, 1e-3);
  const err = async (x, k = 'ema') => { try { await rpPrepare('HEX', { ...C, ...x }, k, load); return ''; } catch (e) { assert.equal(e.dates, true); return e.message; } };
  assert.match(await err({ from: t0 }), /earliest From date here is 28 Jan 2024.*EMA crossover needs 27 candles/); assert.match(await err({ to: at('2027-06-01') }), /has finished|only in up to/); assert.match(await err({ to: C.from + DAY }), /only 2 daily/);
  // Compare starts every strategy with the slowest one: a stretch that leaves too little is refused, not shortened to nothing
  await assert.rejects(rpPrepare('HEX', { ...C, from: at('2024-01-30'), to: at('2024-02-25') }, 'ema', load, () => {}, () => {}, 55), /needs more history before these dates/);
  assert.equal(c.rpFirstDays({ ...C, from: at('2026-01-01') }, at('2026-01-31')), 30 + 27 + 2);
  assert.equal((await rpPrepare('HEX', { ...C, from: 0, to: 0, days: 180, end: C.to }, 'ema', load)).sim.b.t.at(-1), C.to, 'a shared test without picked dates still ends where it did');

  // ---- one day against holding, by hand: 100 -> 100 -> 60 -> 66. Out until the day after: 0; in all day: −40%
  const day = at('2026-10-14'), px4 = [100, 100, 100, 60, 66], bars = px4.map((x, i) => ({ time: day + (i - 3) * DAY, open: i ? px4[i - 1] : 100, high: 101, low: i === 3 ? 50 : Math.min(x, i ? px4[i - 1] : 100), close: x })), go = (orders, o = {}) => { const s = run('rpNew')(bars, { strat: 'manual', params: {}, unit: 'usd', startBal: 1000, cost: 0.01, startIdx: 1, ...o }); while (!s.done) { const x = orders[s.i]; if (x) c.rpOrder(s, x); c.rpStep(s); } return rpdDayOf(s, day); };
  let x = go({}); near(x.hold, -40); near(x.you, 0); assert.deepEqual([x.in0, x.in1, x.swaps], [0, 0, 0]); assert.match(rpdDaySay(x, 'HEX', 'usd'), /^Just holding HEX: −40\.0% in dollars that day\. This strategy: 0\.0%\. It was out of HEX all day\.$/);
  x = go({ 1: 'buy' }); near(x.you, -40); assert.match(rpdDaySay(x, 'HEX', 'usd', 'You'), /You were holding HEX all day/);
  x = go({ 1: 'buy', 2: 'sell' }); near(x.you, -1); assert.match(rpdDaySay(x, 'HEX', 'usd'), /began the day holding HEX and ended it out of HEX/);                    // sold at the day's first price, 1% cost
  x = go({ 2: 'buy' }); near(x.you, (0.99 * 0.6 - 1) * 100); assert.match(rpdDaySay(x, 'HEX', 'usd'), /began the day out of HEX and ended it holding HEX/);
  x = go({ 1: 'buy' }, { stopPct: 10 }); near(x.you, -10.9); assert.match(rpdDaySay(x, 'HEX', 'usd'), /A stop was hit that day: a real sale could have been much worse/);   // 90 × 0.99 of 100
  x = go({}, { unit: 'pls', usdPerUnit: [1, 1, 1, 0.7, 0.7] }); near(x.pls, -30); assert.match(rpdDaySay(x, 'HEX', 'pls'), /against PLS that day.*PLS itself went −30\.0% in dollars/);
  { const s = run('rpNew')(bars, { strat: 'manual', params: {}, startIdx: 3 }); rpRunAll(s); assert.equal(rpdDayOf(s, day), null, 'the test started that day: no close before it'); const z = run('rpNew')(bars.slice(0, 3), { strat: 'manual', params: {}, startIdx: 1 }); rpRunAll(z); assert.equal(rpdDayOf(z, day), null, 'ended before it'); }
  { const b = bars.map((v, i) => (i === 2 ? { ...v, close: 0 } : v)), s = rpRunAll(run('rpNew')(b, { strat: 'manual', params: {}, startIdx: 1 })); assert.equal(rpdDayOf(s, day), null, 'a zero price says nothing'); }
  // hours: the day is midnight to midnight, not one candle
  { const h = Array.from({ length: 72 }, (_, i) => ({ time: day - DAY + i * 3600, open: 1, high: 1, low: 1, close: i < 24 ? 1 : i < 48 ? 0.5 : 0.9 })), s = rpRunAll(run('rpNew')(h, { strat: 'manual', params: {}, startIdx: 3 })); near(rpdDayOf(s, day).hold, -50); }

  // ---- picked dates beside all its history
  const r = (ret, bh, traded = true) => ({ ret, bh, traded });
  assert.match(rpdAllSay(r(5, -20), r(-30, -10)), /fell behind holding, so these dates make it look better/); assert.match(rpdAllSay(r(5, -20), r(9, 3)), /ahead of holding there too/); assert.match(rpdAllSay(r(-9, 2), r(9, 3)), /^There it was ahead/); assert.match(rpdAllSay(r(-9, 2), r(-9, 3)), /behind holding there too/); assert.match(rpdAllSay(r(1, 2), r(3, 3.01)), /about the same/); assert.match(rpdAllSay(r(1, 2), r(0, 3, false)), /never traded/);
  Object.assign(rp.cfg, C); assert.equal(c.rpdRisks(rp.cfg, { allRun: { ret: -12, bh: -80 } })[0].short, 'On all its history: −12.0%, just holding −80.0%'); assert.equal(c.rpdRisks(rp.cfg, {})[0].title, 'Dates picked by hand'); assert.equal(c.rpdRisks({ ...C, from: 0 }).length, 0);

  // ---- the quick start is only offered with prices all the way across it, and its facts match our own candles
  const W = run('rpdCrashSpan')(), ask = (from, to, x = {}) => { rp.data = { sym: 'HEX', bars: line((to - from) / DAY, DAY, from), ...x }; return c.rpdCrashOk({ ...rp.cfg, t: HEX, strat: 'ema', params: {}, tf: '1D', from: 0, to: 0 }); };
  assert.deepEqual([W.from, W.to], [at('2026-09-14'), at('2026-11-13')]); assert.equal(ask(at('2026-01-01'), at('2026-12-01')), true); assert.equal(ask(at('2026-09-01'), at('2026-12-01')), false, 'too new'); assert.equal(ask(at('2026-01-01'), at('2026-11-13')), false, 'stops before the end'); assert.equal(ask(at('2026-01-01'), at('2026-12-01'), { short: {} }), false); assert.equal(ask(at('2026-01-01'), at('2026-12-01'), { sym: 'PLSX' }), false);
  const dir = path.join(__dirname, '../data/bt');
  if (fs.existsSync(dir)) for (const [k, want] of [['PLS', -30], ['PLSX', -30], ['HEX', -36], ['INC', -19], ['EHEX', -26], ['PRVX', -45]]) { const p = JSON.parse(fs.readFileSync(`${dir}/${k}/usd-1D.json`)), i = (W.from + 30 * DAY - p.t0) / DAY; assert.ok(Math.abs((p.c[i] / p.c[i - 1] - 1) * 100 - want) < 0.6, k); }
  console.log('pick dates: all passed');
})().catch((e) => { console.error(e); process.exit(1); });
