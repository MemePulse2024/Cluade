// The Whale board's lists hold the day's real biggest trades. On 1 Jan 2027 the live list lacked a buy of $8,250 and a sell of $10,376 because the answer
// with their pieces was cut off at 1,000, and three top buys the daily report had found on other exchanges. Run: node test/whale-board.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const A = (c) => '0x' + c.repeat(40), X = (i) => '0x' + String(i).padStart(64, '0'), ok = (m) => console.log('  ✔ ' + m);
Object.assign(global, { localStorage: { getItem: () => null, setItem: () => {} }, cleanLabel: (v) => String(v || ''), isTradeTarget: () => false, state: { tokens: [] } });
const { whaleRepTrades, whaleRepJoin } = require('../js/17-whales.js');
const W = A('a'), DAI = A('d'), T = A('1'); Object.assign(global, { PLS_NATIVE: W, STABLE_TOKENS_SET: new Set([DAI]), FORK_COPIES: {} }); const core = require('../js/17a-whale-core.js');
(async () => {
  // ---- a full answer is asked again in halves ----
  const now = Math.floor(Date.now() / 1000), pair = { token0: { id: T, symbol: 'T' }, token1: { id: W, symbol: 'WPLS' } }, piece = (i, buy, usd, who = '0xbot') => ({ transaction: { id: X(i) }, timestamp: String(now - 500), from: who, amountUSD: String(usd), amount0In: buy ? '0' : '5', amount0Out: buy ? '5' : '0', amount1In: buy ? String(usd / 1e-5) : '0', amount1Out: buy ? '0' : String(usd / 1e-5), pair });
  const day = [...Array.from({ length: 48 }, (_, i) => Array.from({ length: 40 }, (_, k) => piece(i, k % 2, 300))).flat(), piece(90, true, 8250, '0xreal')]; let gecko = true, graph = true, asks = 0;
  const ctx = vm.createContext({ Date, Math, console, setTimeout: (f) => setImmediate(f), cleanLabel: global.cleanLabel, PLS_NATIVE: W, STABLE_TOKENS_SET: new Set([DAI]), getTokenMeta: () => ({}), getLivePriceUsd: () => 1e-5, sgUrls: () => ['https://g/pulsexv2'], ...core,
    sgQuery: async (u, q) => { const ids = q.match(/transaction_in:(\[.*?\])/)?.[1]; if (ids) { asks++; if (!graph && asks > 1) return null; } const before = +q.match(/timestamp_lt:(\d+)/)?.[1] || 0;
      return { data: { s: day.filter((x) => (ids ? ids.includes(x.transaction.id) : +x.timestamp < before)).slice(0, 1000).filter((x) => ids || x.transaction.id) } }; },
    geckoFetch: async (u) => (!gecko ? null : { ok: true, json: async () => ({ data: /\/trades/.test(u) ? [] : [{ relationships: { dex: { data: { id: '9mm' } } }, attributes: { address: '0xP', volume_usd: { h24: 9000 } } }] }) }) });
  vm.runInContext(fs.readFileSync(`${__dirname}/../js/17b-top-buys.js`, 'utf8') + ';this.load = tbLoad; this.pieces = tbPiecesOf;', ctx);
  const ids = [...new Set(day.map((x) => x.transaction.id))]; assert.equal((await ctx.pieces('https://g/pulsexv2', ids)).length, day.length, 'every piece, though one answer stops at 1,000'); assert.ok(asks >= 3);
  asks = 0; graph = false; assert.equal(await ctx.pieces('https://g/pulsexv2', ids), null, 'half an answer is no answer'); graph = true; ok('a cut-off answer is asked again in halves');
  // ---- the other exchanges not answering is said ----
  assert.deepEqual([...(await ctx.load(0)).missing], []); vm.runInContext('delete tbCache[0]', ctx); gecko = false; const d = await ctx.load(0); assert.deepEqual([...d.missing], ['The other exchanges']); assert.equal(d.other, 0); ok('other exchanges that didn\'t answer are named');

  // ---- the report's trades join the live list while they are inside the 24 hours ----
  const at = now - 60, x = (i, o) => ({ usd: 6000 - i, sym: 'HEX', tok: T, who: A('b'), tx: X(i), t: now - 9000, exact: true, ...o });
  const saved = whaleRepTrades({ at, buys: { real: [x(1), x(2, { t: now - 90000 }), x(3, { tok: undefined }), x(4, { who: '"><b>' })] }, sells: { real: [x(5, { exact: false })] } }, [now - 86400, now]);
  assert.deepEqual(saved.map((t) => [t.tx, t.side]), [[X(1), 'buy'], [X(5), 'sell']], 'too old, no address (reports before 24 Dec) or not a wallet: left out'); assert.deepEqual(whaleRepTrades(null, [0, 1]), []); assert.deepEqual(whaleRepTrades({}, [0, 1]), []);
  const live = [{ tx: X(7), usd: 9000, exact: true }, { tx: X(5), usd: 100, exact: false }, { tx: X(8), usd: 50, exact: true }], all = whaleRepJoin(live, saved);
  assert.deepEqual(all.map((t) => [t.tx, t.usd]), [[X(7), 9000], [X(1), 5999], [X(5), 5995], [X(8), 50]], 'biggest first, each once, the fuller figure kept'); assert.equal(whaleRepJoin([{ tx: X(1), usd: 7000, exact: true }], saved.slice(0, 1))[0].usd, 7000, 'one measured live stays'); ok('the daily report\'s finds are in the live list');
  console.log('whale-board: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
