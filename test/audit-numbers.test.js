// Numbers a sceptic would check (audit of 27 Dec 2026). Every case here showed a wrong figure, or a guess as a fact, on a real token
// before its fix. Run: node test/audit-numbers.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const src = (n) => fs.readFileSync(require.resolve('../js/' + n), 'utf8');
const cut = (s, from, to) => { const a = s.indexOf(from), b = to ? s.indexOf(to, a) : s.length; assert.ok(a >= 0 && b > a, `marker: ${from}`); return s.slice(a, b); };
const liq = require('../js/02c-pool-liquidity.js'), WPLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', DAI = '0x6b175474e89094c44da98b954eedeac495271d0f';
const WBTC = '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599', JUNK = '0x45462fc0b9a5ec6047484c2e572c595df386fe61', TOK = '0xc10a4ed9b4042222d69ff0b374eddd47ed90fc1f';
const close = (a, b, e, m) => assert.ok(Math.abs(a - b) < e, `${m}: ${a} vs ${b}`);

(async () => {
  // ---- the price list ----
  const market = src('03-market-data.js'), P = (chainId, a) => ({ chainId, pairAddress: a });
  const list = async (answers) => {
    const asked = [], ctx = vm.createContext({ console, fetchWithTimeout: async (u) => { asked.push(u.includes('/token-pairs/') ? 'here' : 'all'); const a = answers[asked[asked.length - 1]]; if (a === undefined) throw new Error('down'); return { ok: true, json: async () => a }; } });
    vm.runInContext(cut(market, 'const onEthToo', '\n}\n') + '\n}' + ';this.f = fetchDexPairsForToken;', ctx);
    const r = await ctx.f(WBTC).catch(() => null); return { r: r && [...r].map((p) => p.pairAddress), asked };
  };
  assert.deepEqual((await list({ all: { pairs: [P('pulsechain', 'a')] }, here: [P('pulsechain', 'b')] })), { r: ['a'], asked: ['all'] }, 'only on PulseChain: one request');
  assert.deepEqual((await list({ all: { pairs: [P('ethereum', 'x')] }, here: [P('pulsechain', 'b')] })).r, ['b'], 'pWBTC: the 30 places were all Ethereum pools, so it had no price here');
  assert.deepEqual((await list({ all: { pairs: [P('ethereum', 'x'), P('pulsechain', 'a')] } })).r, ['a'], 'second question unanswered: what the first one gave');
  assert.equal((await list({ all: { pairs: [P('ethereum', 'x')] } })).r, null, 'only Ethereum seen and PulseChain unanswered: not "no pools"');
  assert.deepEqual((await list({ all: { schemaVersion: '1', pairs: null } })).r, [], 'answered: it knows no pool');
  assert.equal((await list({})).r, null, 'no answer is not "not listed"');

  // ---- the back-up source's liquidity ----
  const g = vm.createContext({ ...liq, dexName: (x) => x }); vm.runInContext(cut(market, 'const geckoSide', '// PulseChain started as') + ';this.geckoLiq = geckoLiq; this.geckoDex = geckoDex;', g);
  const pool = (b, q, usd, dex = 'pulsex-v2') => ({ attributes: { reserve_in_usd: String(usd) }, relationships: { base_token: { data: { id: 'pulsechain_' + b } }, quote_token: { data: { id: 'pulsechain_' + q } }, dex: { data: { id: dex } } } });
  assert.equal(g.geckoLiq(TOK, pool(TOK, WPLS, 50000)), 50000);
  assert.ok(g.geckoLiq(TOK, pool(TOK, DAI, 15e6)) < 5e5, 'ATROPA against pDAI: not $15M');
  assert.equal(g.geckoLiq(TOK, pool(JUNK, TOK, 9e6)), null, 'against a coin nobody can value: not known'); assert.equal(g.geckoLiq(TOK, null), null);
  assert.equal(g.geckoDex(TOK, pool(TOK, WPLS, 1, '9mm-v3')), '9mm'); assert.equal(g.geckoDex(WPLS, pool(WPLS, DAI, 1, '9mm')), 'PulseX');

  // ---- the selling check ----
  const sell = async ({ dec, px, quote, pairs = [] }) => {
    const ctx = vm.createContext({ contractChecks: {}, console, setTimeout, Date, getLivePriceUsd: (a) => (a === WPLS ? 0.000005 : px), chainDecOf: async () => dec, lastPairs: pairs ? { [WBTC]: pairs } : {}, extraPools: {}, viaTok: {}, loadVia: async () => {}, loadExtraPools: async () => {}, sleep: async () => {}, liqAddr: liq.liqAddr, dexName: () => 'PulseX', state: { selectedAddress: '' }, $: () => null,
      rpcBatch: async (calls) => calls.map((c) => { const d = c.params[0].data.slice(10), amt = BigInt('0x' + d.slice(0, 64)), path2 = d.slice(128, 192).endsWith('2') && d.slice(256, 320).endsWith(WPLS.slice(2)); return path2 ? '0x' + [32n, 2n, amt, quote(amt)].map((x) => x.toString(16).padStart(64, '0')).join('') : '0x'; }) });
    vm.runInContext(src('11c-sell-check.js') + ';this.run = runSellCheck; this.html = sellCheckHtml;', ctx); const r = await ctx.run(WBTC); return { r, html: ctx.html(WBTC) };
  };
  // a deep pool: 1 WBTC (8 decimals) at $131 is 26.2M PLS
  const deep = await sell({ dec: 8, px: 131, quote: (a) => BigInt(Math.floor(Number(a) / 1e8 * 26.2e6 * 0.9971)) * 10n ** 18n });
  assert.ok(deep.r.rows.every((x) => x.loss < 0.01) && deep.r.rows[0].got > 99, `WBTC with its real 8 decimals: ${JSON.stringify(deep.r.rows)}`); assert.match(deep.html, /A cut the token itself takes is only included when recent trades show one/);
  assert.ok((await sell({ dec: null, px: 131, quote: () => 1n })).r.failed, 'decimals unknown: no figure, not a guess of 18');
  assert.match((await sell({ dec: 8, px: 131, pairs: null, quote: (a) => a * 10n ** 13n })).html, /Only PulseX was asked/, 'its list of pools could not be read');
  // B1107DE: a pool with 0.0014 PLS left. "$100 gets $9.97" was the $10 test sale compared with itself
  const S = require('../js/11c-sell-check.js'), empty = S.scSummarise([10, 100, 1000, 10000].map((usd) => ({ usd, got: 7e-9 })));
  assert.ok(empty.every((x) => x.got < 0.01 && x.loss > 0.999), JSON.stringify(empty));
  close(S.scSummarise([{ usd: 10, got: 9.5 }, { usd: 100, got: 95 }, { usd: 1000, got: 95 }, { usd: 10000, got: 95 }])[0].loss, 0.0029, 1e-9, 'a price a few % off is still not called a loss');

  // ---- the safety alarm ----
  const sf = vm.createContext({}); vm.runInContext(cut(src('11-safety.js'), 'function safetyHours', '// The reading, judged') + ';this.f = safetyHours;', sf);
  const now = 1798362000, H = (ago, r0, r1) => ({ t: now - ago * 3600, r0, r1 });
  const old = sf.f([H(25931, 1, 1), H(25932, 1000, 1000)], true, now); assert.deepEqual([old.liqDrop24, old.liqDrop1h, old.pxChange1h].map((x) => x + 0), [0, 0, 0], 'HEXCO: a pull three years ago is not "in the last hour"');
  close(sf.f([H(0.5, 100, 100), H(1.5, 1000, 1000)], true, now).liqDrop1h, 0.9, 1e-9, 'a pull just now still counts');
  close(sf.f([H(5, 100, 100), H(300, 1000, 1000)], true, now).liqDrop24, 0.9, 1e-9, 'a pull after a quiet spell is seen in the day\'s figure'); assert.equal(sf.f([H(5, 100, 100), H(300, 1000, 1000)], true, now).liqDrop1h, 0);
  assert.deepEqual({ ...sf.f([H(1, 1, 1)], true, now) }, {});

  // ---- the token check ----
  Object.assign(global, { LIQ_KNOWN: liq.LIQ_KNOWN, liqAddr: liq.liqAddr, sumLiq: liq.sumLiq, formatCompactUsd: (n) => '$' + n, BURN_ADDRS: new Set(['0x000000000000000000000000000000000000dead']) });
  const { topShare, poolsEmpty, poolPullLine } = require('../js/11b-contract-check.js');
  const fin = topShare([{ address: { hash: '0x000000000000000000000000000000000000dEaD' }, value: '960' }], 1000, 11); close(fin.pct, 0.275, 1e-9, 'Finvesta: 96% burned, so 1.1% of the supply is 27.5% of what is left'); close(fin.burnt, 0.96, 1e-9, 'burned');
  close(topShare([], 1000, 380).pct, 0.38, 1e-9, 'nothing burned: as before'); assert.equal(topShare([], 0, 5), null);
  const left = (q, addr = WPLS) => ({ chainId: 'pulsechain', dexId: 'pulsex', priceUsd: '0.00005649', priceNative: '11.2097', baseToken: { address: TOK }, quoteToken: { address: addr }, liquidity: { base: 0.0001249, quote: q, usd: 0 } });
  assert.equal(poolsEmpty([left(0.0014)]), true, 'emptied: known, not "couldn\'t work out"'); assert.equal(poolsEmpty([left(0.0014, JUNK)]), false); assert.equal(poolsEmpty([]), false); assert.equal(poolsEmpty(undefined), false); assert.equal(poolsEmpty([{ ...left(0), liquidity: undefined }]), false);
  assert.match(poolPullLine({ unread: 'PulseX' }).text, /^Couldn't check just now whether money was ever pulled out of its PulseX pools$/);
  const pull = async (ask) => {
    const ctx = vm.createContext({ console, state: { selectedAddress: TOK }, dxPull: async () => null, mainElsewhere: () => '', primaryPoolOf: () => '0xpool', sgResolvePair: async () => ({ url: 'v1' }), sgUrls: () => ['v1', 'v2'], sgQuery: ask });
    vm.runInContext(cut(src('11b-contract-check.js'), 'function poolPull(', '// liq = the money') + ';this.f = poolPullOf;', ctx); return JSON.parse(JSON.stringify(await ctx.f(TOK)));
  };
  assert.deepEqual(await pull(async () => ({ error: 'down' })), [{ unread: 'PulseX' }], 'PulseX\'s records down: said, not passed over as fine');
  assert.deepEqual(await pull(async (u, q) => ({ data: q.includes('pairDayDatas') ? { d: [], h: [] } : { a: [], b: [] } })), [], 'read, and nothing was pulled');

  // ---- whale trades ----
  global.localStorage = { getItem: () => null, setItem: () => {} }; const { wfFairUsd } = require('../js/17-whales.js');
  const pieces = [{ usd: 64684, amt: 1993.28, other: JUNK }, { usd: 700, amt: 50000, other: WPLS }, { usd: 70, amt: 5000 }];
  const fair = wfFairUsd(pieces, 0.0141); close(fair[0].usd, 28.1, 0.1, '1,993 PCOCK is $28, not $64,684'); assert.ok(fair[0].est); assert.deepEqual(fair.slice(1), pieces.slice(1), 'against PLS: its own figure');
  assert.deepEqual(wfFairUsd(pieces, 0), pieces.slice(1), 'no price to go by: left out, never shown at the made-up figure');
  const wp = async (ask) => { const ctx = vm.createContext({ ...require("../js/02c-pool-liquidity.js"), Date, sgUrls: () => ['v1', 'v2'], sleep: async () => {}, primaryPoolOf: () => '0xpin', sgQuery: ask }); vm.runInContext(cut(src('17-whales.js'), 'const wfPoolCache', '// One piece of a trade') + ';this.f = wfPools;', ctx); return JSON.parse(JSON.stringify(await ctx.f(TOK))); };
  assert.deepEqual(await wp(async (u) => ({ data: { p0: u === 'v1' ? [{ id: '0xA' }] : [] } })), { v1: ['0xa'], v2: [] }, 'no pools on v2 is not "PulseX v2 couldn\'t be read"');
  assert.deepEqual(await wp(async (u) => (u === 'v1' ? { data: { p0: [{ id: '0xA' }] } } : null)), { v1: ['0xa'] }, 'v2 unread: left out, so it is named');

  // ---- balances and amounts use the chain's decimals ----
  const w = src('12-wallet.js'), hash = '0x' + '1'.repeat(64), me = '0x' + 'a'.repeat(40), pad = (a) => '0x' + a.slice(2).padStart(64, '0');
  const dctx = vm.createContext({ console, Date, PLS_NATIVE: WPLS, hexToBig: (h) => BigInt(h || 0), priceUsdAt: (t) => (t === WPLS ? 0.000005 : 131), TOPIC_TRANSFER: '0xt', TOPIC_WITHDRAWAL: '0xw', TOPIC_DEPOSIT: '0xd', walletChain: { decimals: {} }, state: { tokens: [{ address: WBTC }] }, getTokenMeta: () => ({ symbol: 'WBTC', decimals: 18 }), STABLE_TOKENS_SET: new Set(), wplsUsdAt: () => 0.000005, getLivePriceUsd: () => 0,
    rpcBatch: async (calls) => calls.map((c) => (c.method === 'eth_getTransactionByHash' ? { hash, from: me, value: '0x' + (10n ** 24n).toString(16), blockNumber: '0x5' } : c.method === 'eth_getTransactionReceipt' ? { status: '0x1', logs: [{ address: WBTC, topics: ['0xt', pad(JUNK), pad(me)], data: '0x' + (3000000n).toString(16) }] } : c.method === 'eth_getBlockByNumber' ? { timestamp: '0x65' } : '0x8')) });
  vm.runInContext(cut(w, 'const bigToNum', '\n') + '\n' + cut(w, 'function walletUnwraps', '// What each of these') + cut(w, 'async function chainDecode', '\n}\n') + '\n};this.f = chainDecode;', dctx);
  close((await dctx.f(me, [hash]))[0].buyAmt, 0.03, 1e-12, 'an added token is listed as 18 decimals until asked: 0.03 WBTC, not 0.000000000003');
  for (const f of ['17-whales.js', '17c-whale-board.js']) assert.ok(/await chainDecOf\(/.test(src(f)) && !/getTokenMeta\([^)]*\)\.decimals/.test(src(f)), f + ': holders\' balances');

  // ---- how old, and does it try again ----
  const out = {}, bar = vm.createContext({ Date, Math, Number, out }); const of = src('06-orderflow.js');
  assert.match(of, /last known, \$\{old\} min ago/); assert.match(src('05-chart.js'), /priceAgeOk\(tLow\) && \(inUsd \|\| priceAgeOk\(qLow\)\) \? 'Live' : 'last known'/);
  assert.match(src('20-diagnostics.js'), /setInterval\(\(\) => \{ if \(!document\.hidden\) checkSelectedContract\(\); \}, 30000\)/, 'a check that failed is tried again by itself');
  vm.runInContext('lastPairs = {}; away = "9mm"; mainElsewhere = () => away; ' + cut(of, 'const offPulsex', 'async function geckoTape') + ';out.f = offPulsex;', bar);
  assert.equal(out.f(TOK, '0xp'), true, 'no list of pools: its exchange as last known'); bar.lastPairs[TOK] = [{ pairAddress: '0xP', dexId: 'pulsex' }]; assert.equal(out.f(TOK, '0xp'), false);
  console.log('audit-numbers: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
