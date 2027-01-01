// Fresh prices and honest 24h changes (js/02-helpers.js): quoteFresh, priceAgeOk, pairChange24h, displayChange24h.
// Run: node test/price-fresh.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../js/02-helpers.js'), 'utf8');
const part = src.slice(src.indexOf('const PRICE_FRESH_MS'), src.indexOf('function getPairSpotPrice'));
const PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', PLSX = '0x95b303987a60c71504d99aa1b13b4da07b0790ab', USDC = '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07';
const market = {};
const ctx = vm.createContext({ ...require('../js/02c-pool-liquidity.js'), dexName: (x) => x, USDC_NATIVE: USDC, Date, isFinite, Number, String, getMarketData: (a) => market[a], getQuoteDisplaySymbol: (a) => ({ [PLS]: 'PLS', [PLSX]: 'PLSX', [USDC]: 'USDC' })[a] || '?' });
vm.runInContext(part + '\nthis.f = { quoteFresh, priceAgeOk, pairChange24h, displayChange24h };', ctx);
const { quoteFresh, priceAgeOk, pairChange24h, displayChange24h } = ctx.f;
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
ok('prices in the millions and billions fit the chart\'s scale; the rest read as before', () => {
  const f = new Function(src.slice(src.indexOf('function formatPrice('), src.indexOf('function formatCompactUsd(')) + 'return formatPrice;')();
  assert.deepEqual([9723456789, 25872549.02, 999999.5, 1234.5, 1.0022, 0.00000511, 0].map(f), ['9.7235B', '25.8725M', '999,999.5', '1,234.5', '1.0022', '0.000005110', '--']);
});
const now = Date.now();
ok('a price fetched a minute ago is fresh', () => assert.equal(quoteFresh({ updatedAt: now - 60000 }, now), true));
ok('a price older than 3 minutes is not', () => assert.equal(quoteFresh({ updatedAt: now - 181000 }, now), false));
ok('a failed refresh is not fresh, however recent', () => assert.equal(quoteFresh({ updatedAt: now, refreshFailed: true }, now), false));
ok('no data: not fresh, except USDC (counted as $1)', () => { assert.equal(priceAgeOk(PLSX), false); assert.equal(priceAgeOk(USDC), true); });
ok('pair change: PLSX +4.48% while PLS +5.44% is about −0.91% vs PLS', () => assert.ok(Math.abs(pairChange24h(4.48, 5.44) - (-0.9105)) < 0.001));
ok('pair change: nonsense quote change gives nothing', () => assert.equal(pairChange24h(3, -100), null));
market[PLSX] = { change24h: 4.48, updatedAt: now }; market[PLS] = { change24h: 5.44, updatedAt: now };
ok('PLSX shown in PLS: the pair change, labelled PLS', () => { const d = displayChange24h(PLSX, PLS, false); assert.equal(d.basis, 'PLS'); assert.ok(d.pct < 0); });
ok('PLSX shown in dollars: the dollar change', () => assert.deepEqual({ ...displayChange24h(PLSX, PLS, true) }, { pct: 4.48, basis: 'USD' }));
ok('the pay-with token itself: its dollar change', () => assert.equal(displayChange24h(PLS, PLS, false).basis, 'USD'));
ok('quote change unknown: falls back to dollars, labelled USD', () => { delete market[PLS]; assert.equal(displayChange24h(PLSX, PLS, false).basis, 'USD'); });
console.log(`price-fresh: all ${n} checks passed`);

market[PLS] = {change24h:null,updatedAt:now};
assert.equal(displayChange24h(PLSX,PLS,false).basis,'USD');
market[PLS].change24h=0;
assert.equal(displayChange24h(PLSX,PLS,false).basis,'PLS');
market[PLS].refreshFailed=true;
assert.equal(displayChange24h(PLSX,PLS,false).basis,'USD');
market[PLSX].change24h=null;
assert.equal(displayChange24h(PLSX,PLS,true),null);
const feed = fs.readFileSync('js/03-market-data.js','utf8');
vm.runInContext(feed.slice(feed.indexOf('const MAIN_TIMES'),feed.indexOf('async function fetchDexPairsForToken')),ctx);
const base = {chainId:'pulsechain',baseToken:{address:PLSX},quoteToken:{address:PLS},priceUsd:1,priceNative:2,priceChange:{h24:'0'}};
assert.equal(ctx.pickDexStats(PLSX,[base]).market.change24h,0);
assert.equal(ctx.pickDexStats(PLS,[base]).market.change24h,null);
for (const value of [undefined,null,'',' ',false,'bad',Infinity,-101]) assert.equal(ctx.marketChange(value),null);
const pool = {relationships:{base_token:{data:{id:'pulsechain_'+PLSX}}},attributes:{price_change_percentage:{h24:'-3.7'}}};
assert.equal(ctx.geckoTokenChange(PLSX,pool),-3.7);
assert.equal(ctx.geckoTokenChange(PLS,pool),null);
console.log('24h source, missing and stale changes passed');
