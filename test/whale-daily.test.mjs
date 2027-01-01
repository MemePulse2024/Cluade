// The daily whale report's message: top buys and sells, money flow, bridge, honest notes.
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { buildReport, reportText } from '../supabase/functions/whale-daily/report.mjs';
import { awayPools } from '../supabase/functions/whale-daily/away.mjs';
let n = 0; const ok = async (name, fn) => { await fn(); n++; console.log('  ✔ ' + name); };
const r = { at: Date.UTC(2026, 11, 19, 19, 7) / 1000, n: 300, missing: [],
  buys: { real: [{ usd: 6294, sym: 'pDAI', who: '0x400555468cccae1c1b7dc3955319cd4b0f037a52' }, { usd: 5000, sym: 'PRVX', who: '0xb1add52b00000000000000000000000000c4a3' }], bots: 1 },
  sells: { real: [{ usd: 3900, sym: 'PLSX', who: '0xfe0a00000000000000000000000000000000a78d' }], bots: 0 },
  flow: { pools: 500, in: [{ sym: 'pDAI', net: 24700 }], out: [{ sym: 'WETH', net: -7600 }] }, bridge: { in: 232100, out: 130700 } };
const t = reportText(r, 'https://site/');
await ok('top buys and sells, numbered, with short wallets', () => {
  assert.match(t, /🏆 Top buys \(real wallets\)\n1\. \$6\.3K pDAI · 0x4005…7a52\n2\. \$5\.0K PRVX/);
  assert.match(t, /🔻 Top sells \(real wallets\)\n1\. \$3\.9K PLSX · 0xfe0a…a78d/);
});
await ok('money flow and the bridge', () => {
  assert.match(t, /💸 Money in: pDAI \+\$24\.7K/); assert.match(t, /🚪 Money out: WETH −\$7\.6K/);
  assert.match(t, /🌉 Bridge from Ethereum: \$232\.1K in · \$130\.7K out \(net \+\$101\.4K\)/);
});
await ok('honest notes: bots left out, not advice, a link', () => {
  assert.match(t, /1 bigger trade by bot-like wallets left out/); assert.match(t, /not advice/); assert.match(t, /https:\/\/site\//);
  assert.match(t, /Sat 19 Dec/);
});
await ok('missing data is said, empty lists say so, short enough for Telegram', () => {
  const m = reportText({ ...r, missing: ['PulseX v2'], sells: { real: [], bots: 0 }, bridge: null, flow: null }, 'x');
  assert.match(m, /⚠ PulseX v2 didn't fully answer/); assert.match(m, /🔻 Top sells \(real wallets\)\nnone found/);
  assert.doesNotMatch(m, /Bridge|Money in/); assert.doesNotMatch(reportText({ ...r, flow: { pools: 500, in: [], out: [] } }, 'x'), /Money in/);
  assert.doesNotMatch(reportText({ ...r, flow: undefined, flowIn: [{ sym: 'WBTC', net: 20500 }], flowOut: [] }, 'x'), /Money in|WBTC/, 'the old way of measuring is never shown');
  assert(t.length < 1500);
});
await ok('says which exchanges it covers, or that the others couldn\'t be read', () => {
  const m = reportText({ ...r, away: { pools: 38, dexes: ['9mm', 'Liberty', 'Unnamed'] } }, 'x');
  assert.match(m, /^Last 24 hours on PulseChain/); assert.match(m, /Covers PulseX and 38 of the busiest pools on 9mm, Liberty and others\./); assert.doesNotMatch(m, /⚠/);
  assert.match(reportText({ ...r, away: { pools: 3, dexes: ['Liberty'] } }, 'x'), /pools on Liberty\./);
  const none = reportText({ ...r, away: null }, 'x');
  assert.match(none, /^Last 24 hours on PulseX/); assert.match(none, /⚠ PulseX only: trades on Liberty, 9mm and the other exchanges couldn't be read this time\./);
  assert.match(t, /PulseX only/);
});
await ok('the site card says the same about a saved report', () => {
  Object.assign(globalThis, { cleanLabel: (v) => String(v), isTradeTarget: () => false, state: { tokens: [] } });
  const { whaleRepCovers } = createRequire(import.meta.url)('../js/17-whales.js');
  assert.equal(whaleRepCovers({ away: { pools: 9, dexes: ['9mm', 'Unnamed'] } }), ' Covers PulseX and the busiest pools on 9mm and others.');
  assert.match(whaleRepCovers({}), /covers PulseX only/); assert.match(whaleRepCovers({ away: null }), /covers PulseX only/); assert.equal(whaleRepCovers(null), '');
});

// ---------- a whole report on a made-up day ----------
const A = (c) => '0x' + c.repeat(40), H = (i) => '0x' + String(i).padStart(64, '0'), W = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', DAI = '0xefd766ccb38eaf1dfd701853bfce31359239f305';
const TOK = A('1'), LIB = A('5'), NINE = A('6'), now = 1_790_000_000, TIP = 28_000_000, PLSUSD = 0.00001;
const V3 = '0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67', V2 = '0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822';
const w = (n) => (n < 0n ? n + (1n << 256n) : n).toString(16).padStart(64, '0'), e18 = (x) => BigInt(Math.round(x * 1e6)) * 10n ** 12n;
const pools = [[LIB, 'liberty-swap', 5000], [NINE, '9mm', 9000]].map(([pairAddress, dexId, h24]) => ({ chainId: 'pulsechain', dexId, pairAddress, baseToken: { address: TOK, symbol: 'TOK' }, quoteToken: { address: W, symbol: 'WPLS' }, txns: { h24: { buys: 40, sells: 40 } }, volume: { h24 }, liquidity: { usd: 90000 }, priceUsd: '0.01', priceNative: '1000' }));
// TOK is token0 in both pools. usd > 0: somebody bought TOK for that much PLS; minus: sold it. ago: seconds back.
const trade = (tx, pool, usd, ago) => {
  const tok = e18(Math.abs(usd) / 0.01), pls = e18(Math.abs(usd) / PLSUSD), buy = usd > 0;
  return { address: pool, transactionHash: H(tx), logIndex: '0x' + tx.toString(16), blockNumber: '0x' + (TIP - Math.round(ago / 10)).toString(16), topics: [pool === LIB ? V3 : V2],
    data: '0x' + (pool === LIB ? [w(buy ? -tok : tok), w(buy ? pls : -pls), w(1n)].join('') : [buy ? 0n : tok, buy ? pls : 0n, buy ? tok : 0n, buy ? 0n : pls].map(w).join('')) };
};
const px = (tx, who, usd, ago) => ({ transaction: { id: H(tx) }, timestamp: String(now - ago), from: who, amountUSD: String(Math.abs(usd)), amount0In: usd > 0 ? '0' : String(-usd / 0.01), amount0Out: usd > 0 ? String(usd / 0.01) : '0', amount1In: usd > 0 ? String(usd / PLSUSD) : '0', amount1Out: usd > 0 ? '0' : String(-usd / PLSUSD), pair: { token0: { id: TOK, symbol: 'TOK' }, token1: { id: W, symbol: 'WPLS' } } });
const ann = A('a'), bob = A('b'), bot = A('c'), flip = A('d'), old = A('e');
const own = [px(1, ann, 4000, 5000), px(2, old, 9000, 6000), px(3, bob, -1000, 7000),
  { ...px(4, A('f'), 0, 8000), amountUSD: '300', amount0In: '30000000', amount0Out: '0', amount1In: '0', amount1Out: '300', pair: { token0: { id: W, symbol: 'WPLS' }, token1: { id: DAI, symbol: 'DAI' } } }];
const logs = [trade(1, LIB, 2000, 5000),                     // the rest of ann's buy, on Liberty: one trade of $6,000
  trade(2, NINE, -9050, 6000),                               // bought on PulseX, sold on 9mm in the same transaction: a bot, not a whale
  trade(5, LIB, -3000, 7000),                                // bob sells on Liberty only: the chain says who
  trade(6, NINE, 7000, 9000), ...Array.from({ length: 26 }, (_, i) => trade(100 + i, i % 2 ? LIB : NINE, 5, 9100 + i * 20)),   // 27 trades that day, all away from PulseX
  trade(7, LIB, 5000, 20000), trade(8, NINE, -4990, 20000 - 600)];                                                              // sold again ten minutes later on another exchange
const sender = { [H(1)]: ann, [H(2)]: old, [H(5)]: bob, [H(6)]: bot, [H(7)]: flip, [H(8)]: flip, ...Object.fromEntries(Array.from({ length: 26 }, (_, i) => [H(100 + i), bot])) };
const real = globalThis.fetch, wait = globalThis.setTimeout, J = (x, okay = true) => ({ ok: okay, json: async () => x });
let chain = true, noCounters = false, asked = [];
globalThis.setTimeout = (f, ms, ...a) => wait(f, Math.min(ms, 5), ...a);          // no waiting between tries here
globalThis.fetch = async (url, o) => {
  const u = String(url), body = o?.body ? JSON.parse(o.body) : null;
  if (/graph\.pulsechain/.test(u)) {
    const q = body.query, v2 = u.endsWith('v2'), who = q.match(/from:"(0x\w+)"/)?.[1], ids = q.match(/transaction_in:(\[.*?\])/)?.[1];
    return J({ data: { s: !v2 ? [] : who ? own.filter((x) => x.from === who) : ids ? own.filter((x) => ids.includes(x.transaction.id)).slice(0, 1000) : own.filter((x) => +x.amountUSD >= 250).slice(0, 1000) } });
  }
  if (/dexscreener\.com\/latest/.test(u)) return J({ pairs: u.includes(TOK) || u.includes(W) ? [...pools, { chainId: 'pulsechain', dexId: 'pulsex', pairAddress: A('9'), baseToken: { address: W, symbol: 'WPLS' }, quoteToken: { address: DAI, symbol: 'DAI' }, liquidity: { usd: 1e6 }, priceUsd: String(PLSUSD), priceNative: String(PLSUSD), volume: { h24: 1e5 }, txns: { h24: { buys: 5, sells: 5 } } }] : [] });
  if (Array.isArray(body)) {
    asked.push(...body); if (!chain) return J({}, false);
    return J(body.map(({ id, method, params: [p, x] }) => ({ id, result: method === 'eth_getBlockByNumber' ? { number: p === 'latest' ? '0x' + TIP.toString(16) : p, timestamp: '0x' + (now - (p === 'latest' ? 0 : (TIP - Number(p)) * 10)).toString(16) }
      : method === 'eth_call' ? '0x12' : method === 'eth_getTransactionByHash' ? { from: sender[p] } : logs.filter((l) => p.address.includes(l.address) && +l.blockNumber >= +p.fromBlock && +l.blockNumber <= +p.toBlock) })));
  }
  if (/transactions\?filter=from/.test(u)) { const who = u.match(/addresses\/(0x\w+)/)[1]; return J({ items: Object.entries(sender).filter(([, s]) => s === who).map(([hash]) => ({ hash, timestamp: new Date((now - 5000) * 1000).toISOString() })), next_page_params: null }); }
  if (/counters$/.test(u)) return noCounters ? J(null, false) : J({ transactions_count: '300' });
  if (/dexscreener|token-transfers\?filter/.test(u)) return J({ items: [] });
  return J(null, false);                                     // the explorer's exact record: not here, so the size is what the pools say
};
const rows = (s) => s.real.map((x) => [x.who, Math.round(x.usd), x.sym]);
await ok('a trade split over PulseX and Liberty is one trade, and one made only elsewhere is found with its wallet', async () => {
  const d = await buildReport(now);
  assert.deepEqual(rows(d.buys), [[ann, 6000, 'TOK']]);
  assert.deepEqual(rows(d.sells), [[flip, 4990, 'TOK'], [bob, 3000, 'TOK'], [A('f'), 300, 'PLS']]);   // one row per wallet and token
  assert.equal(d.flow, null, 'money flow that could not be read is left out, never made up'); assert(!('flowIn' in d));
  assert.deepEqual(d.away, { pools: 2, dexes: ['9mm', 'Liberty'] }); assert.deepEqual(d.missing, []);
  assert.equal(d.buys.bots, 2);                              // 27 trades on 9mm and Liberty; and the one sold again elsewhere
  assert(![...d.buys.real, ...d.sells.real].some((x) => x.who === old), 'bought here and sold there in one transaction');
  const q = asked.filter((x) => x.method === 'eth_getLogs').map((x) => x.params[0]);
  assert(q.every((x) => x.address.length <= 10 && Number(x.toBlock) - Number(x.fromBlock) < 50000));
});
await ok('when the chain doesn\'t answer the report is the PulseX one, and says so', async () => {
  chain = false; const said = [], d = await buildReport(now, (m) => said.push(m));
  assert.equal(d.away, null); assert.deepEqual(rows(d.buys), [[old, 9000, 'TOK'], [ann, 4000, 'TOK']]); assert.deepEqual(rows(d.sells), [[bob, 1000, 'TOK'], [A('f'), 300, 'PLS']]);
  assert(said.some((m) => /other exchanges not read/.test(m))); assert.match(reportText(d, 'x'), /^Last 24 hours on PulseX[^]*⚠ PulseX only/);
});
await ok('one busy bot can\'t push the real buyers off the list; a wallet that couldn\'t be checked is marked, never called real', async () => {
  chain = true; const n = own.length;
  for (let i = 0; i < 18; i++) { own.push(px(200 + i, bot, 9500 - i, 4000 + i)); sender[H(200 + i)] = bot; }
  const d = await buildReport(now);
  assert.deepEqual(rows(d.buys), [[ann, 6000, 'TOK']]); assert(!d.buys.real[0].unchecked);
  own.length = n; noCounters = true;
  const e = await buildReport(now); noCounters = false;
  assert(e.buys.real.every((x) => x.unchecked)); assert.match(reportText(e, 'x'), /1\. \$6\.0K TOK · \S+ \*\n/); assert.match(reportText(e, 'x'), /\* this wallet couldn't be fully checked, so it may be a bot/);
  assert.doesNotMatch(reportText(d, 'x'), /fully checked/);
  assert.match(reportText({ ...r, bridge: { in: 5, out: 1, partial: true } }, 'x'), /may be low: some of it couldn't be read/);
});
// 1 Jan 2027: 100 transactions were asked about at once, the answer stops at 1,000 pieces, and the day's biggest buy ($8,250) and second biggest sell ($10,376) weren't in it
await ok('bots with dozens of pieces per trade don\'t push a real buy out of the answer', async () => {
  const n = own.length; own.unshift(...Array.from({ length: 45 }, (_, i) => Array.from({ length: 40 }, (_, k) => ({ ...px(300 + i, bot, k % 2 ? 9 : -9, 4000 + i), amountUSD: k ? '9' : '9999' }))).flat());
  const d = await buildReport(now); assert.deepEqual(rows(d.buys), [[ann, 6000, 'TOK']]); assert.equal(d.sells.real.length, 3); assert.deepEqual(d.missing, []); own.splice(0, own.length - n);
});
globalThis.fetch = real; globalThis.setTimeout = wait;
await ok('pools to read: busiest first, never PulseX, small ones left out, a limit on how much', () => {
  const p = (i, dexId, vol, n) => ({ chainId: 'pulsechain', dexId, pairAddress: '0x' + String(i).padStart(40, '0'), baseToken: { address: W }, quoteToken: { address: TOK, symbol: 'T' }, volume: { h24: vol }, txns: { h24: { buys: n, sells: 0 } } });
  const got = awayPools([p(1, 'pulsex', 9e5, 9), p(2, '9mm', 2000, 9), p(3, 'liberty-swap', 8000, 9), p(4, '9mm', 900, 9), p(5, 'phux', 9000, 9), p(3, 'liberty-swap', 8000, 9), p(6, 'switchx', 7000, 90000)]);
  assert.deepEqual(got.map((x) => [x.dex, x.t0, x.t1]), [['Liberty', TOK, W], ['9mm', TOK, W]]);
  assert.equal(awayPools(Array.from({ length: 80 }, (_, i) => p(i, '9mm', 5000 + i, 9))).length, 40);
});
console.log(`whale-daily: all ${n} checks passed`);
