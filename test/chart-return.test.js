// Quickly to another token and back: the candles asked for the first time must reach the chart. 1 Jan 2027: INC, HEX, PLSX, INC tapped within
// half a second left "Loading candles…" on screen for over 35 seconds, with INC's 1,000 candles already in memory. Run: node test/chart-return.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const src = fs.readFileSync(`${__dirname}/../js/04-history.js`, 'utf8'), a = src.indexOf('const histJobs = [];'), b = src.indexOf('function resetHistory', a); assert.ok(a > 0 && b > a);
let release, told = 0, asked = 0; const store = {};
const ctx = vm.createContext({ sleep: (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 5))), ensureHist: (low, tf) => store[`${low}_${tf}`] ||= { low, tf, bars: [], failStreak: 0 }, PLS_NATIVE: '0xp', wplsHourlyRows: null, chartShort: true, Date, Math, Infinity, Promise,
  initHist: (h) => new Promise((r) => { asked++; release = () => { h.bars = Array.from({ length: 1000 }, (_, i) => ({ time: i })); h.initDone = true; r('ok'); }; }), olderPage: async () => 'end', notifyHist: () => { told++; }, schedulePersist() {}, persistNow() {} });
vm.runInContext(`${src.slice(a, b)}; this.add = addHistJob;`, ctx);
(async () => {
  let token = 1; const job = (n) => ({ tag: 'chart', tLow: '0xinc', qLow: '0xp', tf: '4h', needQ: false, target: 1000, active: () => token === n });
  ctx.add(job(1)); await new Promise((r) => setTimeout(r, 30)); assert.equal(asked, 1);
  token = 2; const again = ctx.add(job(2)); await new Promise((r) => setTimeout(r, 20));
  release(); assert.equal(await again.promise, 'done'); await new Promise((r) => setTimeout(r, 30));
  assert.equal(asked, 1, 'not asked twice'); assert.ok(told >= 1, 'the chart was never told its candles are here');
  console.log('chart-return: candles asked for before you came back reach the chart');
})().catch((e) => { console.error(e); process.exit(1); });
