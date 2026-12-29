// Look-alike token names: in search results and in the Token check (js/07b-token-search.js). Run: node test/lookalike.test.js
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), { sumLiq } = require('../js/02c-pool-liquidity.js');
const src = fs.readFileSync(path.join(__dirname, '../js/07b-token-search.js'), 'utf8'), a = src.indexOf('const REAL_TOKENS ='), b = src.indexOf('const quickChecks = {}'); assert.ok(a > 0 && b > a);
const A = (c) => '0x' + c.repeat(40), HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', PDAI = '0x6b175474e89094c44da98b954eedeac495271d0f', WPLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27';
let answer = { pairs: [] }, asked = 0, down = false;
const env = { ...require('../js/02d-fork-copies.js'), PLS_NATIVE: WPLS, PLSX_ADDR: A('a'), HEX_ADDR: HEX, INC_ADDR: A('b'), EHEX_ADDR: A('c'), PRVX_ADDR: A('d'), USDC_NATIVE: A('e'), sumLiq,
  fetchWithTimeout: async () => { asked++; if (down) throw new Error('down'); return { json: async () => answer }; }, getMarketData: () => null, formatPrice: String, cleanLabel: (x) => x, formatCompactUsd: (v) => '$' + Math.round(v) };
const L = new Function(...Object.keys(env), src.slice(a, b) + '; return { lookKey, passesFor, biggerTwin, tokensOfPairs, nameLines };')(...Object.values(env));
(async () => {
  assert.equal(L.lookKey('ATR0PA'), L.lookKey('Atropa')); assert.equal(L.lookKey('H\u0415X'), 'HEX'); assert.equal(L.lookKey('H\u0395X'), 'HEX'); assert.equal(L.lookKey('$P1SX'), L.lookKey('PLSX')); assert.notEqual(L.lookKey('HTT-3000'), L.lookKey('HTT-4000')); assert.equal(L.lookKey('\u327E'), '' + L.lookKey('\u327E'));
  // the well-known coins: themselves and their fork copies are never flagged
  assert.equal(L.passesFor(HEX, 'HEX'), null); assert.equal(L.passesFor(HEX.toUpperCase().replace('0X', '0x'), 'HEX'), null); assert.equal(L.passesFor(PDAI, 'DAI'), null);
  assert.deepEqual(L.passesFor(A('1'), 'hex'), { sym: 'HEX', addr: HEX, exact: true }); assert.equal(L.passesFor(A('1'), 'H\u0395X').exact, false); assert.equal(L.passesFor(A('1'), 'PCOCK'), null); assert.equal(L.passesFor(A('1'), ''), null); assert.equal(L.passesFor(A('1'), 'HEXA'), null);
  // live example, 26 Dec 2026: ATROPA with $132K, "Atropa / ATR0PA" with $3K
  const big = { address: A('2'), symbol: 'ATROPA', name: 'Atropa', liq: 132000 }, zero = { address: A('3'), symbol: 'Atropa', name: 'ATR0PA', liq: 3000 }, fan = { address: A('4'), symbol: 'AFC', name: 'Atropa Fan Club', liq: 105 }, rival = { address: A('5'), symbol: 'ATROPA', name: 'Atropa', liq: 40000 };
  const all = [zero, big, fan, rival]; assert.equal(L.biggerTwin(zero, all), big); assert.equal(L.biggerTwin(big, all), null); assert.equal(L.biggerTwin(fan, all), null); assert.equal(L.biggerTwin(rival, all), null, 'similar size: nobody can say which one people mean');
  assert.equal(L.biggerTwin({ ...zero, liq: 0 }, [{ ...big, liq: 900 }]), null, 'two tiny ones'); assert.equal(L.biggerTwin(zero, null), null);
  const pair = (x, name, addr, liq) => ({ chainId: 'pulsechain', baseToken: { address: addr, symbol: x, name }, quoteToken: { address: WPLS, symbol: 'WPLS', name: 'Wrapped Pulse' }, priceUsd: '1', priceNative: '1', liquidity: { usd: liq, base: liq / 2, quote: liq / 2 } });
  const rows = L.tokensOfPairs([pair('ATROPA', 'Atropa', A('2'), 100000), pair('ATROPA', 'Atropa', A('2'), 32000), { ...pair('X', 'X', A('6'), 5), chainId: 'base' }]); assert.equal(rows.length, 2); assert.equal(rows.find((r) => r.address === A('2')).liq, 132000);
  // the Token check's lines
  const line = async (...x) => (await L.nameLines(...x))[0]; let r = await line(A('1'), 'HEX', 'HEX'); assert.equal(r.lvl, 'danger'); assert.match(r.text, /^Not the real HEX\. It uses the same symbol/); assert.match((await line(A('1'), 'H\u0395X', '')).text, /look-alike symbol/);
  r = await line(A('1'), 'USDC', 'USD Coin'); assert.equal(r.lvl, 'caution'); assert.match(r.text, /another bridge/, 'another bridge\'s USDC can be genuine: never called fake'); assert.match((await line(PDAI, 'DAI', 'Dai Stablecoin')).text, /own copy/);
  assert.equal(await line(HEX, 'HEX', 'HEX'), undefined); assert.equal(asked, 1, 'only the copy looks a price up');
  // a copy beside the real, bridged coin: the deepest pool's price, and silence unless both are known
  const DAI = '0xefd766ccb38eaf1dfd701853bfce31359239f305', at = (addr, priceUsd, liq) => ({ ...pair('DAI', 'Dai', addr, liq), priceUsd }); answer = [at(PDAI, '0.5', 10), at(PDAI, '0.0014', 90000), at(DAI, '0.999', 5000)];
  assert.match((await line(PDAI, 'DAI', '')).text, /isn't worth \$1\. Right now pDAI is \$0\.0014 and a DAI bridged from Ethereum is \$0\.999$/); answer = [at(PDAI, '0.0014', 90000), { ...at(HEX, '0.002', 70000), priceNative: '0.004', quoteToken: { address: DAI, symbol: 'DAI' } }]; assert.match((await line(PDAI, 'DAI', '')).text, /bridged from Ethereum is \$0\.5$/, 'the other half of a pair'); answer = [at(PDAI, '0.0014', 90000)]; assert.match((await line(PDAI, 'DAI', '')).text, /isn't worth \$1$/);
  answer = { pairs: [pair('ATROPA', 'Atropa', A('2'), 132000), pair('Atropa', 'ATR0PA', A('3'), 3000)] }; r = await line(A('3'), 'Atropa', 'ATR0PA'); assert.equal(r.lvl, 'caution'); assert.match(r.text, /^Shares its name with a much bigger token: ATROPA 0x2222…2222, with about \$132000/); assert.ok(!/fake|scam/i.test(r.text));
  assert.equal(await line(A('2'), 'ATROPA', 'Atropa'), undefined); down = true; assert.equal(await line(A('3'), 'Atropa', 'ATR0PA'), undefined, 'search down: say nothing');
  console.log('lookalike: names, sizes, bridged versions and Token check lines OK');
})().catch((e) => { console.error(e); process.exit(1); });
