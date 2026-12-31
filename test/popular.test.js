// The Tokens page's Busiest, Risers and Fallers (js/07d-popular.js). Run: node test/popular.test.js
const assert = require('node:assert/strict');
Object.assign(global, require('../js/02c-pool-liquidity.js'));
global.cleanLabel = (v, n) => String(v || '').replace(/[^\p{L}\p{N} ._$+\-]/gu, '').slice(0, n) || '?';
global.forkLabel = (a) => (a === PDAI ? 'pDAI' : '');
const { moverFrom, moversFrom, moverRows } = require('../js/07d-popular.js');
const now = Date.UTC(2026, 11, 28), WPLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', USDC = '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07';
const NEW = '0x' + '1'.repeat(40), ODD = '0x' + '2'.repeat(40), DUST = '0x' + '3'.repeat(40);
let n = 0;
// a balanced pool: half its money on each side
const pool = (base, symbol, vol, liq, ch, more = {}) => ({ chainId: 'pulsechain', pairAddress: '0x' + (++n), baseToken: { address: base, symbol, name: symbol + ' name' }, quoteToken: { address: WPLS, symbol: 'WPLS', name: 'Wrapped Pulse' },
  priceUsd: '0.5', priceNative: '0.5', volume: { h24: vol }, liquidity: { usd: liq, base: liq, quote: liq / 2 }, priceChange: { h24: ch }, pairCreatedAt: now - 400 * 864e5, ...more });

{ const deep = pool(HEX, 'HEX', 50000, 400000, -3), tiny = pool(HEX, 'HEX', 60000, 100, 900, { priceUsd: '9', pairCreatedAt: now - 500 * 864e5 }), t = moverFrom(HEX, [deep, tiny, deep], now);
  assert.equal(t.px, 0.5, 'a tiny pool never sets the price'); assert.equal(t.ch, -3); assert.equal(t.vol, 110000, 'every pool counts once'); assert.equal(t.made, now - 500 * 864e5, 'the oldest pool gives the age'); }
{ const p = pool(NEW, 'MADEUP', 9e9, 9e9, 1, { quoteToken: { address: ODD, symbol: 'UNKNOWN' } });
  assert.equal(moverFrom(NEW, [p], now), null, 'a pool against an unknown token proves nothing');
  assert.equal(moverFrom(NEW, [pool(NEW, 'X', 9, 9, 1, { chainId: 'ethereum' })], now), null, 'PulseChain only'); assert.equal(moverFrom(NEW, null, now), null); }
{ const t = moverFrom(NEW, [pool(NEW, 'NEWT', 5000, 1e6, 1, { liquidity: { usd: 1e6, base: 1.99e6, quote: 5000 } })], now); assert.equal(t.liq, 10000, 'only the money that could be taken out counts'); }
assert.equal(moverFrom(PDAI, [pool(PDAI, 'DAI', 9000, 4e5, 1)], now).sym, 'pDAI', "the fork's copy is named as one");
assert.equal(moverFrom(NEW, [pool(NEW, '<script>', 9000, 4e5, 1)], now).sym, 'script', 'outside labels are cleaned');
assert.equal(moverFrom(NEW, [pool(NEW, '\u{1F5A8}', 9000, 4e5, 1)], now).sym, 'name', 'an emoji symbol falls back to the name');
{ const pools = [pool(HEX, 'HEX', 50000, 4e5, 1), pool(NEW, 'NEWT', 70000, 9e4, 1), pool(USDC, 'USDC', 9e5, 6e5, 0), pool(DUST, 'DUST', 500, 9000, 1), pool(ODD, 'ODD', 8000, 5e4, 1)];
  const r = moversFrom(pools, new Set([HEX, NEW, USDC, WPLS, DUST]), now);
  assert.deepEqual(r.list.map((t) => t.sym), ['NEWT', 'HEX'], 'busiest first; wrapped PLS, stablecoins and dust left out');
  assert.deepEqual(r.more, [ODD], 'a busy token seen only in passing is read before it is shown'); }
{ const t = (sym, ch, liq = 50000, vol = 9000) => ({ sym, ch, liq, vol }), list = [t('A', 5), t('B', -3), t('C', 80), t('THIN', 900, 500), t('QUIET', 50, 90000, 1200), t('NONE', null), t('FLAT', 0)], names = (tab, f = (x) => x.ch) => moverRows(list, tab, f).map((x) => x.sym).join();
  assert.equal(names('busy'), 'A,B,C,THIN,QUIET,NONE,FLAT', 'busiest keeps its order'); assert.equal(names('up'), 'C,A', 'risers: biggest first, no tiny pools, no barely traded tokens'); assert.equal(names('down'), 'B');
  assert.equal(names('up', (x) => (x.ch == null ? null : ((1 + x.ch / 100) / 0.9 - 1) * 100)), 'C,A,FLAT,B', 'measured in the units on screen: down 3% in dollars is up against PLS on a day PLS fell 10%'); }
// a token in your list shows the Trade page's own 24-hour figure; any other keeps the list's
{ const { moverVol } = require('../js/07d-popular.js'); global.state = { tokens: [{ address: HEX.toUpperCase().replace('0X', '0x') }], orderflowByAddr: { [HEX]: { totalVol: 714883 }, [NEW]: { totalVol: 5 } } };
  assert.equal(moverVol({ addr: HEX, vol: 840620 }), 714883, 'same number as the Trade page'); assert.equal(moverVol({ addr: NEW, vol: 9000 }), 9000, 'not in the list: its own count');
  state.orderflowByAddr = {}; assert.equal(moverVol({ addr: HEX, vol: 840620 }), 840620, 'the Trade figure is not in yet'); state.orderflowByAddr[HEX] = { totalVol: 0 }; assert.equal(moverVol({ addr: HEX, vol: 7 }), 7); }
console.log('tokens list: grouping, prices, exclusions, labels and tabs passed');
// ---- main view: the Trend Shield alert from the server's reading only speaks when the trend really turned ----
{ const { shieldTurn } = require('../js/13b-trend-shield.js');
  assert.equal(shieldTurn(undefined, true), false, 'a first visit is not news'); assert.equal(shieldTurn({ on: true }, true), false); assert.equal(shieldTurn({ on: true }, false), true); }
