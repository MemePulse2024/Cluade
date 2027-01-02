// Two tabs of the site, and a wallet that must stay forgotten (js/12m wgrTabs, js/24, js/24b wcForget). Run: node test/wallet-tabs.test.js
// Before (2 Jan 2027): forget a wallet in one tab, and the other tab, still showing it, wrote its address and swaps back; a linked browser wallet brought it back on the next visit.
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

run('wgrHideApply = () => {}; wcForget = (a) => { gone.push(a || "all"); }'.replace('gone', 'globalThis.gone = globalThis.gone || [], globalThis.gone'));
const KEY = 'pulsesignal_wallets', OPEN = 'pulsesignal_pro_wallet', SYNC = 'pulsesignal_pro_wallet_sync', tell = (key, oldValue) => { ctx.E = { key, oldValue, newValue: store[key] ?? null }; run('wgrTabs(E)'); };
const list = (...a) => { store[KEY] = JSON.stringify(a.map((x) => ({ a: x, n: '' }))); };
// a damaged copy of the read swaps stopped the whole page ("trades.map is not a function"); it is read from the chain again
{ const line = src('12-wallet.js').match(/const walletChain = (\(\(\) => \{.*\}\)\(\));/)[1], load = (v) => vm.runInNewContext(`const CHAIN_KEY = 'k'; (${line})`, { localStorage: { getItem: () => v } });
  for (const bad of ['{"addr":"x","trades":5}', 'null', '5', '{"addr', '"x"']) same(load(bad).trades, []); same(load('{"addr":"x","trades":[1]}').trades, [1]); }
// switched while the first wallet's prices were still coming: its own scan then started under the second one's name, and its swaps were saved and counted there
const race = (async () => {
  const H = (n) => '0x' + String(n).padStart(64, '0'), st = {}, c = vm.createContext({ console, setTimeout, clearTimeout, setInterval() {}, $: () => null, document: { querySelectorAll: () => [], querySelector: () => null }, state: { tokens: [], positions: [], tradeLog: [], activePosition: {} }, localStorage: { getItem: (k) => st[k] ?? null, setItem: (k, v) => { st[k] = String(v); }, removeItem: (k) => { delete st[k]; } },
    PLS_NATIVE: PLS, STABLE_TOKENS_SET: new Set([DAI]), isAddr: ctx.isAddr, renderNativeCanvasChart() {}, showToast() {}, saveState() {}, renderPositions() {}, hexToBig: (x) => BigInt(x), priceAgeOk: () => false, getLivePriceUsd: () => 0 });
  vm.runInContext(src('12-wallet.js'), c); const go = (x) => vm.runInContext(x, c); const wait = []; c.wait = wait;
  const swap = (a) => ({ tx: H(a === A ? 1 : 2), time: 1e9, usd: 5, src: 'chain', buyTok: TOK, buyAmt: 1, sellTok: DAI, sellAmt: 5 }); c.swap = swap;
  go(`renderWalletModal = () => {}; plsHistoryReady = async () => {}; plsPricesFor = () => new Promise((r) => wait.push(r)); loadWalletBalances = async () => ({}); loadWalletSwaps = async () => []; rpcBatch = async () => { await new Promise((r) => setTimeout(r, 2)); return ['0xffffff']; }; chainTradesFor = async (a) => { await new Promise((r) => setTimeout(r, 2)); return [swap(a)]; }; syncWalletPositions = () => {}; walletRemember = () => {}; loadAwayTrades = async () => {};`);
  go(`selectWalletAddress('${A}')`); const first = go('refreshWallet(true)'); go(`selectWalletAddress('${B}')`); const second = go('refreshWallet(true)');
  for (let i = 0; i < 20; i++) { wait.splice(0).forEach((r) => r()); await new Promise((r) => setTimeout(r, 3)); } await Promise.all([first, second]);
  assert.equal(go('walletChain.addr'), B); same(go('walletChain.trades.map((t) => t.tx)'), [H(2)], 'only the open wallet\'s own swaps'); same(go('wallet.trades.map((t) => t.tx)'), [H(2)]); assert.ok(!(st.pulsesignal_pro_wallet_chain || '').includes(H(1)));
  // a device where that already happened: the saved list is read once more, and what isn't this wallet's goes
  go(`Object.assign(walletChain, { addr: '${B}', v: 4, lastBlock: 9, old: { '${H(7)}': { tx: '${H(7)}', usd: 1, buyTok: PLS_NATIVE } }, trades: [swap('${A}'), swap('${B}')] }); plsPricesFor = async () => {}; asked = []; chainDecode = async (a, hs) => { asked.push(...hs); const got = hs.filter((h) => h === '${H(2)}').map(() => swap(a)); got.none = []; got.none.other = hs.filter((h) => h !== '${H(2)}'); return got; };`);
  await go('checkOldTrades()'); same(go('walletChain.trades.map((t) => t.tx)'), [H(2)]); same(go('wallet.trades.map((t) => t.tx)'), [H(2)]); same(go('asked'), [H(1), H(2)], 'nothing else is asked for again'); assert.equal(go('walletChain.v'), 5);
})();
// a wallet opened while another one's older buys were being looked up gets its own turn straight away ("still looking for older buys" stood there for 90 seconds)
{ const w = src('12-wallet.js'), f = w.slice(w.indexOf('async function loadAwayTrades'), w.indexOf('\n}\n', w.indexOf('async function loadAwayTrades')) + 3), c = vm.createContext({ wallet: { address: A, revision: 1, pnl: {}, loadedAt: 1 }, walletChain: {}, ww: { tokens: [{ address: TOK, symbol: 'T', away: 'Liberty', usd: 50, amount: 1 }] }, isAddr: () => true, STABLE_TOKENS_SET: new Set(), walletUnread: () => 0, AWAY_TOKENS: 9, AWAY_PAGES: 2, AWAY_TXS: 9, URLSearchParams, cleanLabel: String, asked: [],
    plsHistoryReady: async () => {}, chainDecode: async () => [], mergeAllTrades() {}, renderWalletModal() {}, renderNativeCanvasChart() {}, scanGet: async (p) => { c.asked.push(p.slice(11, 53)); if (c.asked.length === 1) { c.wallet.address = B; c.wallet.revision = 2; c.loadAwayTrades(); } return { items: [] }; } });
  vm.runInContext(f, c); c.loadAwayTrades(); setTimeout(() => same(c.asked, [A, B]), 50); }
// this tab has A open, with three wallets saved; the other one adds, renames and hides
run(`selectWalletAddress('${A}'); wgr.list = [{ a: '${A}', n: '' }, { a: '${B}', n: '' }]`); store[OPEN] = A;
list(A, B, C); tell(KEY); assert.equal(run('wgr.list.length'), 3); store.pulsesignal_hide_amounts = '1'; tell('pulsesignal_hide_amounts'); assert.equal(run('wgrHide.on'), true); delete store.pulsesignal_hide_amounts; tell('pulsesignal_hide_amounts'); assert.equal(run('wgrHide.on'), false);
assert.equal(run('wallet.address'), A, 'each tab keeps its own wallet open');
// a mark made there is not lost when this tab saves
store[SYNC] = JSON.stringify({ addr: B, since: 1, seen: ['s9'], marks: { t9: 'ignore' }, others: {} }); tell(SYNC); run('saveSync()'); assert.equal(JSON.parse(store[SYNC]).marks.t9, 'ignore'); assert.ok(JSON.parse(store[SYNC]).seen.includes('s9'));
// the other tab forgets B, which isn't open here
run(`wgrPut('${B}', { last: { addr: '${B}' } })`); list(A, C); tell(KEY); assert.equal(run('wallet.address'), A); assert.ok(!JSON.stringify([store, Object.keys(idb)]).includes(B)); assert.equal(run(`wgr.kept.has('${B}')`), false);
// it forgets the one open HERE: this tab moves on and writes none of it back
run(`Object.assign(walletChain, { addr: '${A}', trades: [{ tx: 'a1' }], lastBlock: 9 }); walletLast = { addr: '${A}', at: 1 }; wallet.away = { addr: '${A}' }`); delete store[KEY]; store[OPEN] = C; store[SYNC] = JSON.stringify({ addr: C, since: 1, seen: [], marks: {}, others: {} }); tell(SYNC);
tell(KEY); assert.equal(run('wallet.address'), C); run('saveSync(); saveChain()'); assert.ok(!JSON.stringify([store, Object.keys(idb)]).includes(A), 'its address is nowhere on the device'); assert.equal(run('wallet.away'), null);
// it forgets everything
delete store[OPEN]; tell(OPEN, C); assert.equal(run('wallet.address'), ''); run('saveSync()'); assert.ok(!JSON.stringify([store, Object.keys(idb)]).includes(C));
// a browser that can't save: an open wallet is not "forgotten"; a tab that was asleep finds out when it wakes, without a message
run(`selectWalletAddress('${A}'); wgr.saved = null; wgrTabs()`); assert.equal(run('wallet.address'), A); run(`wgr.saved = '${A}'; wgrTabs()`); assert.equal(run('wallet.address'), '');
// forgetting a wallet that isn't open in this tab, but was opened last in another: the next visit must not start with it
run(`selectWalletAddress('${A}'); wgr.list = [{ a: '${A}', n: '' }, { a: '${B}', n: '' }]; wgrSave()`); store[OPEN] = B; run(`wgrForgetOne('${B}')`); assert.equal(store[OPEN], A); assert.ok(run('globalThis.gone.length') > 0, 'WalletConnect\'s own note goes too');

// ---- a browser wallet still linked to this site: asked quietly for its address on a first visit, never after Forget ----
const s24 = fs.readFileSync(__dirname + '/../js/24-connect.js', 'utf8').replace(/if \(typeof module[^]*$/, '');
const visit = async (kept) => {
  const asked = [], later = [], st = { ...kept }, c = vm.createContext({ console, document: { addEventListener() {}, querySelectorAll: () => [] }, navigator: { userAgent: '' }, location: { protocol: 'file:', hash: '' }, addEventListener() {}, dispatchEvent() {}, Event: class {}, matchMedia: () => ({ matches: false }), window: { ethereum: { request: async ({ method }) => { asked.push(method); return [A]; } } },
    $: () => null, setTimeout: (f) => later.push(f), wallet: { address: '', revision: 0 }, isAddr: ctx.isAddr, selectWalletAddress(a) { c.wallet.address = a; }, refreshWallet() {}, showToast() {}, localStorage: { getItem: (k) => st[k] ?? null, setItem: (k, v) => { st[k] = v; }, removeItem: (k) => { delete st[k]; } } });
  vm.runInContext(s24, c); vm.runInContext('bindConnect()', c); later.forEach((f) => f()); await new Promise((r) => setTimeout(r, 5)); return { asked, st, c };
};
(async () => {
  await race; let v = await visit({}); assert.deepEqual(v.asked, ['eth_accounts']); assert.equal(v.st[OPEN], A);
  v = await visit({ pulsesignal_wallet_ask: '1' }); assert.deepEqual(v.asked, [], 'not even asked'); assert.equal(v.st[OPEN], undefined);
  await vm.runInContext('connectWallet(0)', v.c); assert.equal(v.st[OPEN], A); assert.equal(v.st.pulsesignal_wallet_ask, undefined, 'a tap on Connect is how it comes back');
  assert.match(fs.readFileSync(__dirname + '/../js/12-wallet.js', 'utf8'), /removeItem\('pulsesignal_pro_wallet'\); localStorage\.setItem\('pulsesignal_wallet_ask'/);
  // WalletConnect's own storage
  const ls = { '@appkit/connections': `["${A}"]`, 'wagmi.store': '{}', pulsesignal_keep: '1' }, L = new Proxy(ls, { get: (t, k) => (k === 'getItem' ? (q) => t[q] ?? null : k === 'removeItem' ? (q) => { delete t[q]; } : t[k]) }), dbs = [];
  const w = fs.readFileSync(__dirname + '/../js/24b-walletconnect.js', 'utf8'), d = vm.createContext({ localStorage: L, indexedDB: { deleteDatabase: (n) => dbs.push(n) }, location: { protocol: 'https:' } }); vm.runInContext(w, d);
  vm.runInContext(`wcForget('${B}')`, d); assert.equal(Object.keys(ls).length, 3, 'another wallet\'s link is left alone'); vm.runInContext(`wcForget('${A}')`, d); assert.deepEqual(Object.keys(ls), ['pulsesignal_keep']); assert.equal(dbs.length, 1);
  console.log('wallet-tabs: what one tab forgets stays forgotten, in every tab and on the next visit');
})().catch((e) => { console.error(e); process.exitCode = 1; });
