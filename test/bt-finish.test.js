// Playing a test and finishing it (js/08b, js/08e): about ten seconds to watch, calm while it runs, one clear next step,
// the same finish for a win and a loss, and keys that only move what you can see. Run: node test/bt-finish.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const keys = [], els = {}, el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', dataset: {}, style: {}, classList: { c: new Set(), add(x) { this.c.add(x); }, remove(x) { this.c.delete(x); }, toggle() {}, contains(x) { return this.c.has(x); } } });
let calm = false, clicked = '';
const c = vm.createContext({ console, setTimeout: () => 0, clearTimeout() {}, performance: { now: () => c.NOW }, NOW: 1000, URLSearchParams, cancelAnimationFrame() {}, $: (id) => (['rp-modal', 'rp-swapcard'].includes(id) ? el(id) : null), matchMedia: () => ({ matches: calm }), window: { innerWidth: 390, innerHeight: 844, addEventListener() {} },
  document: { querySelector: () => null, querySelectorAll: () => [], body: el('body'), addEventListener: (t, f) => { if (t === 'keydown') keys.push(f); } }, localStorage: { getItem: () => null, setItem() {} }, getTimeframeSeconds: (tf) => ({ '1h': 3600, '4h': 14400, '1D': 86400 })[tf],
  bindGuideLink() {}, getLivePriceUsd: () => 0, PLS_NATIVE: 'x', contractChecks: {}, tokWarnText: () => '', mainElsewhere: () => '', tokenLogo: () => '', esc: String });
for (const f of fs.readdirSync(path.join(__dirname, '../js')).filter((x) => /^08[b-n].*\.js$/.test(x))) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), c, { filename: f });
const run = (code) => vm.runInContext(code, c), rp = run('rp');

// speed: the usual test plays in about ten seconds, a speed saved by an older version still means the same
const S = run('RP_SPEEDS'), secs = 730 / S[rp.speed]; assert.ok(secs > 6 && secs < 12, `${secs} s`);
assert.deepEqual([...S].slice(0, 7), [1, 3, 10, 40, 150, 600, 2500]);
const quick = run('typeof rpTestSpeed === "undefined" ? null : rpTestSpeed'); rp.speed = 1; assert.equal(S[quick()], 80); rp.speed = 2; assert.equal(S[quick()], 10); rp.speed = 6; assert.equal(S[quick()], 2500);

// what counts as a trade worth marking: in, and all the way out. A resize isn't.
const sell = (share, pct = 0) => ({ split: true, side: 'sell', share, pct, i: 1 }), buy = (share) => ({ split: true, side: 'buy', share, i: 1 }), ev = [buy(0.1), buy(0.3), sell(0.2), sell(0, -3), buy(0.1)], s0 = { events: ev };
assert.deepEqual(ev.map((e) => c.rpEventBig(s0, e)), [true, false, false, true, true]);
assert.equal(c.rpEventBig({ events: [] }, { side: 'sell', adj: true }), false); assert.equal(c.rpEventBig({ events: [] }, { side: 'sell' }), true);

// the edge of the chart: nothing for a resize, nothing at high speed, at most two a second, nothing if less movement was asked for
let next = []; c.rpStepBoth = (s) => { const e = next.shift(); if (e) s.events.push(e); }; c.rpUpdate = c.rpChime = () => {}; let cards = 0; c.rpSwapToast = () => { cards++; }; c.rpHideToast = () => {};
const fresh = () => { rp.sim = { events: [], trades: [], S: {}, cfg: { unit: 'pls' }, b: { t: [0, 86400], l: [1, 1], o: [1, 1], c: [1, 1] }, start: 0, i: 1 }; rp.sym = 'HEX'; rp.flash = null; rp.playing = true; rp.speed = 2; cards = 0; }, go = (e) => { next = [{ px: 1, fee: 0, slip: 0, impact: 0, qty: 1, qtyIn: 1, qtyOut: 1, ...e }]; rp.fx = []; c.rpAdvance(1); return rp.flash; };
fresh(); const f1 = go(buy(0.1)); assert.ok(f1); assert.equal(cards, 1); c.NOW += 2000; assert.equal(go(sell(0.05)), f1); assert.equal(cards, 1); const f2 = go(sell(0, -3)); assert.notEqual(f2, f1); assert.equal(f2.col, '255,46,110');
c.NOW += 100; assert.equal(go(buy(0.1)), f2); c.NOW += 600; go(sell(0, 2)); assert.equal(rp.flash.col, '0,245,155');
fresh(); rp.speed = 7; go(buy(0.1)); assert.equal(rp.flash, null); assert.equal(cards, 0); fresh(); calm = true; go(buy(0.1)); assert.equal(rp.flash, null); assert.equal(cards, 1); calm = false;
fresh(); rp.playing = false; go(buy(0.1)); go(buy(0.2)); assert.equal(cards, 2);                       // one step at a time: every swap is shown

// places: 1st, 2nd, 3rd; results that read the same share one
const P = (...v) => [...c.rpPlaces(v)];
assert.deepEqual(P(-12, 4, 0), ['3rd', '1st', '2nd']); assert.deepEqual(P(5, 5.01, 0), ['Joint 1st', 'Joint 1st', '3rd']); assert.deepEqual(P(0, 0, 0), ['Joint 1st', 'Joint 1st', 'Joint 1st']); assert.deepEqual(P(-50, -20), ['2nd', '1st']);

// the result itself: answer, then one red button, then sharing, and the same finish line for both
const st = (ret, bh) => ({ trades: 3, open: false, unit: 'pls', startBal: 1e8, value: 1e8 * (1 + ret / 100), bhValue: 1e8 * (1 + bh / 100), ret, bh, maxDd: -9, bhDd: -20, winRate: 50, exposure: 40, fees: 1, slip: 1, avgWin: 1, avgLoss: -1 });
for (const f of ['rpMoreNumbers', 'rpSwapTotals', 'rpBestWorst', 'rpRiskHtml', 'rpTrustHtml', 'rpMonthsHtml', 'rpdEndHtml', 'rpUnusedLimits', 'rpLateLine', 'rpOthersFit', 'rpJump', 'rpFit', 'rpMineHtml', 'rpRoundsHtml']) c[f] = () => (f === 'rpMoreNumbers' ? {} : f === 'rpSwapTotals' ? { n: 3, vol: 1 } : f === 'rpBestWorst' || f === 'rpJump' || f === 'rpFit' || f === 'rpOthersFit' ? null : '');
rp.second = null; rp.sym = 'HEX'; const sim = (strat) => { rp.cfg.strat = strat; return { S: run('RP_STRATS')[strat], cfg: { strat, unit: 'pls' }, b: { c: [1] }, start: 0, i: 0 }; };
const top = (h) => h.slice(0, h.indexOf('id="rp-since"')), reds = (h) => (top(h).match(/class="wm-pri[^"]*"/g) || []).length;
const lose = c.rpEndHtml(sim('ema'), st(-12, 4)), win = c.rpEndHtml(sim('ema'), st(12, 4));
for (const h of [lose, win]) { assert.equal(reds(h), 1); assert.equal((h.match(/class="rp-flag"/g) || []).length, 1); assert.ok(h.indexOf('rp-vs') < h.indexOf('rp-go') && h.indexOf('rp-go') < h.indexOf('data-rpa="share"')); }
assert.match(lose, /data-rpa="compare" class="wm-pri rp-go"/); assert.match(win, /data-rpa="to-trade" class="wm-pri rp-go"/); assert.match(lose, /<u>3rd<\/u>.*<u>1st<\/u>.*<u>2nd<\/u>/s);
assert.ok(!c.rpEndHtml(sim('manual'), st(1, 2)).includes('rp-go'));                                     // practice: its own New round button is right below
assert.ok(!c.rpEndHtml(sim('ema'), { ...st(0, 4), trades: 0 }).includes('<u>'));                         // it never traded: no place to give

// keys: Space works the button it is on, moves nothing under Test my trade; Escape closes the open part first
c.bindBacktestMachine(); let plays = 0, shut = 0, part = 0; c.rpPlay = () => { plays++; }; c.rpPause = () => {}; c.closeBacktestMachine = () => { shut++; }; c.rpOpen = () => true; c.winPart = () => (part ? () => { part = 0; } : null); rp.playing = false; rp.mt = null;
const key = (k, on = '') => { let stopped = false; keys.forEach((f) => f({ key: k, isTrusted: true, preventDefault() { stopped = true; }, target: { tagName: on || 'BODY', closest: (q) => (on === 'LI' ? (q.includes('li[') ? { click() { clicked = 'row'; } } : null) : on && q.split(',').includes(on.toLowerCase()) ? {} : null) } })); return stopped; };
assert.equal(key(' ', 'BUTTON'), false); assert.equal(key(' ', 'SUMMARY'), false); assert.equal(plays, 0); assert.equal(key(' '), true); assert.equal(plays, 1);
key('Enter', 'LI'); assert.equal(clicked, 'row'); rp.mt = {}; assert.equal(key(' '), false); assert.equal(plays, 1); rp.mt = null;
part = 1; key('Escape'); assert.equal(shut, 0); assert.equal(part, 0); key('Escape'); assert.equal(shut, 1);
console.log('bt-finish: all checks passed');
