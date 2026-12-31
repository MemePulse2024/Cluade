// "Since you tested it" (js/08m-bt-since.js). Run: node test/bt-since.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const D = require('../js/08c-bt-data.js'); Object.assign(globalThis, D, require('../js/13c-trend-score.js')); const M = require('../js/08b-backtest-machine.js'); Object.assign(globalThis, M);
const I = require('../js/08e-bt-insights.js'); Object.assign(globalThis, I); globalThis.rpPct = (v) => (Math.abs(v) < 0.05 ? '0.0%' : `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}%`); globalThis.rpDate = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const S = require('../js/08m-bt-since.js'), { snNow, snKeep, snFrom, snDue, snRun, snBox } = S, snLine = (x) => S.snLine(x).replace(/<\/?span[^>]*>/g, '');
const { rpNew, rpStep, rpRunAll, rpStats } = M, DAY = 86400, T0 = 1.7e9 - 1.7e9 % DAY, near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const mk = (px, step = DAY) => px.map((c, i) => { const o = i ? px[i - 1] : c; return { time: T0 + i * step, open: o, high: Math.max(o, c), low: Math.min(o, c), close: c, volume: 1 }; });
const COST = 0.01, sim = (bars, x = {}) => rpRunAll(rpNew(bars, { strat: 'shield', params: { n: 3 }, unit: 'usd', startBal: 1000, cost: COST, startIdx: 5, tfSec: DAY, ...x }));

// ---- by hand ----
// a 3-day average. Tested at noon on day 9, so day 10 is the first candle not seen: it opens at 10. Its close, 11, is above the average, so it buys at the
// next open (11), and holds. The last close is 14.3. It paid 1% to get in and 1% to get out; holding bought at 10.
{ const px = [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 11, 12.1, 13.2, 14.3], b = mk(px), r = snRun(sim(b), T0 + 9.5 * DAY);
  assert.equal(r.days, 4); assert.equal(r.t0, T0 + 10 * DAY); near(r.ret, (0.99 * 14.3 / 11 * 0.99 - 1) * 100); near(r.bh, (0.99 * 14.3 / 10 * 0.99 - 1) * 100); assert.deepEqual([r.trades, r.open, r.none, r.early], [0, true, false, true]);
  // tested exactly as a candle opened, and an older saved test (its last candle's own time): both start at the next one
  assert.equal(snRun(sim(b), T0 + 9 * DAY).t0, T0 + 10 * DAY); assert.equal(snRun(sim(b), T0 + 9 * DAY - 1).t0, T0 + 9 * DAY);
  // it had been holding since day 4 in the long test; here it starts flat, with the same money
  const up = mk(px.map((_, i) => 10 + i)), long = sim(up), s = snRun(long, T0 + 9.5 * DAY); assert.equal(long.pos.i, 6); near(s.ret, (0.99 * 23 / 20 * 0.99 - 1) * 100);
  assert.equal(snRun(sim(b), T0 + 12.5 * DAY).days, 1); assert.equal(snRun(sim(b), T0 + 13 * DAY), null); assert.equal(snRun(sim(b), T0 + 900 * DAY), null);   // one day; nothing new yet
  assert.equal(snRun(sim(b), T0 - DAY), null);                                                     // the indicators have nothing behind them there: no answer rather than a wrong period
}
// never bought: no result to judge, however many days
{ const b = mk(Array.from({ length: 60 }, (_, i) => 100 * 0.98 ** i)), r = snRun(sim(b), T0 + 20 * DAY); assert.deepEqual([r.days, r.ret, r.none, r.early], [39, 0, true, true]); assert.match(snLine(r), /^Since you tested it, 39 days: no trade yet · holding −\d+\.\d%\. Too early to tell\.$/); assert.match(snBox(r, 'X', 'HEX'), /has not bought anything/); }
// the 14-day line
{ const b = mk(Array.from({ length: 40 }, (_, i) => 10 + Math.sin(i / 2))), at = (n) => snRun(sim(b), T0 + (39 - n) * DAY + 5); assert.deepEqual([at(13).days, at(13).early, at(14).days, at(14).early], [13, true, 14, false]);
  assert.match(snLine(at(13)), /, 13 days: <b class="">.*Too early to tell\.$/); assert.match(snLine(at(14)), /, 14 days: <b class="(ok|bad)?">[+−]?\d+\.\d%<\/b> · holding [+−]?\d+\.\d%$/); assert.doesNotMatch(snBox(at(14), 'X', 'HEX'), /Too early/); }
// 4-hour candles: whole days only, and the days before the first full one say nothing
{ const b = mk(Array.from({ length: 100 }, (_, i) => 10 + Math.sin(i / 5)), 14400), s = sim(b, { tfSec: 14400 }); assert.equal(snRun(s, T0 + 80 * 14400).days, 3); assert.equal(snRun(s, T0 + 94 * 14400), null); assert.equal(snRun(s, T0 + 93 * 14400).days, 1); }
// a zero price or a price that jumps: never NaN on the page
{ const px = Array.from({ length: 30 }, () => 10); px[25] = 100; const r = snRun(sim(mk(px)), T0 + 10 * DAY); assert.equal(r.jump, true); assert.match(snLine(r), /One candle decides most of this/); const z = mk(px); z[15].open = 0; const q = snRun(sim(z), T0 + 14 * DAY); assert.ok(q === null || isFinite(q.bh)); }

// ---- no use of later prices, on real candles ----
const L = (f) => D.btUnpack(JSON.parse(fs.readFileSync(path.join(__dirname, '../data/bt', f)))), hex = L('HEX/pls-1D.json'), hexU = L('HEX/usd-1D.json'), hex4 = L('HEX/pls-4h.json'), ph = L('PLS/usd-1h.json'), ext = { usdBars: hexU, plsHourly: { t: ph.map((x) => x.time), c: ph.map((x) => x.close) } };
const eh = L('EHEX/pls-1D.json'), all = { shield: [hex, {}], ema: [hex4, { tfSec: 14400 }], rsi: [hex4, { tfSec: 14400 }], supertrend: [hex, {}], trend: [hex, { ext }], tscore: [hex, { ext }], pair: [hex, { ext: { mainSym: 'HEX', alt: { sym: 'EHEX', bars: eh } } }] };
for (const [strat, [bars, x]] of Object.entries(all)) {
  const cfg = { strat, unit: 'pls', startBal: 1e6, cost: 0.0059, tfSec: DAY, startIdx: 200, sizing: /^t|pair/.test(strat) ? null : { mode: 'vol', adjust: true }, ...x }, step = cfg.tfSec, last = bars.at(-1).time, from = last - 70 * DAY, whole = rpNew(bars, cfg), r = snRun(whole, from); assert.ok(r, strat);
  // the same, with every candle after day 40 cut off before anything is worked out: identical trades and balances up to there
  const cutN = bars.findIndex((c) => c.time > last - 30 * DAY), small = rpNew(bars.slice(0, cutN), cfg), i = bars.findIndex((c) => c.time > from), go = (s) => { const p = rpNew(s.bars, { ...s.cfg, ind: s.ind, startIdx: i }); while (p.i < cutN - 1) rpStep(p); return p; }, a = go(whole), b = go(small);
  const eq = (s) => s.equity.slice(0, -1).map((e) => e.v), ev = (s) => s.events.map((e) => [e.i, e.side, e.px]); assert.equal(a.start, i); assert.deepEqual(eq(a), eq(b), strat); assert.deepEqual(ev(a), ev(b), strat);
  // and it is what the machine says for a test that starts on that candle
  const m = rpStats(rpRunAll(rpNew(bars, { ...cfg, startIdx: i }))); near(r.ret, m.ret); near(r.bh, m.bh);
}

// ---- the money, worked out another way: own averages, own trades, no engine ----
{ const c = hex4.map((x) => x.close), o = hex4.map((x) => x.open), ema = (p) => { const k = 2 / (p + 1); let e = 0, s = 0; return c.map((x, i) => { if (i < p) { s += x; e = s / p; return i === p - 1 ? e : NaN; } return (e = x * k + e * (1 - k)); }); }, f = ema(9), g = ema(21), keep = 1 - 0.0059;
  for (const back of [15, 40, 90, 200, 365]) {
    const from = hex4.at(-1).time - back * DAY + 1234; let i = 0; while (hex4[i].time <= from) i++; let cash = 1e6, tok = 0, n = 0; const first = i;
    for (let j = first; j < c.length - 1; j++) { const up = f[j] > g[j], was = f[j - 1] > g[j - 1]; if (!tok && up && !was) { tok = cash * keep / o[j + 1]; cash = 0; } else if (tok && !up && was) { cash = tok * o[j + 1] * keep; tok = 0; n++; } }
    const end = cash + tok * c.at(-1) * keep, hold = keep * keep * c.at(-1) / o[first] - 1, r = snRun(rpNew(hex4, { strat: 'ema', unit: 'pls', startBal: 1e6, cost: 0.0059, tfSec: 14400, startIdx: 100 }), from);
    near(r.ret, (end / 1e6 - 1) * 100, 1e-6); near(r.bh, hold * 100, 1e-6); assert.equal(r.trades, n); assert.equal(r.open, tok > 0); } }

// ---- the first day is kept ----
{ const now = T0 + 100 * DAY; assert.equal(snKeep(undefined, now), now); assert.equal(snKeep({ first: T0 + 5, at: T0 + 90 * DAY }, now), T0 + 5); assert.equal(snKeep({ at: T0 + 9 * DAY }, now), T0 + 9 * DAY); for (const bad of [null, 'x', '1700000000', NaN, -1, 0, 9e99]) assert.equal(snKeep({ first: bad, at: T0 }, now), T0);
  assert.equal(snFrom({ first: T0, at: now }, now), T0); assert.equal(snFrom({ at: T0 + 3 }, now), T0 + 3); assert.equal(snFrom({ first: now + 40 * DAY, at: T0 + 7 }, now), T0 + 7);       // a first day still to come: the clock was wrong
  // the phone's clock against the prices in hand
  const d = (x = {}) => ({ bars: [{ time: now - DAY }], recentOk: true, ...x }); assert.equal(snNow(d(), DAY, now), now); assert.equal(snNow(d(), DAY, 5e7), now - DAY); assert.equal(snNow(d({ live: { upTo: now - 60 } }), DAY, now - 400 * DAY), now - 60);
  assert.equal(snNow(d(), DAY, now + 900 * DAY), now + 2 * DAY); assert.equal(snNow(d({ recentOk: false }), DAY, now + 30 * DAY), now + 30 * DAY); assert.equal(snNow(null, DAY, now), now);   // newest prices missing: the clock is right and the prices are old
  assert.equal(snDue(T0 + 5, DAY, T0 + 2 * DAY - 1), false); assert.equal(snDue(T0 + 5, DAY, T0 + 2 * DAY), true); assert.equal(snDue(T0 + 5, 3600, T0 + DAY), false); assert.equal(snDue(T0 + 5, 3600, T0 + DAY + 3600), true); }

// ---- in the page: saving, running again, storage full or blocked, old lists ----
{ let store = {}, broken = 0; const c = vm.createContext({ console, setTimeout, clearTimeout, performance, URLSearchParams, $: () => null, document: { querySelector: () => null, querySelectorAll: () => [] }, getTimeframeSeconds: () => DAY,
    localStorage: { getItem: (k) => { if (broken === 2) throw Error('blocked'); return store[k] ?? null; }, setItem: (k, v) => { if (broken) throw Error('full'); store[k] = v; } } });
  for (const f of ['08c-bt-data.js', '08b-backtest-machine.js', '08e-bt-insights.js', '08f-bt-any.js', '08m-bt-since.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), c, { filename: f });
  const rp = vm.runInContext('rp', c), K = 'pulsesignal_bt_saved', list = () => JSON.parse(store[K] || '[]'), clock = (t) => vm.runInContext(`Date.now = () => ${t * 1000}`, c), now = Math.floor(Date.now() / 1000), d0 = now - now % DAY;
  const run = (day, x = {}) => { clock(d0 + day * DAY + 3600); const last = d0 + (day - 1) * DAY, bars = [{ time: last - DAY }, { time: last }]; Object.assign(rp.cfg, { t: D.BT_TOKENS.HEX.token, q: 'pls', tf: '1D', days: 730, strat: 'shield', params: { n: 50 }, end: 0 }, x); rp.data = { bars, recentOk: true }; c.rpSaveRun({ cfg: { tfSec: DAY }, b: { t: x.end > 0 ? [x.end - DAY, x.end] : bars.map((b) => b.time) }, start: 0, i: 1 }, { ret: day, bh: 0, maxDd: 0, unit: 'pls' }); };
  run(0); run(5); run(9); let l = list(); assert.equal(l.length, 1); assert.equal(l[0].first, d0 + 3600); assert.equal(l[0].ret, 9); assert.equal(l[0].at, d0 + 8 * DAY);     // run again twice: the first day stays
  run(10, { days: 365 }); l = list(); assert.equal(l.length, 2); assert.equal(l[0].first, d0 + 10 * DAY + 3600); assert.equal(l[1].first, d0 + 3600);                           // another period: another test
  run(11, { params: { n: 40 }, end: d0 - 200 * DAY }); l = list(); assert.equal(l[0].at, d0 - 200 * DAY); assert.equal(l[0].first, d0 + 11 * DAY + 3600);                      // a shared link that ended long ago: tested today
  store[K] = JSON.stringify([{ k: l[2].k, ret: 1, bh: 2, dd: -3, at: d0 - 30 * DAY, u: 'pls' }]); assert.equal(c.rpSavedLoad().length, 1); run(12); assert.equal(list()[0].first, d0 - 30 * DAY);   // an entry from before this existed
  broken = 1; run(13, { days: 0 }); assert.equal(list().length, 1); run(14); assert.equal(list()[0].first, d0 - 30 * DAY); broken = 2; assert.equal(c.rpSavedLoad().length, 0); run(15); broken = 0;   // full, then blocked: nothing lost, no error
  for (let n = 10; n < 30; n++) run(16, { params: { n } }); assert.equal(list().length, 12); }
console.log('bt-since: ok');
