// The Wallet page's sums and words, checked on 1 Jan 2027 against the chain. Run: node test/wallet-truth.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'), w = read('12-wallet.js');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
const WPLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', ME = '0x' + 'a'.repeat(40), TAX = '0x' + 'b'.repeat(40), R = '0x' + 'c'.repeat(40), P = '0x' + 'd'.repeat(40);
const T = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', WD = '0x7fcf532c15f0a6db0bd6d0e038bea71d30d808c7d98cb3bf7268a95bf5081b65', DP = '0xe1fffcc4923d04b559f4d29a8bfc6cda04eb5b0d3c460751c2402c5c5cc9109c';
const pad = (a) => '0x' + a.slice(2).padStart(64, '0'), hex = (v) => '0x' + BigInt(v).toString(16);
const tr = (tok, a, b, v) => ({ address: tok, topics: [T, pad(a), pad(b)], data: hex(v) }), un = (by, v) => ({ address: WPLS, topics: [WD, pad(by)], data: hex(v) }), wr = (by, v) => ({ address: WPLS, topics: [DP, pad(by)], data: hex(v) });
const c = vm.createContext({ PLS_NATIVE: WPLS, TOPIC_TRANSFER: T, TOPIC_WITHDRAWAL: WD, TOPIC_DEPOSIT: DP, hexToBig: (h) => BigInt(h || 0), console });
vm.runInContext(cut(w, 'function walletUnwraps', 'const PX_ROUTERS') + cut(w, 'function walletPnl(trades)', '// Did this buy line up') + cut(w, 'function walletKind(', 'function walletSay') + cut(w, 'function walletDate', '// ---------- the Wallet page') +
  ';this.u = walletUnwraps; this.got = walletGotPls; this.pnl = walletPnl; this.read = walletRead; this.date = walletDate; this.kind = walletKind;', c);

// ---- a token that sells its own tax for PLS inside your sale (0x99bfb1de…: 500M "808" sold for WETH was listed as a sale for 956,976 PLS) ----
t('the token\'s own sale is not yours', () => {
  const own = [tr(TAX, TAX, P, 99999999), tr(WPLS, P, R, 1435463), un(R, 1435463), wr(R, 318991), wr(R, 159496)];
  assert.deepEqual({ ...c.u([...own, tr(TAX, ME, TAX, 20), tr(TAX, ME, P, 380)], ME) }, { wOut: 0n, wIn: 0n });
  assert.equal(c.u([tr(TAX, ME, TAX, 19), un(TAX, 20), un(TAX, 25), tr(TAX, ME, P, 3957)], ME).wOut, 0n, 'fee pieces can leave first: the biggest piece counts');
  assert.equal(c.u([...own, tr(TAX, ME, P, 380), tr(WPLS, P, R, 5000), un(R, 5000)], ME).wOut, 5000n, 'what comes after it is yours');
  assert.equal(c.u([tr(TAX, ME, R, 100), un(R, 7), un(R, 8)], ME).wOut, 15n); assert.equal(c.u([wr(R, 9)], ME).wIn, 9n, 'a buy with PLS: nothing leaves as a token');
});
t('an aggregator\'s fee is not yours either (0xae1b4857…: 9,939,479 unwrapped, 9,914,630 received)', () => {
  const E = 10n ** 18n, gas = 5n * E, est = 9939479n * E, before = 1000n * E, after = before + 9914630n * E - gas;
  assert.equal(c.got(est, before, after, gas), 9914630n * E); assert.equal(c.got(est, before, before - gas, gas), 0n, 'none of it came');
  assert.equal(c.got(est, null, after, gas), est, 'old balances not available'); assert.equal(c.got(est, before, before + est / 2n, gas), est, 'another payment in the same block: keep what the transaction says'); assert.equal(c.got(est, before, before + est * 3n, gas), est);
});

// ---- a trade nobody can value is unknown, never a cost of $0 (one wallet: RF bought for "$0", so its sale was all profit) ----
const B = (usd, amt, time) => ({ time, usd, buyTok: 'x', buySym: 'X', buyAmt: amt, sellTok: 'y', sellSym: 'Y', sellAmt: 1 }), S = (usd, amt, time) => ({ time, usd, sellTok: 'x', sellSym: 'X', sellAmt: amt, buyTok: 'z', buySym: 'Z', buyAmt: 1 });
const pnl = (list) => c.pnl(list.slice().reverse()).x;                       // newest first, as the app keeps them
t('unknown cost: no profit made up', () => { const x = pnl([B(0, 100, 1), S(50, 100, 2)]); assert.equal(x.realized, 0); assert.equal(x.known, 0); assert.equal(x.blind, 50); assert.equal(x.unk, 1); });
t('part known, part not', () => { const x = pnl([B(10, 100, 1), B(NaN, 100, 2), S(40, 200, 3)]); assert.equal(x.realized, 10); assert.equal(x.known, 20); assert.equal(x.blind, 20); });
t('a sale nobody can value takes its cost with it', () => { const x = pnl([B(10, 100, 1), S(0, 50, 2)]); assert.equal(x.qty, 50); assert.equal(x.cost, 5); assert.equal(x.realized, 0); assert.equal(x.sells, 0); });
t('such a trade reads "value unknown"', () => { const d = vm.createContext({ formatCompactUsd: (v) => '$' + v }); vm.runInContext(cut(w, 'const tradeWorth', '\n') + ';this.f = tradeWorth;', d); assert.equal(d.f({ usd: 0 }), 'value unknown'); assert.equal(d.f({ usd: 3 }), '$3'); });

// ---- the address box ----
t('an address, also out of a link', () => { const A = '0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39'; for (const s of [A, ` ${A}\n`, `https://scan.pulsechain.com/address/${A}?tab=txs`, `pulsechain:${A}`, A.slice(2)]) assert.equal(c.read(s).addr, A.toLowerCase(), s); });
t('half an address says how much is missing', () => assert.match(c.read('0x' + 'a'.repeat(38)).say, /40 characters after 0x\. This one has 38/));
t('a private key or recovery words are never kept', () => { for (const s of ['a'.repeat(64), '0x' + 'b'.repeat(64), 'one two three four five six seven eight nine ten eleven twelve']) { const r = c.read(s); assert.equal(r.addr, undefined); assert.equal(r.wipe, true); assert.match(r.say, /[Nn]ever/); } });
t('a transaction link is not an address', () => assert.equal(c.read('https://scan.pulsechain.com/tx/0x' + 'c'.repeat(64)).addr, undefined));
t('a token or a contract is told apart from a wallet', () => {
  Object.assign(c, { cleanLabel: (s, m = 16) => String(s).slice(0, m) || '?', walletSym: (a, s) => s, apvText: () => 'HEX' });
  assert.equal(c.kind(ME, '0x', '0x').contract, false); assert.equal(c.kind(ME, '0xef0100' + 'a'.repeat(40), '0x').contract, false, 'a wallet that only points to some code'); assert.deepEqual({ ...c.kind(ME, '0x6080', '0x01') }, { addr: ME, contract: true, sym: 'HEX' }); assert.equal(c.kind(ME, '0x6080', null).sym, '');
});
t('another token called HEX or DAI shows its address', () => {
  const H = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', d = vm.createContext({ FORK_COPIES: {}, state: { tokens: [{ address: H, symbol: 'HEX' }] }, EHEX_ADDR: '0xe', cleanLabel: (s, m) => String(s).slice(0, m), passesFor: (a, s) => (s === 'DAI' ? { sym: 'DAI' } : null) });
  vm.runInContext(cut(w, 'const walletSym', '\n') + ';this.f = walletSym;', d); assert.equal(d.f('0xf598cb1e', 'DAI'), 'DAI 0xf598'); assert.equal(d.f(H, 'x'), 'HEX'); assert.equal(d.f('0xf598cb1e', 'LOVE'), 'LOVE');
});
t('a token\'s own name can\'t carry code into the page', () => assert.match(w, /buySym: cleanLabel\(t\.symbol\)/));

// ---- a source that does not answer: never a total made of half the tokens without saying so ----
t('the price site is down: "at least", with what is missing by name', () => {
  const d = vm.createContext({ ww: {}, LIQ_KNOWN: new Set(['0xhex']), cleanLabel: (s, m) => String(s).slice(0, m), walletSym: (a, s) => s }); vm.runInContext(cut(w, 'function walletGap', 'const wSign') + ';this.f = walletGap;', d);
  const T = (address, symbol, unread, native) => ({ address, symbol, amount: 5, unread, native });
  assert.equal(d.f({ at: 0, tokens: [] }), null); assert.equal(d.f({ at: 1, tokens: [T('0xa', 'A', false)] }), null);
  assert.deepEqual({ ...d.f({ at: 1, tokens: [T('0xa', 'A', true), T('0xb', 'B', true), T('0xc', 'C', true), T('0xd', 'D', true), T('0xhex', 'HEX', true)] }) }, { n: 5, say: 'HEX, A, B and 2 more' });
  assert.deepEqual({ ...d.f({ at: 1, noPls: true, tokens: [] }) }, { n: 1, say: 'PLS' });
  assert.match(w, /gap \? 'at least ' : ''/); assert.match(w, /!H\.all|H\.all && \(H\.old \|\| !walletGap\(\)\)/); assert.match(read('12b-wallet-watch.js'), /t\.unread = .*!read\.has\(t\.address\)/);
});

t('WPLS is not a second PLS in the list', () => {
  const P = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', d = vm.createContext({ PLS_NATIVE: P, walletSym: () => 'PLS', ww: { at: 1, tokens: [{ address: P, native: true, usd: 5 }, { address: P, symbol: 'WPLS', usd: 2 }] } });
  vm.runInContext(cut(w, 'function walletHoldings', '// What today') + ';this.f = walletHoldings;', d); assert.deepEqual([...d.f().list].map((h) => h.symbol), ['PLS', 'WPLS']);
});
t('Swap costs wait for the PLS history', () => assert.match(read('12d-swap-costs.js'), /await plsHistoryReady\(\)/));

// ---- turning into a new year ----
t('1 January: yesterday\'s swap keeps its time', () => { const now = new Date(2027, 0, 1, 12); assert.doesNotMatch(c.date(new Date(2026, 11, 31, 15, 28), now), /2026/); assert.match(c.date(new Date(2026, 9, 1, 15, 28), now), /2026/); });
t('HEX days are UTC days wherever you are', () => {
  const tz = process.env.TZ, H = read('12c-hex-stakes.js'); process.env.TZ = 'America/New_York';
  try { const d = vm.createContext({ Date, process }); vm.runInContext(cut(H, 'const hxDate', '\n') + '\n;this.f = hxDate;', d); assert.equal(d.f(2586), '1 Jan 2027'); } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
});

// ---- Forget ----
t('Forget leaves no address on the device', () => {
  const store = {}, LS = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } }, A = '0x' + '1'.repeat(40), OLD = '0x' + '2'.repeat(40);
  store.pulsesignal_wallet_watch = JSON.stringify({ [A]: {}, [OLD]: {} }); store.pulsesignal_wallet_since = JSON.stringify({ [A]: {}, [OLD]: {} }); store.pulsesignal_pro_wallet = A; store.pulsesignal_pro_wallet_chain = JSON.stringify({ addr: A, trades: [], decimals: {} });
  store.pulsesignal_pro_wallet_sync = JSON.stringify({ addr: A, since: 5, seen: ['tx1'], marks: { tx1: 'ignore' }, others: { [OLD]: { since: 1, seen: [] } } });
  const d = vm.createContext({ localStorage: LS, $: () => null, console, setTimeout, renderPositions: () => {}, renderNativeCanvasChart: () => {}, showToast: () => {}, WW_KEY: 'pulsesignal_wallet_watch', state: { tokens: [], positions: [], tradeLog: [] }, saveState: () => {}, drawChartPriceLines: () => {} });
  vm.runInContext(w + '\n' + read('12k-wallet-since.js').replace(/if \(typeof module[^]*$/, '') + ';renderWalletModal = () => {};', d); vm.runInContext('forgetWallet(false)', d);
  const left = JSON.stringify(store); assert.ok(!left.includes('1111111111') && !left.includes('2222222222'), left); assert.equal(JSON.parse(store.pulsesignal_pro_wallet_sync).marks.tx1, 'ignore', 'what you marked stays');
  vm.runInContext(`wallet.address = '${A}'; syncWalletPositions([]);`, d); assert.equal(vm.runInContext('walletSync.seen.has("tx1")', d), true, 'coming back does not log the same swap twice');
});
t('Escape closes the Forget question and keeps the wallet', () => {
  const on = {}, el = { classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); } }, setAttribute() {}, addEventListener() {} }, d = vm.createContext({ $: () => null, isAddr: () => true, wallet: { address: ME }, walletSync: { marks: {} }, state: { positions: [], tradeLog: [] }, ico: () => '', document: { createElement: () => el, body: { appendChild() {} }, addEventListener: (k, f) => { on[k] = f; } } });
  vm.runInContext(cut(w, 'function openForgetWallet', '\n}\n') + '\n}\nopenForgetWallet();', d); assert.ok(!el.classList.s.has('hidden')); on.keydown({ key: 'Escape' }); assert.ok(el.classList.s.has('hidden')); assert.equal(d.wallet.address, ME);
});
console.log(`wallet-truth: all ${n} checks passed`);
