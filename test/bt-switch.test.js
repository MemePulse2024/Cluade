// Changing the token or settings while something is still loading (js/08b, js/08f). Run: node test/bt-switch.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), SLOW = '0x' + '7'.repeat(40), NOW = Math.floor(Date.now() / 1000);
const c = vm.createContext({ console, setTimeout, clearTimeout, performance, URLSearchParams, cancelAnimationFrame() {}, $: () => null, document: { querySelector: () => null, querySelectorAll: () => [] }, localStorage: { getItem: () => null, setItem() {} },
  sleep: wait, getTimeframeSeconds: (tf) => ({ '15m': 900, '1h': 3600, '4h': 14400, '1D': 86400 })[tf], getLivePriceUsd: () => 0, PLS_NATIVE: 'x', contractChecks: {}, tokWarnText: () => '', mainElsewhere: () => '' });
for (const f of ['08c-bt-data.js', '08b-backtest-machine.js', '08e-bt-insights.js', '08f-bt-any.js', '08h-bt-other-dex.js', '08g-bt-finder.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), c, { filename: f });
const run = (code) => vm.runInContext(code, c), rp = run('rp'), T = run('BT_TOKENS');
(async () => {
  // how much history is enough to start with
  const days = (x) => c.rpFirstDays({ strat: 'tscore', params: {}, tf: '1D', days: 730, end: 0, against: '', ...x }, NOW);
  assert.equal(days({}), 95); assert.equal(days({ days: 0 }), 95); assert.equal(days({ strat: 'manual' }), 0); assert.equal(days({ end: 'random' }), 0);
  assert.equal(days({ strat: 'shield', params: { n: 200 } }), 265); assert.equal(days({ strat: 'ema', params: { fast: 9, slow: 21 }, tf: '4h', days: 0 }), 15); assert.equal(days({ strat: 'ema', tf: '1h', days: 30 }), 34);   // a short period: all of it
  assert.equal(days({ against: 'shield' }), 115); assert.ok(days({ end: NOW - 100 * 86400, days: 90, strat: 'ema', tf: '4h' }) > 190);           // a round that ended long ago is reached

  // a load that took too long never writes over the newer test: not its second strategy, its random end, or its own result
  const bars = (t) => Array.from({ length: 9 }, (_, i) => ({ time: NOW + i * 86400, open: 1, close: 1, t })), mk = {}, times = { HEX: 60, PLSX: 5 };
  c.rpPrepare = async (sym, k, strat) => { await wait(times[sym]); if (k.end === 'random') k.end = NOW - (sym === 'HEX' ? 1 : 2) * 86400; const b = mk[sym] = mk[sym] || bars(sym); return { sim: { bars: b, b: { t: b.map((x) => x.time) }, start: 2, i: 1, S: {}, cfg: { unit: 'pls', startBal: 1 }, strat }, d: { bars: b }, unit: 'pls', startBal: 1, want: 5 }; };
  Object.assign(rp.cfg, { t: T.HEX.token, strat: 'shield', params: { n: 50 }, against: 'ema', end: 'random' }); const slow = c.rpLoad(); await wait(5);
  Object.assign(rp.cfg, { t: T.PLSX.token, against: '' }); await c.rpLoad(); assert.equal(rp.sim.bars, mk.PLSX); assert.equal(rp.cfg.end, NOW - 2 * 86400); assert.equal(rp.second, null);
  await slow; assert.equal(rp.sim.bars, mk.PLSX); assert.equal(rp.second, null); assert.equal(rp.cfg.end, NOW - 2 * 86400); assert.equal(rp.sym, 'PLSX');

  // a token still being looked up when something else is opened: it neither takes over nor changes the trade size
  c.btaPool = async () => { await wait(40); return { pool: '0x1', born: 1e9, sym: 'SLOW', pls: 1e6 }; }; Object.assign(rp.cfg, { end: 0 }); rp.cfg.size.pls = 1e8;
  const pick = c.btaPick(SLOW); await wait(5); rp.cfg.t = T.PLSX.token; await c.rpLoad(); await pick; await wait(20); clearTimeout(rp.autoT); assert.equal(rp.cfg.t, T.PLSX.token); assert.equal(rp.cfg.size.pls, 1e8); assert.equal(rp.sim.bars, mk.PLSX); const shown = rp.sim;
  await c.btaPick(SLOW); clearTimeout(rp.autoT); assert.equal(rp.cfg.t, SLOW); assert.equal(rp.cfg.size.pls, 1e5);   // left alone, it's chosen, with a size that fits its pool

  // the older part arrives: a test nobody has started takes it, one that has started is never touched
  for (const started of [false, true]) {
    let done; const part = { until: () => new Promise((r) => { done = r; }) }, d = { bars: [], short: part }; rp.job++; rp.data = d; const was = rp.sim = { ...shown, bars: bars('part'), start: 2, i: started ? 4 : 1 }; rp.again = false; rp.cfg.t = T.PLSX.token;
    c.rpOlderWatch(d); assert.match(c.rpOlderHtml(), /still loading/); done(); await wait(30);
    if (started) { assert.equal(rp.sim, was); assert.match(c.rpOlderHtml(), /The older prices are in.*data-rpa="older"/s); } else { assert.equal(rp.sim.bars, mk.PLSX); assert.equal(c.rpOlderHtml(), ''); }
  }
  console.log('bt-switch: late answers, first part and older part OK');
})().catch((e) => { console.error(e); process.exit(1); });
