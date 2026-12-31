// First look at a wallet: pages of trades side by side without a hole, and only the PLS prices its own trades need, equal to the full history's.
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs');
const src = fs.readFileSync(__dirname + '/../js/12-wallet.js', 'utf8'), cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
const PLS = '0x' + 'a'.repeat(40), DAI = '0x' + 'd'.repeat(40), TOK = '0x' + 'e'.repeat(40), H = 3600, T0 = 1700000 * H, asked = [];
let answer = () => ({ error: 'none' }), full = 0, drawn = 0;
const ctx = vm.createContext({ PLS_NATIVE: PLS, STABLE_TOKENS_SET: new Set([DAI]), KNOWN_PRIMARY_POOLS: { [PLS]: '0xpool' }, sgUrls: () => ['v1', 'v2'], sgState: { bad: new Set() },
  sgResolvePair: async () => ({ t0: PLS, t1: DAI, url: 'v1' }), sgQuery: async (url, q, a, ms, np, prio) => { asked.push({ url, q, prio }); return answer(url, q); }, wplsUsdAt: () => full,
  cleanLabel: (x) => x, checkOldTrades: async () => {}, loadAwayTrades() {}, wallet: { revision: 1, loading: true, subLoadedAt: 0, trades: [] }, mergeAllTrades() { ctx.wallet.trades = ctx.wallet.subTrades; }, renderWalletModal() { drawn++; } });
vm.runInContext(cut('async function loadWalletSwaps', '// Average-cost P&L') + cut('const plsHours', 'const walletValued'), ctx);
const leg = (n, time = T0 + 10) => ({ id: 'x' + n, timestamp: String(time), amountUSD: '999', amount0In: '100', amount0Out: '0', amount1In: '0', amount1Out: '5', transaction: { id: 'tx' + n }, pair: { id: 'p', token0: { id: PLS, symbol: 'WPLS' }, token1: { id: TOK, symbol: 'T' } } });
const skipOf = (q) => Number(/skip: (\d+)/.exec(q)[1]);
(async () => {
  const have = { v1: 1700, v2: 30 };
  answer = (url, q) => ({ data: { swaps: Array.from({ length: Math.max(0, Math.min(500, have[url] - skipOf(q))) }, (_, i) => leg(url + (skipOf(q) + i))) } });
  const legs = await ctx.loadWalletSwaps('0xw', 0);
  assert.equal(legs.length, 1730); assert.equal(new Set(legs.map((l) => l.id)).size, 1730);
  assert.equal(asked.filter((x) => x.url === 'v2').length, 2, 'a small wallet: no further pages'); assert.ok(asked.every((x) => x.prio === 0));
  // the page in the middle fails: what comes after it isn't added, so there is no hole
  answer = (url, q) => skipOf(q) === 1000 && url === 'v1' ? { error: 'timeout' } : { data: { swaps: Array.from({ length: Math.max(0, Math.min(500, have[url] - skipOf(q))) }, (_, i) => leg(url + (skipOf(q) + i))) } };
  assert.equal((await ctx.loadWalletSwaps('0xw')).length, 1030);
  answer = () => ({ error: 'timeout' }); await assert.rejects(ctx.loadWalletSwaps('0xw'), /not reachable/);

  // prices: the hour itself, or the one before it when that hour had no trades; never a guess
  answer = (url, q) => ({ data: { p: [{ hourStartUnix: String(T0), reserve0: '1000', reserve1: '5' }, { hourStartUnix: String(T0 + 4 * H), reserve0: '1000', reserve1: '7' }].filter((x) => q.includes(x.hourStartUnix)) } });
  await ctx.loadPlsHours([T0 + 10, T0 + 5 * H + 1, T0 + 9 * H]);
  assert.equal(ctx.plsHourAt(T0 + 3599), 0.005); assert.equal(ctx.plsHourAt(T0 + 5 * H + 1), 0.007); assert.equal(ctx.plsHourAt(T0 + 9 * H), 0); assert.equal(ctx.plsHourAt(T0 + 20 * H), 0, 'never asked');
  full = 0.006; assert.equal(ctx.plsHourAt(T0 + 10), 0.006, 'the full history comes first'); full = 0;

  // shown early, valued at that hour's price; not when a price is missing, and not over another wallet
  const early = (time, rev = 1) => { Object.assign(ctx.wallet, { subLoadedAt: 0, trades: [] }); drawn = 0; return ctx.walletEarly([leg(1, time)], Promise.resolve({ b: 1 }), rev); };
  await early(T0 + 10); assert.equal(drawn, 1); assert.equal(ctx.wallet.trades[0].usd, 0.5); assert.ok(ctx.wallet.subLoadedAt > 0);
  await early(T0 + 9 * H); assert.equal(drawn, 0); assert.equal(ctx.wallet.subLoadedAt, 0);
  await early(T0 + 10, 2); assert.equal(drawn, 0);
  console.log('wallet-speed: all checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
