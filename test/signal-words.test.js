// Signals in plain words: how often a buy was wrong, no "% sure", "too early to tell", and the way to the Backtest Machine.
// Run: node test/signal-words.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const R = require('../js/13a-signal-record.js');
Object.assign(globalThis, { recordSymbols: R.recordSymbols, signalAverage: R.signalAverage, signalVerdict: R.signalVerdict });
const W = require('../js/13e-signal-words.js'), { shieldCompute } = require('../js/13b-trend-shield.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔', name); };

const D = (c) => c.map((close, i) => ({ time: i * 86400, close }));
ok('finished buys are counted, losers and cost included', () => {
  // 2-day average: in at 12, out at 9 (lost); in at 12, out at 20 (won); in at 21 and still in (not finished)
  assert.deepEqual(W.swdTrips(D([10, 12, 9, 12, 30, 20, 21]), 2, 0.006), { buys: 2, lost: 1, from: 0 });
  assert.deepEqual(W.swdTrips(D([10, 12, 12.1, 12]), 2, 0.006), { buys: 1, lost: 1, from: 0 }, 'sold at the same price: the costs make it a loss');
  assert.equal(W.swdTrips(D([5, 6]), 20, 0.006).buys, 0);
});
ok('the same days in and out as the Shield itself (random walk, all four averages)', () => {
  let x = 7; const rnd = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0)) / 4294967296;
  let p = 1; const days = D(Array.from({ length: 700 }, () => (p *= Math.exp((rnd() - 0.5) * 0.12))));
  const r = shieldCompute(days), c = days.map((d) => d.close), up = (i) => i >= r.N - 1 && c[i] > c.slice(i - r.N + 1, i + 1).reduce((a, b) => a + b) / r.N;
  let buys = 0, lost = 0, at = 0; for (let i = 0; i < c.length; i++) { if (up(i) && !at) at = c[i]; if (!up(i) && at) { buys++; if (c[i] * 0.994 * 0.994 < at) lost++; at = 0; } }
  assert.ok(buys > 10); assert.deepEqual([W.swdTrips(days, r.N, 0.006).buys, W.swdTrips(days, r.N, 0.006).lost], [buys, lost]); assert.equal(up(c.length - 1), r.on);
});
ok('a luck test is never written as a chance of being right', () => {
  assert.equal(W.swdLuck(0.97), 'about 3 times in 100'); assert.equal(W.swdLuck(0.992), 'about 8 times in 1,000'); assert.equal(W.swdLuck(0.9999), 'less than 1 time in 1,000');
  for (const f of ['js/10-learning.js', 'js/13-best-trade.js', 'js/18-recommendation.js', 'js/22-how-it-works.js']) assert.doesNotMatch(read(f), /% sure|EDGE \$\{|sure the (edge|profits)/, f);
});
// a public record, 12 days, every token the same
const rec = (ons, closes) => { const days = {}; ons.forEach((on, i) => { const t = Date.parse('2026-12-28') + i * R.recordDay, d = R.recordDate(t); days[d] = {}; for (const s of R.recordSymbols) days[d][s] = { on, close: closes[i], recorded_at: new Date(t + R.recordDay + 12e5).toISOString() }; }); return Object.fromEntries(R.recordSymbols.map((s) => [s, R.signalReturn(days, s, 0.006)])); };
ok('every finished buy in the public record is counted, across the turn of the year', () => {
  const per = rec([true, true, false, false, true, true, false], [10, 10, 11, 12, 10, 9, 8]);
  // reading 1 is bought at close 2 (10) and sold at close 4 (12): won. Reading 5 is bought at 9 and the sell reading of the last day is too late to trade
  assert.deepEqual([per.HEX.buys, per.HEX.lost, per.HEX.to], [1, 0, '2027-01-03']);
  const sold = rec([true, true, false, false], [10, 10, 9, 8]);
  assert.deepEqual([sold.PLS.buys, sold.PLS.lost], [1, 1], 'sold at the last close counts too');
});
ok('a young record says too early to tell, in the record and on the card, and worse than holding is said', () => {
  const per = rec([true, true, false, false, true, true], [10, 10, 9, 8, 9, 10]);
  const s = R.signalSummary('Shield', per, 0.006);
  assert.match(s, /Too early to tell\./); assert.match(s, /6 days recorded so far and 6 finished buys, all of them at a loss/);
  const t = W.swdLiveText(per, true); assert.match(t, /Too early to tell/); assert.match(t, /28 Dec 2026/); assert.match(t, /(worse|better) than holding so far/); assert.match(t, /6 of its 6 finished buys lost money/);
  const hole = { ...per, INC: { ...per.INC, follow: null, hold: null, missing: ['2026-12-30'] } }; assert.match(W.swdLiveText(hole, true), /No result to show.*2026-12-30.*don't guess/s);
  const long = Object.fromEntries(R.recordSymbols.map((x) => [x, { days: 400, buys: 6, lost: 4 }]));
  assert.equal(R.signalVerdict(long, true).early, false); assert.equal(R.signalVerdict({ PLS: { days: 364, buys: 40, lost: 1 } }, true).early, true); assert.equal(R.signalVerdict({ PLS: { days: 900, buys: 29, lost: 1 } }, true).early, true);
});
ok('past buys: nothing is claimed before the history is in, and a loss in tests is said', () => {
  assert.equal(W.swdPastLine([{ sym: 'HEX', trips: null }]), ''); assert.equal(W.swdShieldPast([]), '');
  const rows = [{ sym: 'HEX', trips: { buys: 67, lost: 53 }, track: { rule: -0.62, hold: -0.93, min: -0.74, max: -0.38, starts: 4 } }, { sym: 'PRVX', trips: { buys: 9, lost: 8 }, track: null }];
  assert.match(W.swdPastLine(rows), /61 of 76 buys lost money/); assert.match(W.swdPastLine(rows), /ended with a loss on the one token/); assert.match(W.swdShieldPast(rows), /53 of 67.*−62%.*−93%.*8 of 9.*too new/s);
});
ok('out of everything needs every followed token, each counted once', () => {
  const src = read('js/13-best-trade.js'), a = src.indexOf('const bestAllOff'), f = vm.runInNewContext(src.slice(a, src.indexOf('\n', a)) + ';bestAllOff', { recordSymbols: R.recordSymbols, signalFresh: (r) => !!r });
  const off = { shield_live: false, shield_official: false }, rows = Object.fromEntries(R.recordSymbols.map((s) => [s.toLowerCase(), off]));
  assert.equal(f(rows), true); assert.equal(f({ pls: off, '0xa1': off, plsx: off, '0x95': off }), false, 'two tokens under two names are not "every token"');
  assert.equal(f({ ...rows, inc: { shield_live: false, shield_official: true } }), false, 'not closed below yet');
});
ok('just after midnight UTC yesterday\'s reading is not called late', () => {
  const f = R.signalDue, days = { '2026-12-29': {}, '2026-12-30': {} };
  assert.equal(R.recordEnd(days, Date.parse('2027-01-01T00:10:00Z')), '2026-12-30', 'the record does not call the new day missing'); assert.equal(R.recordEnd(days, Date.parse('2027-01-01T06:00:00Z')), '2026-12-31', 'later in the day it is missing, and said');
  assert.equal(f('2026-12-30', Date.parse('2027-01-01T00:10:00Z')), true); assert.equal(f('2026-12-30', Date.parse('2027-01-01T05:00:00Z')), false);
  assert.equal(f('2026-12-29', Date.parse('2027-01-01T00:10:00Z')), false); assert.equal(f('2026-12-31', Date.parse('2027-01-01T00:40:00Z')), false);
});
ok('the Shield card: UTC days, no preview left over from yesterday, and the saved reading wins over this device\'s', () => {
  const src = read('js/13b-trend-shield.js'), DAY = 86400, today = Date.parse('2027-01-01T00:05:00Z'), y = Date.parse('2026-12-31T00:00:00Z') / 1000;
  const Fake = class extends Date { constructor(...a) { super(...(a.length ? a : [today])); } static now() { return today; } };
  let html = ''; const el = { dataset: { bound: '1' } };
  const ctx = { module: { exports: {} }, Date: Fake, console, localStorage: { getItem: () => null, setItem() {} }, STABLE_TOKENS_SET: new Set(), state: { tokens: [{ address: '0xA', symbol: 'AAA' }] }, $: (id) => (id === 'shield-card' ? el : null),
    liveNow: { rows: {} }, liveAgo: () => '1 min ago', signalFresh: (r) => !!r, tokenLogoHtml: () => '', formatPrice: String, priceAgeOk: () => false, getLivePriceUsd: () => 0, ico: () => '', setHTML: (e, h) => { html = h; }, liveRec: { log: null }, recordEnd: R.recordEnd, BT_TOKENS: { AAA: { token: '0xa' } },
    swdPastLine: () => '', swdLive: () => '', swdTests: (k, l) => `TEST:${l.map((x) => x.sym + x.n)}`, swdShieldPast: () => '' };
  process.env.TZ = 'America/New_York'; vm.createContext(ctx); vm.runInContext(src + ';this.shield=shield;this.renderShield=renderShield', ctx);
  ctx.shield.res['0xa'] = { ready: true, on: true, N: 20, close: 2, line: 1, since: Date.parse('2026-12-26T00:00:00Z') / 1000, day: y };
  ctx.renderShield(); assert.match(html, /since (Dec 26|26 Dec)/, 'the record\'s day in every country'); assert.match(html, /In: holds the token/); assert.match(html, /TEST:AAA20/);
  const lv = { t: today - 20 * 60e3, shield_live: false, shield_official: false, shield_n: 20, line_usd: 1, close_usd: 0.9 };
  ctx.liveNow.rows['0xa'] = lv; ctx.renderShield(); assert.doesNotMatch(html, /today's close/, 'taken before midnight: not today\'s'); assert.match(html, /▲ Uptrend/);
  ctx.liveNow.rows['0xa'] = { ...lv, t: today }; ctx.renderShield(); assert.match(html, /▼ Downtrend/); assert.match(html, /Out: waits in dollars/);
  ctx.liveNow.rows = {}; ctx.shield.res['0xa'].day = y - 3 * DAY; ctx.renderShield(); assert.match(html, /Not up to date: prices up to (Dec 28|28 Dec)/);
});
ok('"Test it" opens the same rule: same token, same average, dollars, daily, no stop', () => {
  assert.match(W.swdTests('shield', [{ low: '0xab', sym: 'HEX', n: 20 }]), /data-swd-test="0xab" data-swd-strat="shield" data-swd-n="20">HEX/); assert.equal(W.swdTests('shield', []), '');
  const src = read('js/08f-bt-any.js'), a = src.indexOf('function openBacktestSignal'), body = src.slice(a, src.indexOf('\n}', a) + 2);
  const rp = { cfg: { t: 'x', stopPct: 10, tpPct: 5, against: 'rsi', from: 1, to: 2, q: 'pls' } }, calls = [];
  const go = vm.runInNewContext(body + ';openBacktestSignal', { rp, RP_STRATS: { shield: { params: { n: 50 } }, tscore: { params: {} } }, btaRegister: (t) => t, openBacktestFor: () => calls.push('for'), openBacktestMachine: (x) => calls.push(x), clearTimeout() {}, rpSaveCfg() {}, rpPause() {}, rpRender() {}, rpLoad: () => calls.push('load'), $: () => null, document: { querySelector: () => null } });
  go('0xAB', 'shield', 20); const { t, strat, q, tf, stopPct, tpPct, from, to, against, params, sizing } = rp.cfg;
  assert.equal(JSON.stringify([t, strat, q, tf, stopPct, tpPct, from, to, against, params, sizing.mode]), JSON.stringify(['0xab', 'shield', 'usd', '1D', 0, 0, 0, 0, '', { n: 20 }, 'all'])); assert.deepEqual(calls, ['wait', 'load']);
  assert.ok(require('../tools/site-split.js').TAPS.includes('openBacktestSignal'), 'the website build waits for the Backtest part');
});
console.log(`signal-words: all ${n} checks passed`);
// the same day and the same answer wherever a signal is shown
assert.match(read('js/25-share-card.js'), /sh\.since \* 1000\)\.toLocaleDateString\('en-GB', \{[^}]*timeZone: 'UTC'/);
assert.match(read('js/26-ui.js'), /const on = lv && shToday\(lv\.t\) && lv\.shield_official != null \? lv\.shield_official/);
// what each of the other cards must say
const tsSrc = read('js/13c-trend-score.js'); assert.match(tsSrc, /gets out while PLS is below it/); assert.match(tsSrc, /tsReplay\(tsc\.days, s, TS_COST, recordEnd\(tsc\.days\)\)/); assert.match(tsSrc, /swdLive\(/); assert.match(tsSrc, /swdTests\('tscore'/);
assert.match(read('js/13d-pair-signal.js'), /We only call one of them cheaper from/);
assert.match(read('js/14b-live-record.js'), /recordEnd\(liveRec\.log\.days\)/); assert.match(read('js/14b-live-record.js'), /renderShield\(\)/);
assert.match(read('js/16-progress.js'), /Did live calls win as often as its tests said/);
