// The second round of the 27 Dec 2026 audit (PUL-149): each case showed a wrong figure before its fix.
// Run: node test/audit-fixes.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const src = (n) => fs.readFileSync(require.resolve('../js/' + n), 'utf8');
const cut = (s, from, to) => { const a = s.indexOf(from), b = to ? s.indexOf(to, a) : s.length; assert.ok(a >= 0 && b > a, `marker: ${from}`); return s.slice(a, b); };
const near = (a, b, m, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${m}: ${a} vs ${b}`);
const WPLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', TOK = '0x' + 'c'.repeat(40), DAI = '0x' + 'd'.repeat(40), ME = '0x' + 'a'.repeat(40), POOL = '0x' + 'b'.repeat(40), TAX = '0x' + 'e'.repeat(40);
const pad = (a) => '0x' + a.slice(2).padStart(64, '0'), hex = (n) => '0x' + BigInt(n).toString(16), word = (n) => BigInt(n).toString(16).padStart(64, '0');

(async () => {
  // ---- candles against PLS: high goes with high, low with low ----
  { const c = vm.createContext({ Math }); vm.runInContext(cut(src('04-history.js'), 'function pairCandle', 'function getWplsUsdHourly') + ';this.f = pairCandle;', c);
    // the token holds 100 PLS all day while PLS itself swings 40% in dollars: there is no wick
    const k = c.f({ time: 1, open: 100, close: 100, high: 120, low: 80, volume: 5 }, { open: 1, close: 1, high: 1.2, low: 0.8 });
    near(k.high, 100, 'no wick nobody traded'); near(k.low, 100, 'no wick nobody traded'); assert.equal(k.volume, 5);
    const m = c.f({ time: 1, open: 100, close: 130, high: 130, low: 100, volume: 1 }, { open: 1, close: 1, high: 1.5, low: 0.5 });
    assert.ok(m.high >= m.close && m.low <= m.open, 'the body always fits inside the candle'); }

  // ---- a chart that stopped following the price says so ----
  { const c = vm.createContext({}); vm.runInContext(cut(src('05b-price-trust.js'), 'const chartBehind', '\n') + ';this.f = chartBehind;', c);
    assert.equal(c.f(null), false); assert.equal(c.f({ gap: 0.05, late: 40 }), false, 'a quiet token is not behind');
    assert.equal(c.f({ gap: 0.4, late: 0 }), false, 'a fast move the next candle will show'); assert.equal(c.f({ gap: 0.4, late: 5 }), true); assert.equal(c.f({ gap: 90, late: 0 }), true, 'MAKER: 7.1 on the chart, 0.07 real'); }

  // ---- the tape: PulseX v1 and v2 number their swaps the same way ----
  { const row = { id: '0xabc-0', timestamp: '9', transaction: { id: '0xabc' } };
    const c = vm.createContext({ TAPE_PAGE: 100, TAPE_PRIO: 1, sgUrls: () => ['https://g/pulsex', 'https://g/pulsexv2'], sgState: { bad: new Set() }, sgQuery: async () => ({ data: { swaps: [row] } }), wfPieceFromSwap: (x) => x, Math, JSON, Promise, Array, Number });
    vm.runInContext(cut(src('06-orderflow.js'), 'async function readTape', '// Pieces -> rows') + ';this.f = readTape;', c);
    const r = await c.f(TOK, [POOL]); assert.equal(new Set(r.pieces.map((p) => p.id)).size, 2, 'both halves of a split trade are kept'); }

  // ---- tokens that keep a cut of every trade ----
  { const c = vm.createContext({ TOPIC_TRANSFER: '0xddf2', hexToBig: (h) => BigInt(h || 0), Map, Date, Promise, console });
    const s = src('11b-contract-check.js'), swapT = /FEE_SWAP = '(0x[0-9a-f]+)'/.exec(s)[1];
    vm.runInContext(`const FEE_SWAP = '${swapT}';` + cut(s, 'const FEE_SWAPS', '\n// The ten biggest wallets') + ';Object.assign(this, { tradeFee, usualFee, feeLine, measuredFee });', c);
    const T = (f, t, v, a = TOK) => ({ address: a, topics: ['0xddf2', pad(f), pad(t)], data: hex(v) }), S = (...w) => ({ address: POOL, topics: [swapT, pad(ME), pad(ME)], data: '0x' + w.map(word).join('') });
    near(c.tradeFee([T(POOL, ME, 1000), S(5, 0, 0, 1000)], TOK).buy, 0, 'no cut');
    // pTGC: 4% shown as transfers, 5% really taken (the pool's own figure)
    near(c.tradeFee([T(POOL, TAX, 40), T(POOL, ME, 950), S(5, 0, 0, 1000)], TOK).buy, 0.05, 'a buy', 1e-6);
    near(c.tradeFee([T(ME, TAX, 50), T(ME, POOL, 950), S(0, 950, 5, 0)], TOK).sell, 0.05, 'a sale', 1e-6);
    assert.equal(c.tradeFee([T(POOL, ME, 1000), S(5, 0, 0, 1000), S(5, 0, 0, 1000)], TOK).buy, null, 'one pool used twice in a trade: not guessed');
    // Liberty and 9mm (V3 records: each side's change, minus = left the pool)
    const V3 = '0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67', neg = (n) => (2n ** 256n - BigInt(n)).toString(16), S3 = (a, b) => ({ address: POOL, topics: [V3, pad(ME), pad(ME)], data: '0x' + [a, b].map((x) => (x < 0 ? neg(-x) : x.toString(16)).padStart(64, '0')).join('') }), W2 = '0x' + '9'.repeat(40);
    near(c.tradeFee([T(POOL, ME, 950), S3(5, -1000)], TOK).buy, 0.05, 'a V3 buy that lost 5% on the way', 1e-6);
    const lib = c.tradeFee([T(ME, POOL, 100000), T(POOL, TAX, 25), T(POOL, W2, 25), S3(-5, 100000)], TOK); assert.equal(lib.buy, null, 'the exchange\'s own fee on a sale is not a 50% tax on buys (LEND, 28 Dec 2026)'); near(lib.sell, 0, 'and not a tax on sales');
    assert.equal(c.usualFee([{ buy: 0.05, sell: null }]), null, 'one trade proves nothing');
    const five = Array.from({ length: 5 }, () => ({ buy: 0.05, sell: 0.04 })), u = c.usualFee(five); assert.deepEqual([u.buy, u.sell], [0.05, 0.05], 'the burned slice counts on sales too');
    assert.equal(c.usualFee([...five.slice(0, 1), ...Array.from({ length: 5 }, () => ({ buy: 0, sell: 0 }))]).buy, 0, 'one odd trade is not a tax');
    assert.equal(c.feeLine({ buy: 0, sell: 0 }, true), null, 'named in the code but nothing taken: not a warning');
    assert.match(c.feeLine({ buy: 0.05, sell: 0.05 }).text, /about 5% each time/); assert.equal(c.feeLine({ buy: 0.2, sell: 0.2 }).lvl, 'danger');
    assert.match(c.feeLine({ buy: 0.05, sell: null }).text, /too few recent sales/); assert.match(c.feeLine(null, true).text, /couldn't be measured/); assert.equal(c.feeLine(null, false), null);
    let asks = 0; c.feeRead = async () => { asks++; return asks === 1 ? null : { buy: 0, sell: 0 }; };
    assert.equal(await c.measuredFee(TOK), null); assert.ok(await c.measuredFee(TOK), 'a failed measurement is tried again'); await c.measuredFee(TOK); assert.equal(asks, 2, 'a good one is shared'); }

  { const c = vm.createContext({ contractChecks: { t: { fee: { sell: 0.05 } }, u: {} }, sellChecks: { t: { rows: [{ got: 100, loss: 0 }] }, u: { rows: [{ got: 100, loss: 0 }] } } });
    vm.runInContext(cut(src('11c-sell-check.js'), 'const scCut', 'const scAsked') + ';this.f = scRows;', c);
    near(c.f('t')[0].got, 95, 'the sale table takes the cut off'); near(c.f('t')[0].loss, 0.05, 'and counts it as lost'); assert.equal(c.f('u')[0].got, 100); assert.equal(c.f('x'), undefined); }

  // ---- and the backtest counts it ----
  { const M = require('../js/08b-backtest-machine.js'), R = require('../js/08f-bt-any.js'), res = { t0: 0 };
    const c = vm.createContext({}); vm.runInContext(cut(src('08b-backtest-machine.js'), 'const RP_FEE', '// route for a token') + ';this.f = rpHopFee;', c); assert.ok(M && res);
    near(c.f({}, { pool: 'own', in: 'quo' }), 0.0029, 'plain'); near(c.f({ cut: { buy: 0.05, sell: 0.1 } }, { pool: 'own', in: 'quo' }), 1 - 0.9971 * 0.95, 'buy'); near(c.f({ cut: { buy: 0.05, sell: 0.1 } }, { pool: 'own', in: 'tok' }), 1 - 0.9971 * 0.9, 'sale');
    near(c.f({ cut: { buy: 0.05, sell: 0.05 } }, { pool: 'pls', in: 'quo' }), 0.0029, 'the PLS swap on the way has no cut'); near(c.f({ cut: { unknown: true } }, { pool: 'own', in: 'quo' }), 0.0029, 'unknown');
    assert.match(R.rpRiskLines({ cut: { buy: 0.05, sell: 0.05 } })[0].title, /about 5% of every trade/); assert.match(R.rpRiskLines({ cut: { unknown: true } })[0].text, /couldn't measure/); assert.equal(R.rpRiskLines({ cut: null }).length, 0); }

  // ---- older wallet swaps, read from their own transactions ----
  { const w = src('12-wallet.js'), one = 10n ** 18n, H = (n) => '0x' + String(n).repeat(64), lg = (a, f, t, v) => ({ address: a, topics: ['0xt', pad(f), pad(t)], data: hex(v) });
    const tx = {
      // "buy exactly 10 DAI": sent 40,000 PLS, 34,746 used, the rest handed back
      [H(1)]: { t: { hash: H(1), from: ME, value: hex(40000n * one), input: '0xfb3bdb41', blockNumber: '0x5' }, r: { status: '0x1', logs: [{ address: WPLS, topics: ['0xd'], data: hex(34746n * one) }, lg(DAI, POOL, ME, 10n * one)] } },
      [H(2)]: { t: { hash: H(2), from: ME, value: '0x0', input: '0x12', blockNumber: '0x5' }, r: { status: '0x1', logs: [lg(DAI, ME, TAX, one), lg(POOL, TAX, ME, one)] } },   // joining a pool
      [H(3)]: { t: { hash: H(3), from: ME, value: '0x0', input: '0x12', blockNumber: '0x5' }, r: { status: '0x0', logs: [] } }                                                      // failed
    };
    const c = vm.createContext({ console, Date, PLS_NATIVE: WPLS, hexToBig: (h) => BigInt(h || 0), priceUsdAt: (t) => (t === WPLS ? 0.000005 : 1), TOPIC_TRANSFER: '0xt', TOPIC_WITHDRAWAL: '0xw', TOPIC_DEPOSIT: '0xd', walletChain: { decimals: {} }, state: { tokens: [] }, getTokenMeta: () => ({}), STABLE_TOKENS_SET: new Set([DAI]), wplsUsdAt: () => 0.000005, getLivePriceUsd: () => 0, forkLabel: (a, s) => s, cleanLabel: (s) => s, apvText: () => 'DAI', abiText: () => 'DAI',
      rpcBatch: async (calls) => calls.map((q) => (q.method === 'eth_getTransactionByHash' ? tx[q.params[0]].t : q.method === 'eth_getTransactionReceipt' ? tx[q.params[0]].r : q.method === 'eth_getBlockByNumber' ? { timestamp: '0x65' } : q.params[0].data === '0x313ce567' ? '0x12' : q.params[0].data === '0x0dfe1681' ? (q.params[0].to === POOL ? pad(DAI) : '0x') : '0x')) });
    vm.runInContext(cut(w, 'const bigToNum', '\n') + '\n' + cut(w, 'function walletUnwraps', '// What each of these') + cut(w, 'async function chainDecode', '\n}\n') + '\n}\n' + cut(w, 'function fixOldTrade', '\n}\n') + '\n};this.f = chainDecode; this.fix = fixOldTrade;', c);
    const out = await c.f(ME, [H(1), H(2), H(3)]); assert.equal(out.length, 1); near(out[0].sellAmt, 34746, 'only the PLS used was spent', 1e-6); near(out[0].buyAmt, 10, 'got', 1e-9);
    assert.deepEqual([...out.none].sort(), [H(2), H(3)], 'joining a pool and a failed transaction are not swaps');
    const fix = c.fix({ usd: 100, sellTok: 'a', sellAmt: 5, buyTok: 'b', buyAmt: 1 }, { usd: 0, sellTok: 'a', sellAmt: 10, buyTok: 'b', buyAmt: 2 }); assert.equal(fix.usd, 200, 'only half the route was on PulseX: its value is scaled to the real amount');
    assert.equal(c.fix({ usd: 100, sellTok: 'a', sellAmt: 5 }, { usd: 7, sellTok: 'a', sellAmt: 10 }).usd, 7, 'the chain\'s own dollar side wins'); }

  // ---- busiest today: both sides of a pool traded ----
  { Object.assign(global, require('../js/02c-pool-liquidity.js')); global.cleanLabel ||= (v) => v; global.forkLabel ||= () => ''; const { moversFrom } = require('../js/07d-popular.js');
    const HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', PLSX = '0x95b303987a60c71504d99aa1b13b4da07b0790ab';
    const p = (n, b, bs, q, qs, vol) => ({ chainId: 'pulsechain', pairAddress: '0x' + n, baseToken: { address: b, symbol: bs }, quoteToken: { address: q, symbol: qs }, priceUsd: '1', priceNative: '1', volume: { h24: vol }, liquidity: { usd: 4e5, base: 2e5, quote: 2e5 } });
    const a = p(1, PLSX, 'PLSX', WPLS, 'WPLS', 70000), b = p(2, HEX, 'HEX', PLSX, 'PLSX', 50000), { list } = moversFrom([a, b, b], new Set([HEX, PLSX, WPLS])), by = Object.fromEntries(list.map((t) => [t.sym, t.vol]));
    assert.equal(by.PLSX, 120000, 'PLSX showed $73K of about $220K'); assert.equal(by.HEX, 50000, 'a pool seen twice counts once'); assert.ok(!list.some((t) => t.addr === WPLS)); }

  // ---- whale scorecard: a crumb bought by a contract call is not a buy ----
  { const { tbScoreOf } = require('../js/17a-whale-core.js'), r = tbScoreOf([{ token: 'a', amt: 10, usd: 100, t: 1 }, { token: 'a', amt: 10, usd: 0.0001, t: 2 }], { a: 11 }); assert.equal(r.n, 1); near(r.ret, 0.1, 'not +1,000,000%'); }

  // ---- reports held by quiet hours arrive whole ----
  { const { heldSummary } = await import('../supabase/functions/alerts-check/notify.mjs'), title = /REPORT\s*=/.test(fs.readFileSync(require.resolve('../supabase/functions/alerts-check/notify.mjs'), 'utf8'));
    assert.ok(title); const body = '1. HEX $5,000\n2. PLSX $4,000', m = heldSummary([{ title: '🐋 Daily whale report', body }, { title: 'HEX above $1' }]);
    assert.ok(m.body.includes(body), 'the whole report, not just its title'); assert.match(m.title, /1 alert$/); assert.ok(m.body.includes('• HEX above $1'));
    assert.ok(Buffer.byteLength(heldSummary([{ title: '🐋 Daily whale report', body: 'HEX $5,000 🐋\n'.repeat(400) }]).body) <= 3500, 'still fits in one message'); }

  // ---- whales: one bot can't fill the list, and a wallet nobody could check is never called real ----
  { const { tbDistinct } = require('../js/17a-whale-core.js'), t = (who, token, usd) => ({ who, token, usd, tx: who + token + usd });
    assert.deepEqual(tbDistinct([t('bot', 'H', 9), t('bot', 'H', 8), t('bot', 'P', 7), t('ann', 'H', 6), t('', 'H', 5), t('', 'H', 4), t('bob', 'H', 3)], 5).map((x) => x.usd), [9, 7, 6, 5, 4]);
    const c = vm.createContext({ Set, Map, Promise, Number, Math, sgUrls: () => ['v1', 'v2'], tbWindow: () => [0, 86400], fetchWithTimeout: async () => ({ ok: true, json: async () => ({ transactions_count: c.life }) }),
      tbBotReason: require('../js/17a-whale-core.js').tbBotReason, sgQuery: async (u) => { if (c.down && u === 'v2') throw new Error('down'); return { data: { s: [] } }; } });
    vm.runInContext(src('17b-top-buys.js'), c); c.life = 300; const trade = { tx: 'x', token: 'H', side: 'buy', t: 5 }, box = () => ({ wallets: new Map() });
    assert.equal((await c.tbWallet('w', trade, 0, box())).lifetime, 300); c.down = true; await assert.rejects(c.tbWallet('w', trade, 0, box()), /couldn't be read/);
    c.life = 30000; assert.match((await c.tbWallet('w', trade, 0, box())).bot, /30,000 transactions/); }

  // ---- "7 days" means seven days ago, not the close of a daily candle up to a day later ----
  { const now = Date.now() / 1000, bars = (len, n, back) => Array.from({ length: n }, (_, i) => { const time = now - back + i * len; return { time, open: time, close: time + len }; });
    const c = vm.createContext({ Date, USDC_NATIVE: 'U', PLS_NATIVE: 'P', state: { marketByAddr: { a: { change24h: 21 }, p: { change24h: 10 } } }, liveRec: { log: null }, isCoreToken: (x) => x === 'a', getTokenMeta: () => ({ symbol: 'HEX' }), getPairSpotPrice: () => now, derivePairBars: (a, q, tf) => c.have[tf] && { bars: c.have[tf] } });
    vm.runInContext(cut(src('15-strength-risk.js'), 'function pctBack', 'function computeStrength') + ';this.f = pctBack;', c);
    const off = (have, days) => { c.have = have; const then = now / (c.f('a', 'q', days * 86400) / 100 + 1); return Math.abs(then - (now - days * 86400)) / 3600; };
    const daily = bars(86400, 40, 39.9 * 86400), hourly = bars(3600, 200, 199.5 * 3600);
    assert.ok(off({ '1h': hourly, '1D': daily }, 7) < 1, 'hourly candles used when they reach back far enough'); assert.ok(off({ '1h': hourly, '1D': daily }, 30) <= 12.1, 'the nearer end of the day');
    assert.equal(c.f('a', 'q', 90 * 86400), null, 'not enough history');
    c.have = {}; c.getPairSpotPrice = () => 3; near(c.f('a', 'p', 86400), 10, 'up 21% in dollars while PLS is up 10%', 1e-6); assert.equal(c.f('x', 'p', 86400), null); assert.equal(c.f('a', 'p', 7 * 86400), null, 'record not loaded');
    const day = new Date((Math.round((Date.now() / 1000 - 7 * 86400) / 86400) - 1) * 86400e3).toISOString().slice(0, 10); c.liveRec.log = { days: { [day]: { HEX: { close: 4 }, PLS: { close: 2 } } } };
    near(c.f('a', 'p', 7 * 86400), 50, 'from the recorded closes', 1e-6); near(c.f('a', 'u', 7 * 86400), -25, 'in dollars', 1e-6); assert.equal(c.f('x', 'p', 7 * 86400), null, 'a token that only shares the name is not looked up'); }

  console.log('audit-fixes: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
