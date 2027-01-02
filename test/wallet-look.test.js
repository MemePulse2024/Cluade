// How the Wallet page reads and holds still (look review, 2 Jan 2027). Run: node test/wallet-look.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const src = (n) => fs.readFileSync(require.resolve('../js/' + n), 'utf8').replace(/if \(typeof module[^]*$/, '');
const W = (c) => '0x' + c.repeat(40), A = W('a'), B = W('b'), PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', HEX = '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39';
const el = () => ({ innerHTML: '', textContent: '', classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, querySelector: () => null, setAttribute() {}, scrollIntoView() {}, hidden: false }), els = {};
let drawn = 0;
const ctx = vm.createContext({ console, queueMicrotask, setTimeout: () => 1, clearTimeout() {}, setInterval() {}, $: (id) => els[id] || null, document: { querySelectorAll: () => [], querySelector: () => null, hidden: false, body: { dataset: {} } }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  state: { tokens: [], positions: [], tradeLog: [], activePosition: {}, tradeCurrency: PLS }, PLS_NATIVE: PLS, HEX_ADDR: HEX, PRVX_ADDR: W('7'), USDC_NATIVE: W('8'), KNOWN_PRIMARY_POOLS: {}, LIQ_KNOWN: new Set(), FORK_COPIES: {}, EHEX_ADDR: W('e'), STABLE_TOKENS_SET: new Set([W('d')]), priceAgeOk: () => true, getLivePriceUsd: () => 0.01,
  isAddr: (x) => /^0x[0-9a-f]{40}$/.test(x), cleanLabel: (v, n) => String(v ?? '').slice(0, n), formatCompactUsd: (v) => '$' + v.toFixed(0), formatCompactUnits: (v) => String(v), ico: () => '', tokenLogoHtml: () => '', setHTML: (e, h) => { e.innerHTML = h; }, setText() {}, showToast() {}, saveState() {}, drawChartPriceLines() {}, renderNativeCanvasChart() {}, renderPositions: () => { drawn++; }, idbGet: async () => null, idbPut: async () => true, idbDelete: async () => {} });
for (const f of ['12-wallet.js', '12b-wallet-watch.js', '12c-hex-stakes.js', '12g-liquidity.js', '12k-wallet-since.js', '12n-wallet-stakes.js', '12m-wallet-group.js', '12l-wallet-history.js']) vm.runInContext(src(f).replace(/\nif \(typeof document !== 'undefined' && document\.addEventListener\)[^]*$/, ''), ctx, { filename: f });
const run = (s) => vm.runInContext(s, ctx), text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), folded = (h) => (h.match(/<details[^]*?<\/details>/g) || []).join(''), open = (h) => h.replace(/<details[^]*?<\/details>/g, '');

// ---- the chart's room is there from the first moment, and not for a wallet it will never come for ----
run(`wallet.address = '${A}'; wallet.loading = true; wallet.loadedAt = 0; wallet.error = ''; ww.at = 0; ww.err = ''; ww.tokens = []; whxSoon = () => {};`);
assert.match(run('whxHtml()'), /whx-wait.*half a minute/, 'reading the balances: the room is kept'); assert.match(run('whxHtml()'), /data-whx="30D"/);
run(`ww.at = Date.now(); ww.tokens = [{ address: '${HEX}', symbol: 'HEX', usd: 50, amount: 5, px: 10 }]`); assert.match(run('whxHtml()'), /whx-wait/, 'the swaps are still coming: the room stays');
run('ww.tokens = []'); assert.equal(run('whxHtml()'), '', 'an empty wallet has no line');
run(`ww.err = 'x'; ww.at = 0`); assert.equal(run('whxHtml()'), ''); run(`ww.err = ''; wallet.error = 'x'`); assert.equal(run('whxHtml()'), '', 'nothing came: no empty box under the error');

// ---- what the line leaves out: always said, in a fold that stays open when the page is drawn again ----
run(`wallet.error = ''; wallet.loading = false; wallet.loadedAt = 1; ww.at = Date.now(); ww.tokens = [{ address: '${HEX}', symbol: 'HEX', usd: 50, amount: 5, px: 10 }];
  whx.addr = '${A}'; whx.rec = { ...whxNew(), full: true }; walletExtras = () => ({ hex: null, lp: { n: 1, usd: 900 }, apps: null }); walletParts = () => ({ inIt: [['x']] });
  whxView = () => ({ pts: [{ t: 1.7e9, v: 500 }, { t: 1.7e9 + 86400, v: 100 }], flows: [0, -300], out: [] });`);
let h = run('whxHtml()'); assert.match(open(h), /went out than came in.*Tokens put in pools, stakes or apps count as gone out/, 'said in the open when it explains the figure');
assert.match(folded(h), /What this line leaves out.*Pools, stakes, loans and deposits in apps/); assert.ok(!/<details[^>]* open/.test(h)); run('whx.left = true'); assert.match(run('whxHtml()'), /<details[^>]* open/);
run('whx.rec.full = false'); assert.match(folded(run('whxHtml()')), /great many tokens/);
run('whx.rec.full = true; walletExtras = () => ({})'); assert.equal(folded(run('whxHtml()')), '', 'a wallet with only tokens gets no fold');

// ---- the parts under the total: no loose dots, every one still a button ----
h = run(`walletElsewhereHtml({ inIt: [['$1 in tokens', 'tok'], ['$2 in pools', 'lp']], out: [['HEX stakes', 'hex']] })`);
assert.ok(!h.includes('·')); assert.equal((h.match(/<button/g) || []).length, 3); assert.match(text(h), /Not in this total: HEX stakes/);

// ---- cards with nothing in them are short; the explanation is one tap away ----
els['liquidity-card'] = el(); els['apps-card'] = el();
run(`Object.assign(lpv, { addr: '${A}', at: 1, loading: false, error: '', doubt: [], capped: '', rows: [], apps: null }); renderLiquidity()`); h = els['liquidity-card'].innerHTML;
assert.ok(text(open(h)).length < 70, text(open(h))); assert.match(folded(h), /What we checked[^]*Not included: PHUX/);
run(`lpv.doubt = ['some pools could not be read']; renderLiquidity()`); assert.match(open(els['liquidity-card'].innerHTML), /Not complete: some pools/, 'a gap is never folded away');

// ---- My Trades says the same number of swaps to review as the tile ----
els['positions-card'] = { querySelector: () => ({ textContent: '164 wallet swaps to review' }) }; run('walletUnread = () => 0; walletHoldings = () => ({ list: [] }); unreviewedSwaps = () => Array(111)'); drawn = 0; run('walletCounts()'); assert.equal(drawn, 1);
els['positions-card'] = { querySelector: () => ({ textContent: '111 wallet swaps to review' }) }; run('walletCounts()'); assert.equal(drawn, 1, 'the same number: nothing to draw');
els['positions-card'] = { querySelector: () => null }; run('walletCounts()'); assert.equal(drawn, 2); run('walletUnread = () => 5; walletCounts()'); assert.equal(drawn, 2, 'still reading older swaps: no count anywhere');

// ---- trades found but not valued: said on the tile itself ----
const sold = (p, part) => run(`walletSoldGap({ sold: ${JSON.stringify(p)} }, ${JSON.stringify(part)}).sold[2]`);
assert.equal(sold(['+$1.0K', '', '$55 left out'], ['USDL', '9MM']), '$55 left out; some USDL, 9MM trades not counted'); assert.equal(sold(['+$5', '', ''], ['A', 'B', 'C']), 'some A, B and 1 more trades not counted');
assert.equal(sold(['+$5', '', ''], []), ''); assert.equal(sold(['–', '', 'nothing sold yet'], ['A']), 'nothing sold yet'); assert.equal((src('12-wallet.js').match(/walletSoldGap\(P\)/g) || []).length, 2, 'on the Overview and on Profit & loss');

// ---- small words ----
const blank = (s) => run(`wgrBlank(${JSON.stringify(s)})`);
assert.equal(blank('9MM'), '9MM', '9MM is a name'); assert.equal(blank('9MM V3, deposit 12'), '9MM V3, deposit 12'); assert.equal(blank('19MM'), '•••MM'); assert.equal(blank('$9M'), '$•••'); assert.equal(blank('9 MM'), '••• MM');
run(`walletThinPool = 0; wgrThin = () => ''; wgr.list = [{ a: '${A}', n: 'One' }, { a: '${B}', n: 'Two' }];
  wgrStates = () => [{ a: '${A}', name: 'One', v: { at: 1, tok: 16, sum: 16, miss: ['HEX stakes', 'some liquidity pools'], partial: true, list: Array.from({ length: 16 }, (_, i) => ({ address: '0x' + String(i).padStart(40, '0'), symbol: 'T', usd: 1, amount: 1, liq: 1 })), scam: 0, noMkt: 0 } }]; walletDayHtml = () => '';`);
h = run('wgrAllHtml()'); assert.match(h, /Show 1 more token</); assert.match(h, /Left out of <b>One<\/b>: HEX stakes and some liquidity pools\./);
console.log('wallet look: ok');
