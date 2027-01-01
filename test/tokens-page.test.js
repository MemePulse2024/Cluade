// The Tokens page, 1 Jan 2027: names, lists, search and your own tokens. Each case went wrong before its fix. Run: node test/tokens-page.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const src = (n) => fs.readFileSync(`${__dirname}/../js/${n}`, 'utf8');
const cut = (s, from, to) => { const a = s.indexOf(from), b = s.indexOf(to, a); assert.ok(a >= 0 && b > a, `marker: ${from}`); return s.slice(a, b); };
const HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', PDAI = '0x6b175474e89094c44da98b954eedeac495271d0f', USDC = '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', T = '0x' + '1'.repeat(40), WPLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27';

// ---- names: two busy tokens whose whole name is one circled sign were both listed as "Token" ----
const helpers = src('02-helpers.js'), names = new Function(`${helpers.match(/^const cleanLabel = .*$/m)[0]}\n${(helpers.match(/^const tokenCall = .*$/m) || ['const tokenCall = () => "";'])[0]}\nreturn { cleanLabel, tokenCall };`)();
assert.equal(names.cleanLabel('F㉾D'), 'F㉾D'); assert.equal(names.cleanLabel('㈞'), '㈞');
assert.equal(names.cleanLabel('<img src=x>"&\''), 'img srcx', 'nothing that could be read as code gets through');
assert.equal(names.tokenCall('🚀', 'Rocket Coin', T), 'Rocket Coin'); assert.equal(names.tokenCall('🚀', '', T), '0x1111…'); assert.equal(names.tokenCall('HEX', 'x', T), 'HEX');
assert.ok(/tokenCall\(info\.symbol, info\.name, low\)/.test(src('07c-token-link.js')), 'adding such a token uses it: it was saved as "?"');
assert.ok(!/Press for a detailed report/.test(helpers), 'the connection message offered something to press that was not there');

// ---- Busiest, Risers and Fallers ----
Object.assign(global, require('../js/02c-pool-liquidity.js')); global.cleanLabel = names.cleanLabel; global.forkLabel = () => '';
const { moverFrom, moverRows, moverLeft, moverAgainst } = require('../js/07d-popular.js');
{ const pool = (symbol, name, buys) => ({ chainId: 'pulsechain', pairAddress: '0xp', baseToken: { address: T, symbol, name }, quoteToken: { address: WPLS, symbol: 'WPLS' }, priceUsd: '0.5', priceNative: '0.5', volume: { h24: 9000 }, liquidity: { usd: 5e4, base: 5e4, quote: 25e3 }, priceChange: { h24: 60 }, txns: { h24: { buys, sells: 1 } }, pairCreatedAt: 1 });
  assert.equal(moverFrom(T, [pool('🚀', '🚀', 1)], 9).sym, '0x1111…', 'never just "Token"'); assert.equal(moverFrom(T, [pool('A', 'A', 1)], 9).n, 2, 'trades are counted');
  const row = (sym, n, ch = 60) => ({ sym, ch, liq: 5e4, vol: 9000, n }), list = [row('ONEBUY', 1), row('REAL', 400, 20), row('KEPT', undefined, 10)], pct = (t) => t.ch;
  assert.deepEqual(moverRows(list, 'up', pct).map((t) => t.sym), ['REAL', 'KEPT'], 'one trade is not a riser; a list kept from before still shows');
  assert.equal(moverRows(list, 'busy', pct).length, 3); assert.equal(moverLeft(list, 'up', pct), 1); assert.equal(moverLeft(list, 'down', pct), 0); assert.equal(moverLeft(list, 'busy', pct), 0);
  assert.match(moverAgainst('PLS', 6.47), /PLS, which is up 6\.5% in dollars.*shows as down here/); assert.match(moverAgainst('PLS', -3), /down 3\.0%.*shows as up here/); assert.equal(moverAgainst('USDC', 0.2), ''); assert.equal(moverAgainst('PLS', null), ''); }
{ // the list itself: how old it is, what was left out, and which money the change is in
  const el = {}, run = (at, quote) => { const c = vm.createContext({ state: { usdPick: false, tradeCurrency: WPLS, tokens: [] }, $: () => ({ classList: { toggle() {} }, dataset: {}, querySelectorAll: () => [] }), document: undefined, localStorage: { getItem: () => null }, setHTML: (_, h) => { el.html = h; }, getMarketData: () => quote, quoteFresh: (m) => !!m, getQuoteDisplaySymbol: () => 'PLS', displayChange24h: () => null, liveAgo: (t) => `${Math.round((Date.now() - t) / 60000)} min ago`, now: at });
    vm.runInContext(`${cut(src('07d-popular.js'), 'const popular = ', 'const MV_SEED').replace(/\/\/ Where to start[\s\S]*$/, '')}${cut(src('07d-popular.js'), 'function moverRows', '// A token already in the list')};const moverVol = (t) => t.vol, moverPct = (t) => t.ch, moverRowHtml = (t) => t.sym, moverChecks = () => {};`
      + (src('07d-popular.js').match(/^const moverSolid = .*\n^const moverLeft = .*$/m) || [''])[0] + '\n' + (src('07d-popular.js').match(/^const moverAgainst = .*$/m) || [''])[0]
      + `;${cut(src('07d-popular.js'), 'function renderPopular()', '// The same quick look at the code')};Object.assign(popular, { tab: 'up', full: true, at: now, list: [{ sym: 'REAL', ch: 20, liq: 5e4, vol: 9000, n: 400 }, { sym: 'ONEBUY', ch: 90, liq: 5e4, vol: 9000, n: 1 }] }); renderPopular();`, c); return el.html; };
  const fresh = run(Date.now(), { change24h: 6.1 }), old = run(Date.now() - 62 * 60e3, null);
  assert.match(fresh, /REAL/); assert.doesNotMatch(fresh, /ONEBUY/); assert.match(fresh, /Left out \(1 now\): under \$10K in the pools, under \$2K traded or fewer than 20 trades/); assert.doesNotMatch(fresh, /This list is from/); assert.match(fresh, /Price in PLS · 24h<\/span>/);
  assert.match(old, /This list is from 62 min ago/, 'a phone that slept an hour'); assert.match(old, /24h in dollars/, 'the change is in dollars while PLS has no change of its own'); }

// ---- search ----
{ const H = '0x' + 'a'.repeat(40), box = { dataset: {}, classList: { remove() {} }, innerHTML: '', querySelector: () => null }, asked = [];
  const pair = (address, symbol, usd) => ({ chainId: 'pulsechain', dexId: 'pulsex', pairAddress: address + 'p', baseToken: { address, symbol, name: symbol }, quoteToken: { address: WPLS, symbol: 'WPLS', name: 'x' }, priceUsd: '1', priceNative: '1', volume: { h24: 1 }, liquidity: { usd, base: usd / 2, quote: usd / 2 } });
  const c = vm.createContext({ ...require('../js/02c-pool-liquidity.js'), setTimeout, console, box, FORK_COPIES: {}, state: { tokens: [{ address: H, symbol: 'eHEX' }], marketByAddr: { [H]: { liquidityUsd: 841000 } } }, formatPrice: String, formatCompactUsd: (v) => `$${v}`, tokenLogoHtml: () => '', searchFlagsHtml: () => '', biggerTwin: () => null, quickCodeCheck: () => Promise.resolve(),
    fetchWithTimeout: async (u) => { asked.push(decodeURIComponent(u)); return { ok: true, json: async () => ({ pairs: [pair(H, 'HEX', 5e5), pair('0x' + 'b'.repeat(40), 'HEXX', 40), pair('0x' + 'c'.repeat(40), 'HEXY', 3e4)] }) }; } });
  vm.runInContext(`const REAL_TOKENS = {}; ${cut(src('07b-token-search.js'), 'let tokenSearchTimer', '// ---------- quick warning flags')}`, c);
  const run = (s) => vm.runInContext(s, c);
  const later = (async () => { await run(`runTokenSearch('$hex', box)`);
    assert.ok(asked.length && asked.every((u) => !/\$/.test(u.split('q=')[1] || u)), `"$hex" looks for HEX: ${asked}`); assert.equal(box.dataset.q, '$hex', 'and still counts as what was typed');
    assert.match(box.innerHTML, />eHEX<\/b>/, 'a token on your list keeps its name'); assert.match(box.innerHTML, /\$841000 in its pools/, 'and the figure the Trade page shows'); assert.match(box.innerHTML, /on your list/); assert.doesNotMatch(box.innerHTML, />liq /);
    assert.doesNotMatch(box.innerHTML, /HEXX/); assert.match(box.innerHTML, /1 more with under \$100 in its pools isn’t shown/);
    assert.equal(run('tokenDust([{ liq: 5, symbol: "A" }], "b").list.length'), 1, 'when that is all there is, it shows'); assert.equal(run('tokenDust([{ liq: 5, symbol: "abc" }, { liq: 5e5, symbol: "Z" }], "ABC").left'), 0, 'the very name asked for always shows');
    assert.match(run(`tokenHalf('0x1234')`), /too short: 6 characters, a whole one has 42/); assert.match(run(`tokenHalf('${H}0')`), /too long: 43/); assert.match(run(`tokenHalf('0x12zz')`), /wrong character/); assert.equal(run(`tokenHalf('${H}')`), ''); assert.equal(run(`tokenHalf('HEX')`), '');
    assert.match(src('19-bootstrap.js'), /tokenHalf\(raw\)/); })();

  // ---- My tokens: a way on from every row, whole names, and plain words when nothing can be read ----
  const page = (status, market) => { const out = {}, box = { dataset: {}, addEventListener() {}, querySelectorAll: () => [] }, c = vm.createContext({ state: { tokens: [[HEX, 'HEX', 'HEX PulseChain'], [PDAI, 'pDAI', "pDAI: PulseChain's copy, not worth $1"], [USDC, 'USDC', 'USDC'], [WPLS, 'PLS', 'Wrapped Pulse']].map(([address, symbol, name]) => ({ address, symbol, name })), marketByAddr: market ? { a: 1 } : {}, selectedAddress: HEX, tradeCurrency: WPLS, usdPick: false, analysisByAddr: {} }, priceFeedStatus: status, $: () => box, safetyOf: () => null, brainVerdict: () => ({ text: '', cls: '' }), analyzeToken: () => ({ pairSpot: market ? 1 : 0 }), setHTML: (_, h) => { out.html = h; return false; },
      cleanLabel: names.cleanLabel, FORK_COPIES: { [PDAI]: 'pDAI' }, forkWorth: () => '$1', STABLE_TOKENS_SET: new Set([USDC]), PLS_NATIVE: WPLS, ico: () => '', tokenLogoHtml: () => '', tickClass: () => '', formatPrice: (v) => (v > 0 ? String(v) : '--'), getLivePriceUsd: () => (market ? 1 : 0), getMarketData: () => (market ? {} : null), quoteFresh: () => true, displayChange24h: () => (market ? { pct: 6.63, basis: 'USD' } : null), getQuoteDisplaySymbol: () => 'PLS', tokenIsMain: () => true, getTokenMeta: () => ({ symbol: 'PLS' }) });
    vm.runInContext(src('07-watchlist.js') + ';renderWatchlist();', c); return out.html; };
  const live = page('live', true), down = page('down', false), count = (s, r) => (s.match(r) || []).length;
  assert.equal(count(live, /data-mv-track="/g), 4, 'an alert from every row'); assert.equal(count(live, /data-mv-test="/g), 3, 'a test from every row but the dollar coin'); assert.ok(!live.includes(`data-mv-test="${USDC}"`));
  assert.match(live, /PulseChain's copy, not worth \$1/, 'whole: it read "pDAI PulseChains copy not wo"'); assert.match(live, /\+6\.63% in \$/, 'it read "+6.63% $"'); assert.doesNotMatch(live, /can’t be reached/);
  assert.match(down, /Prices can’t be reached just now/); assert.doesNotMatch(down, /\$--/); assert.doesNotMatch(down, /last ones we had/); assert.match(page('down', true), /You see the last ones we had/);

  // ---- the pool list: an exchange without a name is "another exchange", as on the rest of the page ----
  assert.match(src('06d-pool-list.js'), /<small>\$\{dexSay\(x\.dex\)\}/);

  // ---- Market RPM: the three parts are said, so 33 can be followed ----
  const { exchangeRpm, rpmSay } = require('../js/15b-market-rpm.js'); assert.ok(rpmSay, 'the reading in words');
  const day = 864e5, rows = (liq) => Array.from({ length: 9 }, (_, i) => ({ date: day - (8 - i) * 86400, totalTransactions: 100 * (i + 1) + (i === 8 ? 50 : 0), totalLiquidityUSD: i === 8 ? liq : 100 })), breadth = { n: 6, b: 0 }, r = exchangeRpm([rows(95), rows(95)], breadth, day), said = rpmSay(r, breadth);
  assert.equal(r.score, Math.round(100 * (r.parts[0] + r.parts[1] + r.parts[2]) / 3)); assert.match(said[0], /^Trend: 0 of 100\. None of the 6/); assert.match(said[1], /^Trading: 100 of 100\. 300 transactions, 50% more than/); assert.match(said[2], /^Money in pools: 0 of 100.*5% less than the day before/); assert.match(said[3], new RegExp(`three: ${r.score}\\.$`));
  later.then(() => console.log('tokens page: names, lists, search, your tokens, pools and RPM in plain words')).catch((e) => { console.error(e); process.exitCode = 1; }); }
