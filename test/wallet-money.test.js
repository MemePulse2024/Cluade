// Wallet figures that were wrong on real wallets (review of 2 Jan 2027). Run: node test/wallet-money.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), w = read('12-wallet.js'), st = read('12n-wallet-stakes.js'), ww = read('12b-wallet-watch.js');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); }, near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a}, not ${b}`);
const pad = (a) => '0x' + a.slice(2).padStart(64, '0'), hex = (n) => '0x' + BigInt(n).toString(16), E18 = 10n ** 18n;
const WPLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', DAI = '0xefd766ccb38eaf1dfd701853bfce31359239f305', USDC = '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', PDAI = '0x6b175474e89094c44da98b954eedeac495271d0f';
const ME = '0x' + 'a'.repeat(40), P = (n) => '0x' + String(n).repeat(40), X = '0x' + 'd'.repeat(40), Y = '0x' + 'e'.repeat(40), V2 = '0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822';
const VOUCH = '0xd34f5adc24d8cc55c1e832bdf65fffdf80d1314f', VPLS = '0x79bb3a0ee435f957ce4f54ee8c3cfadc7278da0c', USDL = '0x0deed1486bc52aa0d3e6f8849cec5add6598a162', STABLE = new Set([DAI, USDC]);
const S = vm.createContext({ LIQ_KNOWN: new Set([WPLS, DAI, USDC]), pad32: (a) => a.slice(2).padStart(64, '0'), apvCall: (to, data) => ({ to, data }), module: { exports: {} } });
vm.runInContext(st + '\n;this.apps = WST_APPS; this.rec = WST_RECEIPTS; this.T = WST_T; this.dollars = WST_DOLLARS;', S);

(async () => {
  // ---- reading a transaction: what is a sale ----
  const tx = {}, lg = (a, f, t, v) => ({ address: a, topics: ['0xt', pad(f), pad(t)], data: hex(v) }), swap = (a) => ({ address: a, topics: [V2], data: '0x' });
  const put = (n, to, logs, value = 0n) => { const h = '0x' + n.toString(16).padStart(64, '0'); tx[h] = { t: { hash: h, from: ME, to, value: hex(value), input: '0x12', blockNumber: '0x5' }, r: { status: '0x1', logs } }; return h; };
  const px = { [WPLS]: 0.00001, [DAI]: 1, [USDC]: 1 }; let asked = [];
  const c = vm.createContext({ console, Date, setTimeout: (f) => setTimeout(f, 1), PLS_NATIVE: WPLS, hexToBig: (h) => BigInt(h || 0), priceUsdAt: (t) => px[t] || 0, TOPIC_TRANSFER: '0xt', TOPIC_WITHDRAWAL: '0xw', TOPIC_DEPOSIT: '0xd', walletChain: { decimals: { [USDC]: 6 } }, state: { tokens: [] }, getTokenMeta: () => ({}), STABLE_TOKENS_SET: STABLE,
    forkLabel: (a, s) => s, cleanLabel: (s) => s, apvText: () => 'T', KNOWN_PRIMARY_POOLS: {}, FEE_SWAPS: new Set([V2]), WST_APPS: S.apps, WST_RECEIPTS: S.rec, corePastUsd: async (t, s, pool) => { asked.push([t, pool]); return c.busy ? null : t === PDAI ? 0.003 : 0; },
    rpcBatch: async (q) => q.map(({ method: m, params: [a] }) => (m === 'eth_getTransactionByHash' ? tx[a].t : m === 'eth_getTransactionReceipt' ? tx[a].r : m === 'eth_getBlockByNumber' ? { timestamp: '0x65' } : a.data === '0x313ce567' ? '0x12' : '0x')) });
  vm.runInContext(cut(w, 'const bigToNum', '\n') + '\n' + cut(w, 'function routeWorth', '\n}\n') + '\n}\n' + cut(w, 'function walletUnwraps', '// What each of these') + cut(w, 'async function chainDecode', '\n}\n') + '\n}\n;this.f = chainDecode;', c);
  const one = async (h) => { const r = await c.f(ME, [h], true); return r[0] || (r.none.includes(h) ? 'not a swap' : 'unread'); };

  // 1.02 billion VOUCH staked, 4,058 vPLS of waiting reward paid out on the spot: was "sold for $9.85", a loss of $30,000
  const VST = '0x1e6ea7b288a6b07ec5efe4b28b1059d5643bcbba';
  assert.equal(await one(put(1, VST, [lg(VOUCH, ME, VST, 1021521679n * E18), lg(VPLS, P(5), ME, 4058n * E18)])), 'not a swap', 'staking');
  assert.equal(await one(put(2, '0xa09bb56b39d652988c7e7d3665aa7ec7308bbf09', [lg(USDL, '0x' + '0'.repeat(40), ME, 1800n * E18)], 10n ** 27n)), 'not a swap', 'a loan: PLS locked, USDL borrowed');
  assert.equal(await one(put(3, '0x7bfd406632483ad00c6edf655e04de91a96f84bc', [lg(USDL, ME, '0x7bfd406632483ad00c6edf655e04de91a96f84bc', 5000n * E18), lg(DAI, P(5), ME, E18)])), 'not a swap', 'a stability pool deposit that pays out what was waiting');
  assert.equal(await one(put(4, P(7), [lg(USDC, ME, P(7), 29250n * 10n ** 6n), lg('0x82ef9a75218a2bb3fa8f428dd07d813c935970c9', '0x' + '0'.repeat(40), ME, 29250n * 10n ** 6n)])), 'not a swap', 'a Phiat deposit: its receipt is not a purchase');
  // handing USDL in for PLS at the loan contract is a real exchange
  assert.notEqual(await one(put(5, '0xd79bfb86fa06e8782b401bc0197d92563602d2ab', [lg(USDL, ME, '0x' + '0'.repeat(40), 100n * E18), lg(DAI, P(5), ME, 99n * E18)])), 'not a swap');

  // somebody else's transaction is neither this wallet's swap nor an unread one: it is named, so that a list it got into can drop it
  { const h = put(90, P(7), [lg(USDC, ME, P(1), 10n ** 6n), lg(X, P(1), ME, E18)]); tx[h].t.from = P(9); const r = await c.f(ME, [h], true); assert.equal(r.length, 0); assert.ok(!r.none.includes(h)); assert.deepEqual([...r.none.other], [h]); }

  // two dollar coins paid for one token are one price; for two tokens they are two trades
  let t = await one(put(6, P(7), [lg(USDC, ME, P(1), 5383n * 10n ** 6n), lg(DAI, ME, P(2), 597n * E18), lg(X, P(1), ME, 10n * E18), swap(P(1)), swap(P(2))]));
  assert.equal(t.usd, 5980); assert.equal(t.sellAmt, 5980); assert.equal(t.buyTok, X);
  t = await one(put(7, P(7), [lg(X, ME, P(1), 10n * E18), lg(USDC, P(1), ME, 300n * 10n ** 6n), lg(DAI, P(2), ME, 200n * E18), swap(P(1)), swap(P(2))])); assert.equal(t.usd, 500, 'paid out in two'); assert.equal(t.sellTok, X);
  t = await one(put(8, P(7), [lg(USDC, ME, P(1), 300n * 10n ** 6n), lg(DAI, ME, P(2), 200n * E18), lg(X, P(1), ME, 10n * E18), lg(Y, P(2), ME, 10n * E18), swap(P(1)), swap(P(2))])); assert.equal(t.usd, 300, 'two purchases: $500 is the price of neither');
  t = await one(put(9, P(7), [lg(USDC, ME, P(1), 100n * 10n ** 6n), lg(DAI, P(2), ME, 101n * E18), swap(P(1)), swap(P(2))])); assert.equal(t.usd, 100, 'dollars to dollars'); assert.equal(t.sellAmt, 100); assert.equal(t.buyAmt, 101);

  // 3,000,000 of a token sold for another, 35% of it through PLS pools, neither with a price of its own: scaled up, not "no idea"
  const part = (n, sell, buy) => put(n, P(7), [lg(sell, ME, P(1), 1050000n * E18), lg(WPLS, P(1), P(3), 130000000n * E18), lg(sell, ME, P(2), 1950000n * E18), lg(buy, P(2), ME, 33n * E18), swap(P(1)), swap(P(2))]);
  near((await one(part(10, X, Y))).usd, 1300 * 3 / 1.05, 0.01, 'route');
  // pDAI on a side: its own price that day, from its own pool (one such sale of 3M pDAI said $99 instead of about $10,000)
  near((await one(part(11, PDAI, X))).usd, 9000, 0.01, 'pDAI that day'); assert.deepEqual(asked.at(-1), [PDAI, '0xae8429918fdbf9a5867e3243697637dc56aa76a1']);

  // the price records are too busy to answer: to be read again, never kept as a swap worth $0
  c.busy = true; asked = []; assert.equal(await one(part(12, PDAI, X)), 'unread'); assert.equal(asked.length, 2, 'asked twice'); c.busy = false;
  { const d = vm.createContext({ KNOWN_PRIMARY_POOLS: { h: '0xP' }, sgResolvePair: async () => d.info, sgQuery: async () => d.ans, priceUsdAt: () => 2 }); vm.runInContext(cut(w, 'async function corePastUsd', '\n}\n') + '\n}\n;this.f = corePastUsd;', d);
    d.info = null; assert.equal(await d.f('h', 1e6), null, 'nobody answered'); d.info = { url: 'u', t0: 'h', t1: 'p' }; d.ans = { error: 'http 429' }; assert.equal(await d.f('h', 1e6), null, 'busy');
    d.ans = { data: { p: [] } }; assert.equal(await d.f('h', 1e6), 0, 'answered: no record'); d.ans = { data: { p: [{ reserve0: 10, reserve1: 5 }] } }; assert.equal(await d.f('h', 1e6), 1); d.info = { none: true }; assert.equal(await d.f('h', 1e6), 0); }

  // ---- the first figure, from PulseX's own records ----
  { const m = vm.createContext({ PLS_NATIVE: WPLS, STABLE_TOKENS_SET: STABLE, cleanLabel: (s) => s }); vm.runInContext(cut(w, 'const PLS_PRICE_FROM', '// Average-cost') + ';this.f = mergeWalletTrades;', m);
    const leg = (i, a, ai, b, bo) => ({ id: `t-${i}`, timestamp: 1.8e9, amountUSD: '0', amount0In: String(ai), amount0Out: '0', amount1In: '0', amount1Out: String(bo), transaction: { id: 't' }, pair: { token0: { id: a, symbol: 'A' }, token1: { id: b, symbol: 'B' } } });
    assert.equal(m.f([leg(0, USDC, 5383, X, 9), leg(1, DAI, 597, X, 1)])[0].usd, 5980, 'one purchase');
    assert.equal(m.f([leg(0, USDC, 300, X, 10), leg(1, DAI, 200, Y, 5)])[0].usd, 300, 'two purchases in one transaction'); }

  // ---- what a token that was sold on long ago is worth to you now: nothing, also when a price is missing somewhere ----
  { const r = vm.createContext({ PLS_NATIVE: WPLS, STABLE_TOKENS_SET: STABLE, priceAgeOk: () => true, getLivePriceUsd: () => 1, walletPx: () => 1, wallet: { balances: {}, pnl: { [X]: { tok: X, qty: 100, cost: 1000, realized: 0, buys: 1, sells: 0 } } }, ww: { at: 1, err: 'Some balances or prices are unavailable.', allRead: true, tokens: [] } });
    vm.runInContext(cut(w, 'function walletPnlRows', '\n}\n') + '\n};this.f = walletPnlRows;', r);
    assert.equal(r.f().heldU, 0, 'one price missing: the balances were read, and this one is gone'); r.ww.allRead = false; assert.equal(r.f().heldU, -900, 'balances missing: not known, as before');
    assert.match(ww, /allRead = false; return null/);
    // a contract that refuses to say its decimals has answered: not a token that can be counted, and no reason to call the whole wallet incomplete
    const q = vm.createContext({ PULSECHAIN_RPCS: ['a'], RPC_WAIT: 9, rpcSlow: new Map(), setTimeout, clearTimeout, fetchWithTimeout: async () => ({ ok: true, json: async () => [{ id: 1, result: '0x12' }, { id: 2, error: { code: -32000, message: 'execution reverted' } }, { id: 3, error: { message: 'too many requests' } }] }) });
    vm.runInContext(cut(w, 'const rpcOwnError', '\n') + '\n' + cut(w, 'function rpcBatch', '// hex wei') + ';this.f = rpcBatch;', q);
    const a = await q.f([{}, {}]); assert.equal(a[1], null); assert.ok(a.no.has(1)); assert.ok(!(await q.f([{}, {}, {}])).no?.has(2), 'a busy server is not an answer');
    assert.match(ww, /r\.no\?\.has\(k\)\)\) own\[t\] = -1/); }

  // ---- money in and out on the chart: a token that lost everything that day is not valued at yesterday's price ----
  { const h = vm.createContext({ STABLE_TOKENS_SET: STABLE, module: { exports: {} }, LIQ_KNOWN: new Set(), TOPIC_TRANSFER: '', formatCompactUsd: (v) => '$' + Math.round(v) }); vm.runInContext(read('12l-wallet-history.js').replace(/^const on = /m, 'const on_ = ') + ';this.L = whxLine; this.W = whxWords;', h);
    const b = (x, p) => ({ b: { x, [DAI]: 3600 }, p: { x: p, [DAI]: [1, 1e9] } }), marks = [{ t: 1, ...b(1130537, [7.2e-6, 106]) }, { t: 2, ...b(9.8e12, [1.06e-14, 0.0055]) }], L = h.L(marks, { t: 3, b: { x: 9.8e12, [DAI]: 3600 }, p: { x: 1e-15, [DAI]: 1 }, usd: { [DAI]: 3600 } }, []);
    near(L.flows.reduce((s, f) => s + Math.abs(f), 0), 0, 1, 'it said $31.86M came in');
    const W = (a, z, f) => h.W({ pts: [{ t: 0, v: a }, { t: 86400, v: z }], flows: [0, f], out: [] });
    assert.deepEqual([W(6289, 51370, 44577).say, W(6289, 51370, 44577).cls], ['▲ +$45081', ''], 'a deposit is not a 717% gain'); assert.match(W(1000, 1200, 20).say, /20\.0%/); assert.equal(W(1000, 1200, 20).cls, 'up'); assert.equal(W(181, 64, -116).cls, '', 'money sent out is not a loss'); }

  // ---- app dollars in the wallet itself ----
  assert.match(ww, /WST_DOLLARS\.has\(t\.address\) \? Math\.min\(1, p\.usd\)/); assert.ok(S.dollars.has(USDL));
  console.log('wallet-money: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
