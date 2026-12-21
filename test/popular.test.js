// Popular on PulseChain (js/07d-popular.js). Run: node test/popular.test.js
const assert = require('node:assert/strict');
global.LIQ_KNOWN = require('../js/02c-pool-liquidity.js').LIQ_KNOWN;
const { popularFromPools } = require('../js/07d-popular.js');
const now = Date.UTC(2026, 11, 20);
const pool = (addr, name, vol, liq, ch, daysOld = 400) => ({ attributes: { name, volume_usd: { h24: String(vol) }, reserve_in_usd: String(liq), price_change_percentage: { h24: String(ch) }, pool_created_at: new Date(now - daysOld * 864e5).toISOString() }, relationships: { quote_token: { data: { id: 'pulsechain_0xa1077a294dde1b09bb078844df40758a5d0f9a27' } }, base_token: { data: { id: 'pulsechain_' + addr } } } });
const HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', WPLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', USDC = '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07';
const NEW = '0x1111111111111111111111111111111111111111', THIN = '0x2222222222222222222222222222222222222222';
const out = popularFromPools([pool(HEX, 'HEX / WPLS', 50000, 400000, -3), pool(HEX, 'HEX / WPLS 0.25%', 60000, 100000, -4), pool(WPLS, 'WPLS / DAI', 900000, 1e6, 1), pool(USDC, 'USDC / WPLS', 800000, 6e5, 0),
  pool(NEW, 'NEWT / WPLS', 70000, 90000, 200, 2), pool(THIN, 'THIN / WPLS', 20000, 5000, -40), pool('0x3333333333333333333333333333333333333333', 'DUST / WPLS', 500, 9000, 1)], now);
assert.deepEqual(out.map(t => t.sym), ['HEX', 'NEWT', 'THIN'], 'busiest first, one entry per token, wrapped PLS/stablecoins and dust left out');
assert.equal(out[0].vol, 110000); assert.equal(out[0].ch, -3, 'the 24h move comes from the deepest pool');
assert.equal(out[1].warn, 'new this week'); assert.equal(out[2].warn, 'thin pools'); assert.equal(out[0].warn, '');
assert.equal(popularFromPools([pool('0x6b175474e89094c44da98b954eedeac495271d0f', 'DAI / WPLS', 9000, 400000, -7)], now)[0].sym, 'DAI', 'fork label applies in the app (forkLabel loaded there)');
assert.equal(popularFromPools([pool(NEW, '<script> / WPLS', 9000, 400000, 1)], now)[0].sym, 'script', 'outside labels are cleaned');
{ const p = pool(NEW, 'MADEUP / UNKNOWN', 9e9, 9e9, 1); p.relationships.quote_token = { data: { id: 'pulsechain_' + THIN } };
  assert.equal(popularFromPools([p], now).length, 0, 'a pool against an unknown token proves nothing'); }
console.log('popular: grouping, exclusions, warnings and label cleaning passed');
