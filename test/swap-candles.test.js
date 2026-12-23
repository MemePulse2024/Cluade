// Candles built from PulseX swaps when GeckoTerminal is busy (js/04-history.js). Run: node test/swap-candles.test.js
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../js/04-history.js'), 'utf8');
const from = src.indexOf('async function sgFetchWindow'), to = src.indexOf('// Source plan (Auto):'); assert.ok(from > 0 && to > from);
const NOW = 1800000000, calls = [];
let swaps = [], failAt = null;
const ctx = {
  Date: { now: () => NOW * 1000 }, SG_STEP: { '15m': 900 }, sgState: { fails: 3 }, deep15Has: () => false, sgNoteFail: () => {}, sleep: async () => {}, sanitizeOhlcvBars: (b) => b,
  sgResolvePair: async () => ({ url: 'u', t0: 'a', t1: 'b', created: 0 }),
  sgQuery: async (url, q, active, ms, noPace, prio) => {
    const lt = +/timestamp_lt: (\d+)/.exec(q)[1], gte = +/timestamp_gte: (\d+)/.exec(q)[1]; calls.push({ lt, gte, prio });
    if (failAt && failAt >= gte && failAt < lt) return { error: 'busy' };
    return { data: { swaps: swaps.filter((s) => s.timestamp < lt && s.timestamp >= gte).sort((x, y) => y.timestamp - x.timestamp).slice(0, 1000) } };
  },
};
vm.createContext(ctx); vm.runInContext(src.slice(from, to), ctx);
const swap = (t, px, usd = 10) => ({ id: 'x' + t + '-0', timestamp: t, amountUSD: String(usd), amount0In: String(usd / px), amount0Out: '0', amount1In: '0', amount1Out: '1' });
const h = { low: 'a', poolAddr: 'p', tf: '15m' }, page = (before, prio) => { calls.length = 0; return ctx.fetchSubgraphPage(h, before, null, prio); };
(async () => {
  // a trade every 5 minutes for 8 days: the newest page is 600 candles, from 6 parts that meet without gaps or overlap
  for (let i = 0; i < 2300; i++) swaps.push(swap(NOW - i * 300, 1 + i / 10000));
  let r = await page(null, 0);
  assert.equal(r.bars.length, 600); assert.equal(calls.length, 6); assert.equal(ctx.sgState.fails, 0);
  assert.ok(r.bars.every((b, i) => !i || b.time - r.bars[i - 1].time === 900)); assert.ok(calls.every((c) => (c.lt - c.gte) % 900 === 0 && c.gte % 900 === 0));
  assert.ok(calls.every((c, i) => !i || c.lt === calls[i - 1].gte));
  // the chart on screen goes ahead of background work; other tokens and older pages keep their place
  assert.ok(calls.every((c) => c.prio === -1)); await page(null, 1.5); assert.ok(calls.every((c) => c.prio === 1.5)); await page(NOW - 90000, 0); assert.ok(calls.every((c) => c.prio === 0));
  // one part failing fails the page, so a chart never shows with a hole in it
  failAt = NOW - 3 * 90000; assert.equal(await page(null, 0), null); failAt = null;
  // a quiet token: one day with only dust doesn't throw the rest away, but nothing usable at all still does
  swaps = [swap(NOW - 100, 1, 0.001), swap(NOW - 2 * 90000, 2), swap(NOW - 4 * 90000, 3)];
  r = await page(null, 0); assert.deepEqual(Array.from(r.bars, (b) => b.close), [3, 2]);
  swaps = [swap(NOW - 100, 1, 0.001)]; assert.equal(await page(null, 0), null);
  swaps = []; assert.equal((await page(null, 0)).bars.length, 0);
  console.log('swap-candles: parts join up, priority, failures and quiet tokens OK');
})().catch((e) => { console.error(e); process.exit(1); });
