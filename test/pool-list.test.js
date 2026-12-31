// "Every pool, V3 included" (js/06d-pool-list.js). Run: node test/pool-list.test.js      Real pools of 31 December 2026, shortened.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', EHEX = '0x57fde0a71132198bbec939b98976993d8d89d225', DAI = '0xefd766ccb38eaf1dfd701853bfce31359239f305', NINE = '0x7b39712ef45f7dced2bbdf11f3d5046ba61da719', REP = '0x' + '3'.repeat(40);
const names = { pulsex: 'PulseX', '9mm': '9mm', 'liberty-swap': 'Liberty' }, sell = fs.readFileSync(path.join(__dirname, '../js/11c-sell-check.js'), 'utf8');
Object.assign(globalThis, require('../js/02c-pool-liquidity.js'), { PLS_NATIVE: PLS, dexName: (id) => names[id] || id, cleanLabel: (s) => String(s || '').replace(/[<>]/g, ''), tbName: (a, s) => s || '?', SC_V2: eval(sell.match(/const SC_V2 = (\[[\s\S]*?\n\]);/)[1]) });
const { aplAsks, aplRow, aplSort, aplFee, aplNum, aplAddr, APL_V3, APL_V2 } = require('../js/06d-pool-list.js');

// ---- the questions to the factories
const asks = aplAsks(HEX, [HEX, PLS, DAI]), fees = Object.values(APL_V3).reduce((a, x) => a + x[1].length, 0);
assert.equal(asks.length, 2 * (fees + Object.keys(APL_V2).length + 1), 'every fee of every V3 exchange, every V2 one and SwitchX, for two coins; never the token with itself');
const one = asks.find((x) => x.dex === '9mm' && x.fee === 0.0025 && x.other === PLS).call; assert.equal(one.method, 'eth_call'); assert.equal(one.params[0].to, '0xe50dbdc88e87a2c92984d794bcf3d1d76f619c68');
assert.equal(one.params[0].data, '0x1698ee82' + '0'.repeat(24) + HEX.slice(2) + '0'.repeat(24) + PLS.slice(2) + (2500).toString(16).padStart(64, '0'));
assert.equal(aplAddr('0x' + '0'.repeat(64)), '', 'no such pool'); assert.equal(aplAddr(null), ''); assert.equal(aplAddr('0x'), ''); assert.equal(aplAddr('0x' + '0'.repeat(24) + 'AB'.repeat(20)), '0x' + 'ab'.repeat(20)); assert.equal(aplNum('0x'), null); assert.equal(aplNum('0x' + (2500).toString(16).padStart(64, '0')), 2500);

// ---- one pool as a row
const pair = (id, dexId, base, bs, quote, qs, x) => ({ pairAddress: id, dexId, baseToken: { address: base, symbol: bs }, quoteToken: { address: quote, symbol: qs }, ...x });
// HEX/PLS on 9mm: DexScreener says V3 and the pool says 0.25%
const a = pair('0xAa', '9mm', HEX, 'HEX', PLS, 'WPLS', { labels: ['v3'], priceNative: '233.1', priceUsd: '0.001077', liquidity: { base: 5e7, quote: 1e10, usd: 1e5 }, volume: { h24: 133600 } });
let r = aplRow(HEX, a, { dex: '9mm', ver: 'V3', fee: 0.0025 }, 100800); assert.deepEqual([r.id, r.dex, r.ver, r.v3, r.fee, r.sym, r.px, r.usd, r.vol], ['0xaa', '9mm', 'V3', true, 0.0025, 'PLS', 0.001077, 100800, 133600]);
// the same pool on the page of the other coin: its price is the other side's, $0.001077 / 233.1, and what it holds swaps over
r = aplRow(PLS, a, null, 100800); near(r.px, 0.001077 / 233.1); assert.deepEqual([r.held, r.heldO, r.sym], [1e10, 5e7, 'HEX']);
// Liberty's V3 pools carry no version on DexScreener: the pool's own answer decides, and without it nothing is claimed
const lib = pair('0xBb', 'liberty-swap', HEX, 'HEX', PLS, 'WPLS', { priceNative: '1', priceUsd: '0.001' }); assert.equal(aplRow(HEX, lib, null, 5).ver, ''); assert.equal(aplRow(HEX, lib, null, 5).fee, null); assert.equal(aplRow(HEX, lib, { dex: 'Liberty', ver: 'V3', fee: 0.0025 }, 5).v3, true);
// V2 fees are the ones the Selling check trades with; a V3 pool never gets a V2 fee
near(aplRow(HEX, pair('0xc', 'pulsex', HEX, 'HEX', EHEX, 'HEX', { labels: ['v2'], priceNative: '3', priceUsd: '0.001' }), null, 9).fee, 0.0029); assert.equal(aplRow(HEX, { ...a }, null, 9).fee, null);
// HEX against a little-known coin is no place to sell HEX; that coin's own page does count the HEX in it
const own = pair('0xd', 'pulsex', HEX, 'HEX', REP, 'REP', { labels: ['v2'], priceNative: '1', priceUsd: '0.001' }); assert.deepEqual([aplRow(HEX, own, null, 700).usd, aplRow(HEX, own, null, 700).own], [0, true]); assert.equal(aplRow(REP, own, null, 700).usd, 700);
r = aplRow(NINE, { pairAddress: '0xe', baseToken: { address: NINE }, quoteToken: { address: PLS } }, null, 0); assert.deepEqual([r.px, r.usd, r.vol, r.held], [0, 0, 0, 0], 'nothing known: no price, not "NaN"');
assert.deepEqual(aplSort([{ usd: 5, vol: 1 }, { usd: 9, vol: 0 }, { usd: 5, vol: 3 }]).map((x) => [x.usd, x.vol]), [[9, 0], [5, 3], [5, 1]]);
assert.deepEqual([0.0029, 0.01, 0.0001, 0.002651, 0, null].map(aplFee), ['0.29% fee', '1% fee', '0.01% fee', '0.27% fee', 'no fee', 'fee not known']);
console.log('pool-list: all checks passed');
