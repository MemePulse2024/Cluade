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
  assert.ok(calls.every((c, i) => c.prio === -1 + i / 1000)); await page(null, 1.5); assert.ok(calls.every((c) => c.prio === 1.5)); await page(NOW - 90000, 0); assert.ok(calls.every((c) => c.prio === 0));
  // a busy token (24,000 trades a day): short parts side by side, the same 600 candles, drawn from the newest backwards with no holes
  const quiet = swaps, whole = JSON.stringify((await page(null, 0)).bars), seen = [], hb = { ...h, tx24: 24000, paint: (b) => seen.push(b) };
  calls.length = 0; r = await ctx.fetchSubgraphPage(hb, null, null, 0); assert.equal(calls.length, 60); assert.equal(JSON.stringify(r.bars), whole);
  assert.ok(calls.every((c, i) => !i || c.lt === calls[i - 1].gte)); assert.equal(calls[0].lt - calls.at(-1).gte, 600 * 900);
  assert.ok(seen.length > 5 && seen.every((b, i) => b.at(-1).time === r.bars.at(-1).time && b.length >= 20 && b.length < 600 && (!i || b.length > seen[i - 1].length) && b.every((x, j) => !j || x.time - b[j - 1].time === 900)));
  for (const tx of [5000, 9000]) { calls.length = 0; r = await ctx.fetchSubgraphPage({ ...h, tx24: tx }, null, null, 0); assert.equal(JSON.stringify(r.bars), whole, tx + ' a day: same candles'); assert.ok(calls.length > 6 && calls.every((c) => (c.lt - c.gte) % 900 === 0)); }
  failAt = NOW - 90000; seen.length = 0; assert.equal(await ctx.fetchSubgraphPage(hb, null, null, 0), null); assert.ok(seen.every((b) => b[0].time > failAt), 'nothing drawn past a missing part'); failAt = null; swaps = quiet;
  // one part failing fails the page, so a chart never shows with a hole in it
  failAt = NOW - 3 * 90000; assert.equal(await page(null, 0), null); failAt = null;
  // a quiet token: one day with only dust doesn't throw the rest away, but nothing usable at all still does
  swaps = [swap(NOW - 100, 1, 0.001), swap(NOW - 2 * 90000, 2), swap(NOW - 4 * 90000, 3)];
  r = await page(null, 0); assert.deepEqual(Array.from(r.bars, (b) => b.close), [3, 2]);
  swaps = [swap(NOW - 100, 1, 0.001)]; assert.equal(await page(null, 0), null);
  // a real flash loan in the HEX/PLS pool (26 Dec, tx 0xf6b72825…): HEX in and HEX out, no PLS. Its "price" was half the real one.
  swaps = [swap(NOW - 100, 0.0012484), { id: '0xf6b7-0', timestamp: NOW - 90, amountUSD: '5.735338788574172', amount0In: '4594.16174535', amount0Out: '4580.3792601', amount1In: '0', amount1Out: '0' }];
  r = await page(null, 0); assert.equal(r.bars.length, 1); assert.ok(r.bars[0].low > 0.00124 && r.bars[0].high < 0.00125, 'a flash loan is not a price');
  swaps = []; assert.equal((await page(null, 0)).bars.length, 0);
  // candles kept from an hour ago: only the trades since then are asked for (600 candles of HEX every visit were 0.9 MB), and the chart ends up the same
  swaps = quiet; const full = (await page(null, 0)).bars, kept = full.slice(0, -4).map((b) => ({ ...b })), cutOff = kept.at(-1), asked = calls.reduce((n, c) => n + c.lt - c.gte, 0);
  kept[kept.length - 1] = { ...cutOff, close: 9, high: 9 };                         // the newest one wasn't finished when it was kept
  calls.length = 0; r = await ctx.fetchSubgraphPage({ ...h, bars: kept }, null, null, 0);
  const top = calls.reduce((n, c) => n + c.lt - c.gte, 0); assert.ok(top <= asked / 40, `asked for ${top / 900} candles, of ${asked / 900}`);
  const by = new Map(kept.map((b) => [b.time, b])); for (const b of r.bars) by.set(b.time, b);
  assert.equal(JSON.stringify([...by.values()]), JSON.stringify(full)); assert.ok(r.from <= cutOff.time, 'it says how far back it looked, so nothing older is asked for');
  swaps = [swap(NOW - 100, 1, 0.001)]; r = await ctx.fetchSubgraphPage({ ...h, bars: kept }, null, null, 0); assert.equal(r.bars.length, 0, 'only dust since then: no new candle, and not a failure');
  console.log('swap-candles: parts join up, priority, failures and quiet tokens OK');
})().catch((e) => { console.error(e); process.exit(1); });
