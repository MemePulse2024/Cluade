// Several wallets, hidden amounts and swaps as a file (js/12m-wallet-group.js). Run: node test/wallet-group.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const src = (n) => fs.readFileSync(require.resolve('../js/' + n), 'utf8').replace(/if \(typeof module[^]*$/, '');
const W = (c) => '0x' + c.repeat(40), A = W('a'), B = W('b'), C = W('c'), TOK = W('1'), HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', DAI = W('d');
const same = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m);
const store = {}, idb = {};
const ctx = vm.createContext({ console, setTimeout, clearTimeout, setInterval() {}, $: () => null, document: { querySelectorAll: () => [], querySelector: () => null, hidden: false }, state: { tokens: [], positions: [], tradeLog: [], activePosition: {} }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } } });
Object.assign(ctx, { PLS_NATIVE: PLS, HEX_ADDR: HEX, LIQ_KNOWN: new Set(), FORK_COPIES: {}, EHEX_ADDR: W('e'), priceAgeOk: () => true, getLivePriceUsd: () => 0.01, STABLE_TOKENS_SET: new Set([DAI]), isAddr: (x) => /^0x[0-9a-f]{40}$/.test(x), cleanLabel: (v, n) => String(v ?? '').replace(/[<>&"']/g, '').slice(0, n) || '?', renderNativeCanvasChart() {}, showToast() {}, saveState() {}, renderPositions() {}, drawChartPriceLines() {}, alertUser() {}, idbPut: async (k, v) => { idb[k] = v; }, idbGet: async (k) => idb[k], idbDelete: async (k) => { delete idb[k]; } });
for (const f of ['12-wallet.js', '12b-wallet-watch.js', '12c-hex-stakes.js', '12g-liquidity.js', '12k-wallet-since.js', '12n-wallet-stakes.js', '12m-wallet-group.js']) vm.runInContext(src(f), ctx, { filename: f });
const run = (s) => vm.runInContext(s, ctx);
run('renderWalletModal = () => {}; refreshWallet = async () => {}; wwLoad = async () => {}; loadHexStakes = async () => {}; loadLiquidity = async () => {};');

// ---- the list: each address once, ten at most, nothing kept with one wallet ----
run(`wallet.address = '${A}'`);
assert.match(run(`wgrAdd('${A}', '')`).say, /open already/); assert.equal(store.pulsesignal_wallets, undefined, 'one wallet: nothing new is kept');
assert.ok(run(`wgrAdd('${B}', '<b>Savings</b> and a very long name')`).ok); same(run('wgr.list'), [{ a: A, n: '' }, { a: B, n: 'bSavings/b and a' }]);
assert.match(run(`wgrAdd('${B}', 'again')`).say, /already in your list: bSavings/); assert.equal(run(`wgrNameOf('${A}')`), 'Wallet 1');
for (let i = 2; i < 10; i++) assert.ok(run(`wgrAdd('${'0x' + String(i).padStart(40, '0')}', '')`).ok);
assert.match(run(`wgrAdd('${C}', '')`).say, /10 wallets is the most/); assert.equal(run('wgr.list.length'), 10);
same(run(`wgrClean([{ a: '${A}' }, { a: '${A.toUpperCase().replace('0X', '0x')}' }, { a: 'x' }, null, { a: '${B}', n: 5 }])`), [{ a: A, n: '' }, { a: B, n: '5' }]);

// ---- the sum: same token once, each part as the wallet itself shows it ----
const ww = (...t) => ({ at: 5, loading: false, err: '', tokens: t }), tok = (address, symbol, amount, usd, x = {}) => ({ address, symbol, amount, usd, price: usd / amount, liq: 1e6, checks: {}, flags: [], ...x });
const hex = (a, x = {}) => ({ addr: a, at: 5, loading: false, error: '', stakes: [], day: 0, g: null, ...x }), lp = (a, x = {}) => ({ addr: a, at: 5, loading: false, error: '', rows: [], doubt: [], ...x });
const value = (a, w, h, l) => { ctx.T = [a, w, h, l]; return run('wgrValue(...T)'); };
const v1 = value(A, ww(tok(HEX, 'HEX', 1000, 10), tok(TOK, 'ABC', 5, 50), tok(W('2'), 'DUST', 1, 0.4), tok(W('3'), 'FAKE', 9, 900, { scam: true })), hex(A), lp(A)), v2 = value(B, ww(tok(HEX, 'HEX', 3000, 30)), hex(B), lp(B));
assert.equal(v1.sum, 60); assert.equal(v1.scam, 1); same(v1.miss, []);
ctx.P = [{ v: v1 }, { v: v2 }]; const T = run('wgrSum(P)'); assert.equal(T.sum, 90); same(T.list.map((h) => [h.symbol, h.usd, h.amount, h.wallets]), [['ABC', 50, 5, 1], ['HEX', 40, 4000, 2]]);
// not read, half read, still reading: three different things, and none of them is $0
assert.equal(value(A, { at: 0, loading: true, err: '', tokens: [] }, hex(A), lp(A)), null);
assert.ok(value(A, { at: 0, loading: false, err: "Couldn't read this wallet just now.", tokens: [] }, hex(A), lp(A)).bad);
assert.ok(value(A, { ...ww(tok(TOK, 'ABC', 5, 50)), err: "Couldn't read this wallet just now." }, hex(A), lp(A)).bad, 'an older reading is not passed off as today\'s');
assert.equal(value(A, ww(tok(TOK, 'ABC', 5, 50)), hex(B), lp(A)), null, 'the stakes of another wallet are never used');
same(value(A, ww(tok(TOK, 'ABC', 5, 50)), hex(A, { at: 0, error: 'x' }), lp(A, { at: 0, error: 'x' })).miss, ['HEX stakes', 'liquidity pools']);
same(value(A, ww(tok(TOK, 'ABC', 5, 50)), hex(A, { missed: 2 }), lp(A, { capped: true })).miss, ['some HEX stakes', 'some liquidity pools']);

// ---- "at least", and which wallet is missing ----
Object.assign(ctx, { formatCompactUsd: (v) => '$' + v, formatCompactUnits: String, tokenLogoHtml: () => '', timeAgo: () => '' });
run(`wgr.list = [{ a: '${A}', n: 'Mine' }, { a: '${B}', n: 'Savings' }]; wallet.address = '${A}';`); ctx.T = [ww(tok(TOK, 'ABC', 5, 50)), hex(A), lp(A), ww(tok(HEX, 'HEX', 3000, 30)), hex(B), lp(B)];
run(`Object.assign(ww, T[0]); Object.assign(hexStakes, T[1]); Object.assign(lpv, T[2]); { const b = wgrBox('${B}'); b.ww = T[3]; b.hex = T[4]; b.lpv = T[5]; }`);
const page = () => run('wgrAllHtml()').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
assert.match(page(), /\$80/); assert.doesNotMatch(page(), /at least/); assert.match(page(), /Profit isn't added up here/);
run(`wgr.kept.clear(); wgrBox('${B}').ww = { at: 0, loading: false, tokens: [], err: "Couldn't read this wallet just now." }`);
assert.match(page(), /at least \$50/); assert.match(page(), /Savings couldn't be read just now, so nothing from it is counted/); assert.match(page(), /not counted/);

// ---- nothing of one wallet stays behind in another (each of these went wrong before) ----
run(`selectWalletAddress('${A}'); Object.assign(walletChain, { addr: '${A}', trades: [{ tx: 't1' }], old: { t0: { usd: 5 } }, lastBlock: 9 }); selectWalletAddress('${B}')`);
same(run('walletChain.old'), {}, 'older swaps of the first wallet'); run(`selectWalletAddress('${A}')`); same(run('walletChain.old'), { t0: { usd: 5 } }, 'and they are back with the first one');
const held = { address: TOK, wallet: A, walletTx: 't1', qty: 5, qtyLeft: 5, entryPrice: 1, lockedAt: Date.now() }; ctx.state.positions = [held]; ctx.state.activePosition = { [TOK]: held };
Object.assign(ctx, { getTokenMeta: () => ({ symbol: 'ABC' }), T: { tx: 't9', time: Date.now() / 1000, buyTok: TOK, buySym: 'ABC', buyAmt: 7, sellTok: DAI, sellSym: 'DAI', sellAmt: 7, usd: 7, src: 'chain' } });
run(`wallet.address = '${B}'`); assert.match(run('applyWalletBuy(T)').join(' '), /already being tracked for another wallet/); assert.equal(ctx.state.activePosition[TOK], held, 'the first wallet\'s trade is not written over'); ctx.state.positions = []; ctx.state.activePosition = {};
run(`for (let i = 0; i < 20; i++) { wallet.address = '0x' + String(i + 50).padStart(40, '0'); syncWalletPositions([]); } wallet.address = '${A}'; syncWalletPositions([]);`);
run(`wallet.address = '${B}'; syncWalletPositions([]); for (let i = 0; i < 20; i++) { wallet.address = '0x' + String(i + 90).padStart(40, '0'); syncWalletPositions([]); }`);
assert.ok(run(`'${A}' in walletSync.others && '${B}' in walletSync.others`), 'a saved wallet keeps its place in the swap watch however many others you look at');

// ---- forgetting one wallet leaves the other alone ----
run(`selectWalletAddress('${A}'); wgrPut('${A}', { snap: {} }); wgrPut('${B}', { snap: {} })`); store.pulsesignal_wallet_since = JSON.stringify({ [A]: { x: 1 }, [B]: { x: 2 } }); store.pulsesignal_pro_wallet = A; ctx.state.tradeLog = [{ walletTx: 'z' }];
run(`wgrForgetOne('${A}')`);
assert.equal(run('wallet.address'), B); assert.equal(store.pulsesignal_pro_wallet, B); same(JSON.parse(store.pulsesignal_wallet_since), { [B]: { x: 2 } }); assert.equal(store.pulsesignal_wallets, undefined, 'one left: back to how one wallet works');
assert.ok(!JSON.stringify([store, Object.keys(idb)]).includes(A), 'its address is nowhere on the device'); assert.equal(ctx.state.tradeLog.length, 1);

// ---- hidden amounts: every amount, and only amounts ----
const H = (s, b, a) => { ctx.T = [s, b, a]; return run('wgrBlank(...T)'); };
for (const [s, want] of [['$34,575', '$•••'], ['−$1.9K (4.4%) in 24 hours', '−$••• (4.4%) in 24 hours'], ['at least $5.5K in liquidity pools', 'at least $••• in liquidity pools'], ['31.63M HEX', '••• HEX'], ['1,234 PLSX', '••• PLSX'], ['5 HEX', '••• HEX'], ['$0.0₅123', '$•••'], ['12 of 300 HEX', '••• of ••• HEX'], ['Stop 0.01', 'Stop •••'],
  ['306 swaps · Updated 12:12 AM', null], ['Dec 17 05:48 PM', null], ['17 Mar 2026', null], ['2026-12-17', null], ['0x459f…bf0d', null], ['-6.0% 24h', null], ['EVERY TOKEN WORTH $1+', null], ['20 tokens worth under $1', null], ['33 buys, 7 sells', null], ['3561 days left', null]]) assert.equal(H(s), want ?? s);
assert.equal(H('3', 'Swaps to check'), '3'); assert.equal(H('3', 'You hold'), '•••');

// ---- the file: no formulas, plain numbers, no made-up value ----
const cell = (v) => { ctx.T = v; return run('wgrCell(T)'); };
for (const bad of ['=HYPERLINK("http://x")', '+1', '-1', '@SUM(A1)', '\t=1', ' =1', '＝1']) assert.match(cell(bad), /^"'/, bad); assert.equal(cell('a "b"\nc'), '"a ""b"" c"');
for (const [n, s] of [[1e-7, '0.0000001'], [1.5e21, '1500000000000000000000'], [0.1 + 0.2, '0.3'], [NaN, '']]) { ctx.T = n; assert.equal(run('wgrNum(T)'), s); }
ctx.T = [{ tx: '0xA1', time: 1797529735, sellTok: DAI, sellSym: 'DAI', sellAmt: 5, buyTok: TOK, buySym: '=CMD()', buyAmt: 1e-7, usd: 5 }, { tx: '0xa2', time: 1797529735, sellTok: TOK, sellSym: 'ABC', sellAmt: 5, buyTok: HEX, buySym: 'HEX', buyAmt: 1, usd: 7, noPx: true }, { tx: '0xa3', time: 1797529735, sellTok: TOK, sellSym: 'ABC', sellAmt: 5, buyTok: HEX, buySym: 'HEX', buyAmt: 1, usd: 7 }];
const rows = run("wgrCsv(T, { '0xa3': { usd: 7 } })").trim().split('\r\n'); assert.equal(rows.length, 4);
assert.match(rows[1], /^"2026-12-17 \d\d:\d\d:55","DAI",5,"'=CMD\(\)",0\.0000001,5,"dollar coins in the swap, at \$1 each","https:\/\/scan\.pulsechain\.com\/tx\/0xA1"$/);
assert.match(rows[2], /,"","unknown",/); assert.match(rows[3], /,7,"the pools it went through/);

// One read with a stake, a pool and a loan. Independent count: 50 tokens,
// 12 locked, 30 in the pool + 2 rewards + 1 accrued fees, 7 deposited + 2 earned - 40 owed.
const locked = hex(A, { stakes: [{ hearts: 1000n * 10n ** 8n, out: { status: 'active', payout: 200n * 10n ** 8n, back: 400n * 10n ** 8n } }] });
const priced = lp(A, { rows: [{ usd: 30, incUsd: 2, feeUsd: 1 }], apps: { rows: [{ usd: 7, rew: 2, owe: 40 }], miss: [] } });
const net = value(A, ww(tok(TOK, 'ABC', 5, 50)), locked, priced);
assert.equal(net.sum, 64);
ctx.nets = [{ v: net }, { v: v2 }];
assert.equal(run('wgrSum(nets).sum'), 94);
const unavailable = { rows: [{ what: 'loan', app: 'Phiat', usd: null, owe: null, rew: 0 }], miss: [] };
const missing = value(B, ww(), hex(B), lp(B, { apps: unavailable }));
assert.ok(missing.partial);
assert.match(missing.miss.join(' '), /Phiat loan/);
ctx.T = [ww(), hex(A), lp(A, { apps: { rows: [], miss: ['Liquid Loans'] } }), ww(), hex(B), lp(B, { apps: unavailable })];
run(`Object.assign(ww, T[0]); Object.assign(hexStakes, T[1]); Object.assign(lpv, T[2]); { const b = wgrBox('${B}'); b.ww = T[3]; b.hex = T[4]; b.lpv = T[5]; } wgr.list = [{a:'${A}',n:'Mine'},{a:'${B}',n:'Savings'}];wallet.address='${A}'`);
assert.match(page(), /Unavailable/);
assert.doesNotMatch(page(), /\$0|at least/);
run("lpv.apps = { rows: [{usd:1, owe:1.5, rew:0}], miss:[] }");
assert.match(page(), /−\$0\.50/, 'net debt below one dollar is still debt');
assert.doesNotMatch(page(), /at least|−?\$0\b(?!\.)/);
// A pool without a price leaves the total standing; a failed check doesn't. Incomplete readings are asked for less and less often, never every minute for ever.
assert.ok(!value(A, ww(tok(TOK, 'ABC', 5, 50)), hex(A), lp(A, { rows: [{ usd: null }] })).partial);
assert.ok(value(A, ww(tok(TOK, 'ABC', 5, 50)), hex(A), lp(A, { doubt: ['some pools'] })).partial);
assert.deepEqual([0, 1, 2, 3, 4, 5, 50].map((n) => run(`wgrPause(${n})`) / 60e3), [10, 1, 2, 4, 8, 10, 10]);
setTimeout(() => { console.log('wallet-group: all checks passed'); process.exit(0); }, 20);
