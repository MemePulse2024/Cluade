// Money pulled out of a pool on Liberty, 9mm or 9inch, and the safety reading there (js/06b, js/11, js/11b), on real records.
// Run: node test/dx-safety.test.js
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
Object.assign(global, require('../js/02c-pool-liquidity.js'), { cleanLabel: (x) => x, formatCompactUsd: (n) => '$' + Math.round(n) });
const { lpFlows, lpExits, lpGone, lpDrop, dxReading, chainPools, chainPieces } = require('../js/06b-other-dexes.js'), { poolPullLine, tokWarnText } = require('../js/11b-contract-check.js');
const F = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/dx-liquidity.json'))), PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27';
const logs = (x) => x.logs.map(([k, block, i, t, data]) => ({ address: x.pool, topics: [F.kinds[k]], data: '0x' + data, blockNumber: '0x' + block.toString(16), logIndex: '0x' + i.toString(16), blockTimestamp: '0x' + t.toString(16), transactionHash: '0x' + String(block * 1000 + i).padStart(64, '0') }));
// 58 million PLS taken out of a real V3 pool in one go (26 Dec 2026)
const d = F.drained, df = lpFlows(logs(d), d.token < PLS), exits = lpExits(df), gone = lpGone(df, exits, [Number(d.hadBefore)]);
assert.equal(exits.length, 1); assert.ok(gone && gone.cut > 0.99 && gone.now > 0.99, JSON.stringify(gone));
const line = poolPullLine({ ...gone, dex: 'Liberty', sym: 'PLS' });
assert.equal(line.lvl, 'danger'); assert.match(line.text, /^Money was pulled out of its main pool, on Liberty: over 99% of the PLS in it went at once around \d+ \w+ 2026, and it wasn't put back/);
assert.match(tokWarnText({ verdict: { lvl: 'danger' }, items: [line] }), /^Money was pulled out of its main pool, on Liberty: .* 2026$/, 'fits the strip under the price');
assert.ok(lpDrop(df, Number(d.hadNow) + 1, 0) > 0.99, 'the alarm sees it too');
// 9MM's pool on 9mm, 26 hours: working back from what it holds now has to land on what the chain says it held then
const m = F.nineMM, mf = lpFlows(logs(m), m.token < PLS), back = Number(m.hadNow) - mf.reduce((a, f) => a + f.put + f.swap, 0);
assert.ok(Math.abs(back / Number(m.hadStart) - 1) < 0.01, `worked back to ${back}, was ${m.hadStart}`);
assert.equal(lpGone(mf, lpExits(mf), lpExits(mf).map(() => Number(m.hadNow))), null, 'ordinary moves of price ranges are not a pull');
const pair = { chainId: 'pulsechain', dexId: '9mm', pairAddress: m.pool, baseToken: { address: m.token }, quoteToken: { address: PLS }, priceUsd: '0.00195', priceNative: '386', liquidity: { usd: 18787 }, txns: { h24: { buys: 1 } } };
const pcs = chainPieces(logs(m), chainPools(m.token, [pair]), { px: 0.00195, dec: 18, timeOf: () => 0 }), r = dxReading(mf, pcs, Number(m.hadNow), m.now);
assert.ok(pcs.length > 50 && r.liqDrop24 >= 0 && r.liqDrop24 < 0.3 && r.liqDrop1h <= r.liqDrop24 && r.bigSell1h >= 0, JSON.stringify(r));
// the rules: half gone and not put back; a move out and back in the same hour is no exit at all
const f = (t, put, swap = 0) => ({ t, block: t, put, swap });
assert.equal(lpExits([f(10, 50), f(20, -50)]).length, 0); assert.equal(lpGone([f(10, -60), f(9000, 55)], [{ t: 10, block: 10, taken: 60 }], [100]), null, 'put back later');
assert.equal(lpGone([f(10, -40)], [{ t: 10, block: 10, taken: 40 }], [100]), null, 'less than half'); assert.equal(lpGone([f(10, -60)], [{ t: 10, block: 10, taken: 60 }], [0]), null, 'an old balance nobody could read');
assert.equal(poolPullLine({ ...lpGone([f(10, -60)], [{ t: 10, block: 10, taken: 60 }], [100]), dex: '9mm', sym: 'PLS' }).lvl, 'caution');
assert.equal(lpDrop([f(10, -40)], 60, 0), 0.4); assert.equal(lpDrop([f(10, -40)], 60, 11), 0, 'before the window'); assert.equal(lpDrop([f(10, 0, -90)], 10, 0), 0, 'sold down, not pulled out');
// unread is said, never shown as fine
const un = poolPullLine({ unread: 'Liberty' }); assert.equal(un.lvl, 'info'); assert.match(un.text, /^Couldn't check just now/); assert.equal(poolPullLine({ unread: '' }), null);
// one set of thresholds for every exchange (js/11)
const src = fs.readFileSync(path.join(__dirname, '../js/11-safety.js'), 'utf8'), ctx = vm.createContext({ formatCompactUsd: (n) => '$' + Math.round(n) });
vm.runInContext(src.slice(src.indexOf('function safetyLevel'), src.indexOf('\n}', src.indexOf('function safetyLevel')) + 2), ctx);
const judge = (o) => ctx.safetyLevel({ level: 'OK', reasons: [], liqUsd: 40000, bigSell1h: 0, netSell1h: 0, ...o });
assert.equal(judge({ liqDrop24: 0.4 }).level, 'DANGER'); assert.equal(judge({ liqDrop24: 0.1, bigSell1h: 1650 }).level, 'CAUTION'); assert.equal(judge({ liqDrop24: 0.05 }).level, 'OK');
// DEX until PCOCK's pools are read: it must wait for them, not judge the $4 it has on PulseX and say all is well
(async () => {
  const st = { marketByAddr: {} }, asked = [], c2 = vm.createContext({ state: st, LIQ_KNOWN, formatCompactUsd: (n) => '$' + n, loadVia: async (t) => { if (st.marketByAddr[t]) st.marketByAddr[t].mainDex = 'Liberty'; }, mainElsewhere: (t) => (st.marketByAddr[t].mainDex === 'PulseX' ? '' : st.marketByAddr[t].mainDex),
    dxSafety: async (t) => { asked.push(t); return { liqDrop24: 0.5, bigSell1h: 0, netSell1h: 0 }; }, poolLiquidityUsd: () => 70000, primaryPoolOf: () => assert.fail('PulseX was read'), sgResolvePair: () => assert.fail('PulseX was read') });
  vm.runInContext(src.slice(src.indexOf('async function safetyCheckToken'), src.indexOf('async function safetyScan')), c2);
  assert.equal(await c2.safetyCheckToken('dex'), null, 'no market data yet: no answer'); st.marketByAddr.dex = { mainDex: 'PulseX' };
  assert.equal((await c2.safetyCheckToken('dex')).level, 'DANGER'); assert.deepEqual(asked, ['dex']);
})().catch((e) => { console.error(e); process.exitCode = 1; });
console.log('dx-safety: real drained pool, 26 hours worked back, rules and wording OK');
