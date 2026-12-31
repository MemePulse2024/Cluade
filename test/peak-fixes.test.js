// The 31 Dec 2026 bug hunt: each case went wrong before its fix. Run: node test/peak-fixes.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const src = (n) => fs.readFileSync(require.resolve('../js/' + n), 'utf8');
const cut = (s, from, to) => { const a = s.indexOf(from), b = s.indexOf(to, a); assert.ok(a >= 0 && b > a, `marker: ${from}`); return s.slice(a, b); };
const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40), TOK = '0x' + 'c'.repeat(40), PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', DAI = '0x' + 'd'.repeat(40), POOL = '0x' + 'e'.repeat(40);

(async () => {
  // ---- a pair's candle opens where the last one closed (PLSX/PLS 15m, 30 Dec, showed a 6% drop nobody traded) ----
  { const c = vm.createContext({ Math }); vm.runInContext(cut(src('04-history.js'), 'function pairCandle', 'function getWplsUsdHourly') + ';this.f = pairCandle;', c);
    const tb = { time: 900, open: 93.5, close: 92, high: 93.5, low: 92, volume: 1 }, q = { open: 1.5, close: 1.4, high: 1.5, low: 1.4 };       // PLS had already moved when the token first traded
    assert.ok(c.f(tb, q).low < 62.4); const k = c.f(tb, q, { time: 0, close: 66 }); assert.equal(k.open, 66); assert.ok(k.low >= 65.7 && k.high === 66, JSON.stringify(k)); }

  // ---- token check: our own connection trouble is not a warning about the token ----
  { const { checkVerdict: v, powerLine } = require('../js/11b-contract-check.js'), L = (...l) => l.map((lvl) => ({ lvl }));
    assert.equal(v(L('caution', 'unread', 'unread', 'unread', 'ok')).text, "1 thing to be careful about, 3 checks couldn't finish");
    assert.deepEqual(v(L('unread', 'ok')), { lvl: 'info', text: "Nothing bad found so far, but 1 check couldn't finish" }); assert.equal(v(L('ok')).text, 'No red flags found'); assert.equal(v(L('danger', 'unread')).lvl, 'danger');
    const k = { verified: true, unread: true }; assert.equal(powerLine('Can mint', k).lvl, 'unread'); assert.equal(powerLine('Can mint', { ...k, roles: true }).lvl, 'danger'); assert.equal(powerLine('Can mint', { ...k, verified: false }).lvl, 'danger'); }

  // ---- a pasted pool address opens the token in it ----
  { let said = '', pair = null; const c = vm.createContext({ state: { tokens: [] }, PLS_NATIVE: PLS, STABLE_TOKENS_SET: new Set([DAI]), isAddr: (x) => /^0x[0-9a-f]{40}$/.test(x), cleanLabel: (x) => x, showToast: (x) => { said = x; }, fetchWithTimeout: async () => ({ ok: true, json: async () => ({ pairs: pair ? [pair] : null }) }) });
    vm.runInContext(cut(src('07c-token-link.js'), 'async function tokenInPool', 'async function tokenListAdd') + ';this.f = tokenInPool;', c);
    pair = { baseToken: { address: PLS, symbol: 'WPLS' }, quoteToken: { address: TOK, symbol: 'ABC' } }; assert.equal(await c.f(POOL), TOK); assert.match(said, /pool's address.*ABC/);
    pair = { baseToken: { address: TOK, symbol: 'ABC' }, quoteToken: { address: DAI, symbol: 'DAI' } }; assert.equal(await c.f(POOL), TOK); pair = null; assert.equal(await c.f(TOK), TOK);
    c.fetchWithTimeout = async () => { throw new Error('offline'); }; assert.equal(await c.f(TOK), TOK); }

  // ---- looking at another wallet keeps what you marked, and never touches this wallet's trades ----
  { const store = {}, c = vm.createContext({ $: () => null, renderNativeCanvasChart() {}, document: { querySelectorAll: () => [] }, state: { tokens: [], positions: [], tradeLog: [] }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } } });
    const done = []; Object.assign(c, { saveState() {}, renderPositions() {}, drawChartPriceLines() {}, alertUser() {}, isAddr: (x) => /^0x[0-9a-f]{40}$/.test(x), done });
    vm.runInContext(src('12-wallet.js'), c); const run = (s) => vm.runInContext(s, c); run('buyOpensTrade = undefined;'.replace(/.*/, ''));
    run(`applyWalletTrade = (t) => { done.push(t.tx); return []; };`); const t = Math.floor(Date.now() / 1000) - 600, look = (a, tx) => run(`wallet.address = '${a}'; syncWalletPositions([{ tx: '${tx}', time: ${t}, src: 'chain' }])`);
    look(A, 't1'); run(`walletSync.marks.t1 = 'ignore'; saveSync()`); look(B, 't2'); look(A, 't1'); look(B, 't2');
    assert.deepEqual([...done], ['t1', 't2'], 'each swap is looked at once'); assert.equal(run('walletSync.marks.t1'), 'ignore'); assert.equal(JSON.parse(store[run('SYNC_KEY')]).marks.t1, 'ignore');
    run(`for (let i = 0; i < 20; i++) { wallet.address = '0x' + String(i).padStart(40, '0'); syncWalletPositions([]); }`); assert.ok(run('Object.keys(walletSync.others).length') <= 8);
    const mine = (p, a) => run(`wallet.address = '${a}'; inThisWallet(${JSON.stringify(p)})`); assert.deepEqual([mine({ wallet: A }, A), mine({ wallet: A }, B), mine({}, B)], [true, false, true]); }

  // ---- one stuck price request doesn't hold back the others ----
  { const s = src('03-market-data.js'), body = cut(s, 'async function refreshQuoteBatch', '// GeckoTerminal fallback'); let painted = 0, free; const state = { selectedAddress: A, marketByAddr: {}, orderflowByAddr: {} };
    const c = vm.createContext({ state, PLS_NATIVE: '0xpls', lastPairs: {}, setTimeout: (f) => setTimeout(f, 5), clearTimeout, fetchDexPairsForToken: (low) => (low === B ? new Promise((r) => { free = r; }) : Promise.resolve([])), pickDexStats: (low) => ({ market: { low }, orderflow: {} }), withExtraPools: (l, p) => p, noteDexLogo() {}, loadExtraPools() {}, followMain() {}, loadVia: async () => {}, renderWatchlist() { painted++; }, renderOrderflowBar() {}, renderSelectedCoinDetail() {} });
    vm.runInContext(body + 'return refreshed.size; }; this.f = refreshQuoteBatch;', c); const all = c.f([A, B, TOK]); await new Promise((r) => setTimeout(r, 40));
    assert.deepEqual(Object.keys(state.marketByAddr), [A, TOK]); assert.equal(painted, 1); free([]); assert.equal(await all, 3);
    // opening the page: the token on screen is drawn the moment it and PLS are in, not after the usual wait; later rounds are drawn together again
    painted = 0; state.marketByAddr = {}; c.PLS_NATIVE = TOK; c.setTimeout = () => 1; const again = c.f([A, B, TOK]); await new Promise((r) => setTimeout(r, 20)); assert.equal(painted, 1); free([]); await again;
    const third = c.f([A, B, TOK]); await new Promise((r) => setTimeout(r, 20)); assert.equal(painted, 1); free([]); await third; }

  // ---- backups from before the rename still open ----
  assert.match(src('14-positions-alerts.js'), /\['Garage369', 'PulseSignal PRO'\]\.includes\(j\.app\)/);
  console.log('peak-fixes: ok');
})().catch((e) => { console.error(e); process.exitCode = 1; });
