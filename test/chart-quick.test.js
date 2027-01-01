// A 1h, 4h or 1D chart while GeckoTerminal refuses (js/04-history.js). 1 Jan 2027: HEX 1h took 20.5 seconds to show anything, because all
// its hours since 2023 had to come first. Now the last six weeks are drawn first, and must be the very same candles. Run: node test/chart-quick.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const src = fs.readFileSync(`${__dirname}/../js/04-history.js`, 'utf8'), cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return src.slice(i, j); };
const NOW = 1798816000 - (1798816000 % 3600), rows = (f) => Array.from({ length: 1000 }, (_, i) => ({ t: NOW - (1000 - i) * 3600, p01: f(i), vol: 1 }));
const DB = { hexPool: { info: { t0: 'hex', t1: 'pls' }, rows: rows((i) => 200 + i) }, plspool: { info: { t0: 'dai', t1: 'pls' }, rows: rows((i) => 200000 + 100 * i) } }, asked = [];
const ctx = vm.createContext({ hourEndNow: () => NOW, SNAP_WINDOW_SEC: 1000 * 3600, SG_STEP: { '1h': 3600, '4h': 14400 }, sgResolvePair: async (p) => DB[p]?.info || { none: true }, tokenUsdHourly: new Map(), KNOWN_PRIMARY_POOLS: { pls: 'plspool' }, state: { poolPins: {} }, resolveTokenPoolAddress: async () => '', STABLE_TOKENS_SET: new Set(['dai']),
  sgHourlyChunk: async (info, pool, a, b, act, prio) => { asked.push([pool, prio]); return { rows: DB[pool].rows.filter((r) => r.t >= a && r.t < b) }; }, sanitizeOhlcvBars: (x) => x });
vm.runInContext(`${cut('function toUsdRows', '// WPLS USD per hour')}\n${cut('function hourlyCandles', '// One time window [from,to)')}; this.quick = hourlyQuick; this.candles = hourlyCandles;`, ctx);
(async () => {
  const q = await ctx.quick({ low: 'hex', poolAddr: 'hexPool', tf: '1h' }); assert.equal(q.length, 999, 'the first hour may be cut off');
  const last = q.at(-1); assert.ok(Math.abs(last.close - 1199 / 299900) < 1e-12, `HEX in PLS over PLS per DAI: ${last.close}`); assert.ok(Math.abs(last.open - 1198 / 299800) < 1e-12, 'opens where the hour before closed');
  assert.deepEqual(asked.map((x) => x.join()).sort(), ['hexPool,-1', 'plspool,-1'], 'two requests, ahead of the queue');
  const four = await ctx.quick({ low: 'hex', poolAddr: 'hexPool', tf: '4h' }); assert.ok(four.every((b) => b.time % 14400 === 0) && four.length === 249, String(four.length));
  assert.equal((await ctx.quick({ low: 'zzz', poolAddr: 'hexPool', tf: '1h' })).length, 0, 'not this pool\'s token: nothing'); assert.equal((await ctx.quick({ low: 'hex', poolAddr: 'none', tf: '1h' })).length, 0);
  assert.match(src, /if \(h\.paint && !poolHourly\.get\(h\.poolAddr\)\?\.rows\) hourlyQuick\(h\)\.then\(\(bars\) => \{ if \(h\.paint && !h\.bars\.length/, 'only into an empty chart');
  console.log('chart-quick: the last six weeks first, from two requests, same candles');
})().catch((e) => { console.error(e); process.exit(1); });
