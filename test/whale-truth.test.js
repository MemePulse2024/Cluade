// Whale Watch says what the chain says: cases found on 30 and 31 Dec 2026 (addresses and transactions shortened). Run: node test/whale-truth.test.js
const assert = require('node:assert/strict');
const W = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', DAI = '0xefd766ccb38eaf1dfd701853bfce31359239f305', USDC = '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', USDT = '0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f';
const WETH = '0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c', EHEX = '0x57fde0a71132198bbec939b98976993d8d89d225', HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', PDAI = '0x6b175474e89094c44da98b954eedeac495271d0f', TOK = '0x' + '7'.repeat(40), ODD = '0x' + '8'.repeat(40);
Object.assign(global, { PLS_NATIVE: '0xA1077a294dDE1B09bB078844df40758a5D0f9a27', STABLE_TOKENS_SET: new Set([DAI, USDC, USDT]), cleanLabel: (v) => String(v || ''), isTradeTarget: () => false, state: { tokens: [] } });
const { ownPoolsAsk, ownPoolsIds, LIQ_KNOWN } = require('../js/02c-pool-liquidity.js'), { forkLabel, forkName } = require('../js/02d-fork-copies.js');
const { tbTrades, tbRecord, tbMeasured, tbPlsAt, tbPlsFromPieces, tbFlowPx, tbFlowNet, tbFlowRead, TB_COINS } = require('../js/17a-whale-core.js');
const near = (a, b, by, m) => assert(Math.abs(a - b) <= by, `${m || ''}: ${a}, not ${b}`), ok = (m) => console.log('  ✔ ' + m);
(async () => {
  // ---- the pools ----
  { const q = ownPoolsAsk(W), known = q.match(/k0:.*?token1_in: (\[.*?\])/)[1];
    assert(!JSON.parse(known).includes(W) && JSON.parse(known).length === LIQ_KNOWN.size - 1, 'every other well-known coin, by address'); assert(!/orderBy: reserveUSD/.test(q), 'never by the dollars a pool claims'); assert(/orderBy: reserve0[^]*token0: "0xa1/.test(q) && /orderBy: reserve1[^]*token1: "0xa1/.test(q));
    assert.deepEqual(ownPoolsIds({ k0: [{ id: '0xAA' }], k1: [{ id: '0xbb' }], p0: [{ id: '0xaa' }, { id: '0xcc' }], p1: [{ id: '0xbb' }] }), ['0xaa', '0xbb', '0xcc']); assert.deepEqual([ownPoolsIds(null), ownPoolsIds({})], [[], []]); ok('pools: the well-known ones first, each once'); }

  // ---- the "top buy" that was a loan: $19,900 of PLS for 20,000 borrowed DAI, paid back in the same transaction. The wallet kept 690 DAI. ----
  const sw = (t0, t1, a0In, a0Out, a1In, a1Out, t = 1) => ({ tx: '0xdaa4', who: '0x547a', t, t0, t1, s0: '', s1: '', a0In, a0Out, a1In, a1Out });
  const [loan] = tbTrades([sw(USDC, W, 9841.24, 0, 0, 2193150284), sw(W, DAI, 0, 1334489143, 5985, 0), sw(USDT, W, 3987.43, 0, 0, 896116345), sw(USDC, DAI, 0, 0, 20058.17, 20000)], 4.43e-6);
  assert.equal(loan.side, 'buy'); near(loan.usd, 19872, 1);
  const kept = [{ token: DAI, amt: 689.88, from: '0xa', to: '0x547a' }];
  assert.deepEqual(tbRecord(loan, 0, kept, 4.43e-6, 0), { none: true }); assert.equal(tbMeasured(loan, tbRecord(loan, 0, kept, 4.43e-6, 0)), null, 'dropped, not guessed');
  assert.equal(tbRecord(loan, 0, kept, 4.43e-6, null), null, 'part of the record is missing: it can\'t be judged'); assert.deepEqual(tbMeasured(loan, null), { ...loan, exact: false }, 'and stays, marked as before');
  // somebody else's order carried out by this wallet: nothing of its own moved
  const order = { side: 'sell', who: '0x49be', token: W, amt: 1.025e9, usd: 4808, t: 1 }; assert.deepEqual(tbRecord(order, 0, [], 4.7e-6, 0), { none: true });
  // 5,000,000 pDAI sold, the dollars sent straight on to a bridge: a real sale, its size as the pools show it
  const out = { side: 'sell', who: '0x8612', token: PDAI, amt: 5e6, usd: 5438, t: 1 }; assert.equal(tbRecord(out, 0, [{ token: PDAI, amt: 5e6, from: '0x8612', to: '0xr' }], 4.8e-6, 0), null); assert.equal(tbMeasured(out, null).usd, 5438);
  assert.equal(tbRecord({ ...out, token: W, amt: 1.06e9, usd: 5049 }, 1.06e9, [], 4.8e-6, 0), null, 'the same with plain PLS');
  assert.equal(tbRecord({ side: 'buy', who: '0xb', token: TOK, amt: 9, usd: 480, t: 1 }, 1e8, [], 4.8e-6, 0), null, 'bought for another wallet: the money did leave this one');
  // an ordinary buy, measured
  const buy = { side: 'buy', who: '0xb', token: TOK, amt: 9, usd: 470, t: 1 }, rec = tbRecord(buy, 1e8, [{ token: TOK, sym: 'TOK', amt: 8.9, from: '0xp', to: '0xb' }], 4.8e-6, 0); near(tbMeasured(buy, rec).usd, 480, 1e-6); assert.equal(tbMeasured(buy, rec).exact, true); assert.equal(tbMeasured(buy, rec).amt, 8.9);
  assert.equal(tbMeasured(buy, { ...rec, side: 'sell' }), null, 'its record shows the opposite'); ok('a loan or an arbitrage is dropped; a sale paid out elsewhere stays; an unread one is marked');

  // ---- 3.4887 WETH sold for 1,061,921,548 PLS while PLS was $0.00000495; the day's middle price was $0.00000443 ----
  const pls = (t, px, usd = 500) => ({ ...sw(W, DAI, usd / px, 0, 0, usd, t), tx: 'p' + t }), day = [...Array.from({ length: 30 }, (_, i) => pls(50000 + i * 100, 4.43e-6)), ...[10, 20, 30, 40, 60].map((t) => pls(t, 4.95e-6)), pls(35, 9e-6, 1)];
  const sale = { tx: '0xdda9', who: '0x50db', t: 35, t0: WETH, t1: W, s0: 'WETH', s1: 'WPLS', a0In: 3.488735884, a0Out: 0, a1In: 0, a1Out: 1061921548 }, at = tbPlsAt(day);
  near(tbTrades([sale], tbPlsFromPieces(day))[0].usd, 4704, 1, 'before'); near(tbTrades([sale], at)[0].usd, 5256, 2, 'at the time'); near(at(52000), 4.43e-6, 1e-12); near(at(0), 4.43e-6, 1e-12); near(at(1e9), 4.43e-6, 1e-12);
  assert.equal(tbPlsAt([], 5e-6)(9), 5e-6); assert.equal(tbPlsAt([])(9), 0); near(tbPlsAt([pls(5, 4e-6)])(1), 4e-6, 1e-12); ok('a sale is worth what PLS was worth then');

  // ---- names ----
  assert.equal(forkLabel(EHEX.toUpperCase().replace('0X', '0x'), 'HEX'), 'eHEX'); assert.equal(forkLabel(HEX, 'HEX'), 'HEX'); assert.equal(forkLabel(PDAI, 'DAI'), 'pDAI'); assert.equal(forkName(EHEX, 'HEX'), 'HEX', 'eHEX is no fork copy'); assert.equal(forkLabel('', 'X'), 'X'); ok('eHEX is named by its address');

  // ---- money flow ----
  assert(!TB_COINS.includes(PDAI) && [...LIQ_KNOWN].every((c) => c === PDAI || TB_COINS.includes(c)), 'the well-known coins, without pDAI');
  const P = (id, a, b, r0, r1) => [id, { id, token0: { id: a, symbol: a === EHEX ? 'HEX' : a.slice(2, 6) }, token1: { id: b, symbol: b.slice(2, 6) }, reserve0: String(r0), reserve1: String(r1) }];
  const px = tbFlowPx([P('1', W, DAI, 1e9, 5000), P('2', W, USDC, 1e3, 900), P('3', WETH, W, 10, 4e9), P('4', WETH, DAI, 1, 1), P('5', PDAI, DAI, 5e9, 5e9)].map((x) => x[1])); near(px[W], 5e-6, 1e-15); near(px[WETH], 2000, 1e-6); assert.equal(px[PDAI], undefined); assert.equal(px[TOK], undefined); assert.equal(tbFlowPx([]), null);
  // The real case: USDT in the pool went from 78,000 to 14,000 with 200 added as liquidity, so 64,200 went out in trades. Trades of $250+ alone had said 128,122; for pWBTC they had said "in" when it was out.
  const was = new Map([P('a', TOK, USDT, 1000, 78000), P('b', WETH, W, 100, 4e10), P('c', TOK, ODD, 1e6, 1e6), P('d', TOK, PDAI, 1, 5e9)]), now = new Map([P('a', TOK, USDT, 5600, 14000), P('b', WETH, W, 90, 4.4e10), P('c', TOK, ODD, 5e6, 1e3), P('d', TOK, PDAI, 9, 1e9)]);
  const rows = tbFlowNet(was, now, new Map([['a', [10, 200]]]), px); assert.deepEqual(rows.map((r) => [r.token, Math.round(r.net)]), [[WETH, 20000], [TOK, -64200]], 'PLS and dollars have no row; pools of two little-known tokens, or of pDAI, say nothing');
  // by a second way: every trade added up. 100 trades in and out of one pool, with liquidity added halfway
  { let r = [1e8, 2e10], t0 = [...r], net = 0, add = [0, 0]; for (let i = 0; i < 100; i++) { if (i === 50) { add = r.map((x) => x * 0.1); r = r.map((x) => x * 1.1); } if (i % 3) { const dx = 1e7 * (i + 1), dy = r[0] - r[0] * r[1] / (r[1] + dx * 0.9971); net += dx * px[W]; r = [r[0] - dy, r[1] + dx]; } else { const dy = 2e4 * (i + 1), dx = r[1] - r[0] * r[1] / (r[0] + dy * 0.9971); net -= dx * px[W]; r = [r[0] + dy, r[1] - dx]; } }
    const got = tbFlowNet(new Map([P('z', TOK, W, ...t0)]), new Map([P('z', TOK, W, ...r)]), new Map([['z', add]]), px); assert(Math.abs(net) > 1000); near(got[0].net, net, 0.01, 'the pools\' change and the trades one by one'); }
  assert.deepEqual(tbFlowNet(new Map(), new Map([P('n', TOK, W, 5, 1e9)]), new Map([['n', [5, 1e9]]]), px), [], 'a new pool: its first money is liquidity, not buying');
  assert.equal(tbFlowNet(new Map([P('n', TOK, W, 5, 1e9)]), new Map(), new Map([['n', [-3, -7e8]]]), px).length, 0, 'money and coins both went out: too close to call, no row'); assert.deepEqual(tbFlowNet(new Map([P('n', TOK, W, 5, 1e9)]), new Map([P('n', TOK, W, 4.9, 1.0001e9)]), new Map(), px), [], 'under $1,000: no row');
  assert.equal(tbFlowNet(new Map([P('n', TOK, W, 5, 1e9)]), new Map([P('n', TOK, W, 'x', 1e9)]), new Map(), px), null, 'an unreadable figure: nothing rather than a guess');
  assert.equal(tbFlowNet(new Map([P('e', EHEX, W, 1e7, 1e9)]), new Map([P('e', EHEX, W, 1e6, 2e9)]), new Map(), px)[0].sym, 'eHEX');

  // reading it: one pool filled during the day, one emptied, a liquidity record outside the day, and every kind of failure
  const service = (o = {}) => async (u, q) => {
    if (o.fail && o.fail.test(q)) return null;
    if (/_meta/.test(q)) return { a: [{ transaction: { block: '100' } }], b: [{ transaction: { block: '200' } }], p: [P('1', W, DAI, 1e9, 5000)[1]], _meta: { block: { timestamp: o.stopped ? 1000 : 86400 } } };
    if (/id_in/.test(q)) return { p: [/number: 100/.test(q) ? P('new', TOK, W, 10, 1e6)[1] : P('gone', ODD, W, 9e6, 10)[1]] };
    if (/k0_0/.test(q)) return /number: 100/.test(q) ? { k0_0: [P('1', W, DAI, 1e9, 5000)[1]], k0_1: [P('gone', ODD, W, 100, 6e8)[1]] } : { k0_0: [P('1', W, DAI, 1e9, 5000)[1]], k0_1: [P('new', TOK, W, 1, 7e8)[1]] };
    return { e: /mints/.test(q) ? [{ pair: { id: 'new' }, amount0: '0', amount1: '100000000', transaction: { block: '150' } }, { pair: { id: 'new' }, amount0: '0', amount1: '5e8', transaction: { block: '100' } }, { pair: { id: 'new' }, amount0: '0', amount1: '5e8', transaction: { block: '201' } }] : [] };
  };
  const got = await tbFlowRead(service(), ['v2'], 0, 86400); assert.deepEqual(got.rows.map((r) => [r.token, Math.round(r.net)]), [[TOK, 2995], [ODD, -3000]]); assert.equal(got.pools, 3);
  for (const fail of [/_meta/, /k0_0[^]*number: 100/, /id_in/, /mints/, /burns/]) assert.equal(await tbFlowRead(service({ fail }), ['v2'], 0, 86400), null, 'part of it unread: ' + fail);
  assert.equal(await tbFlowRead(service({ stopped: true }), ['v2'], 0, 86400), null, 'the records stopped hours ago'); ok('money flow is what the pools gained and lost, less liquidity, and nothing at all when part of it is unread');

  // ---- saved reports ----
  global.tbFlowNote = (n) => `pools ${n}`; const { whaleRepRows, whaleRepFlowNote } = require('../js/17-whales.js');
  const old = { at: 1, buys: { real: [{ usd: 9, sym: 'HEX' }] }, sells: { real: [] }, flowIn: [{ sym: 'pWBTC', tok: TOK, net: 20500 }], flowOut: [] }, fresh = { ...old, flowIn: undefined, flow: { pools: 500, in: [{ sym: 'WETH', tok: WETH, net: 52000 }], out: [{ sym: 'pDAI', tok: PDAI, net: -25900 }] } };
  assert.deepEqual(whaleRepRows(old, 'flow'), []); assert.equal(whaleRepRows(old, 'buy').length, 1, 'an old report still opens'); assert.match(whaleRepFlowNote(old, 0), /before the change/); assert.match(whaleRepFlowNote({ ...old, flow: null }, 0), /couldn’t be read/);
  assert.deepEqual(whaleRepRows(fresh, 'flow').map((x) => [x.sym, x.usd]), [['WETH', 52000], ['pDAI', -25900]]); assert.equal(whaleRepFlowNote(fresh, 2), 'pools 500'); ok('an old saved report opens and never shows its old flow figures');

  // ---- the Token check names the money the trades card names ----
  { Object.assign(global, { formatCompactUsd: (v) => '$' + Math.round(v / 1000) + 'K', PDAI_OUT: 460000 }); const { liqItem } = require('../js/11b-contract-check.js');
    const a = liqItem(860000, { totalLiq: 1210000, top: { dex: 'PulseX' }, allPools: [] }), b = liqItem(860000, { totalLiq: 1390000, top: { dex: 'PulseX' }, allPools: [] }); assert.match(a.text, /\$1210K, \$860K of it/); assert.match(b.text, /\$1390K/); assert(a.money && a.lvl === 'ok'); assert.equal(liqItem(0, undefined), null); assert.equal(liqItem(5000, { totalLiq: 5000 }).lvl, 'danger'); ok('one money figure on the page'); }
  console.log('whale-truth: all checks passed');
})().catch((e) => { console.error(e); process.exitCode = 1; });
