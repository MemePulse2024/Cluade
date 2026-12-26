// =========================================================================
// 5b. TRADES ON THE OTHER EXCHANGES (9mm, Liberty Swap, 9inch, SwitchX, …)
//     Read straight from the chain: free, no service in between, and every exchange built like Uniswap V2 or V3 works.
//     They're joined to the PulseX trades by transaction, so a bot buying on one and selling on the other is seen for what it is.
// =========================================================================
const DEX_NAMES = { pulsex: 'PulseX', 'liberty-swap': 'Liberty', libertyswap: 'Liberty', '9mm': '9mm', '9inch': '9inch', switchx: 'SwitchX', finvesta: 'Finvesta', uniswap: 'Uniswap', phux: 'PHUX', dextop: 'DexTop', eazyswap: 'EazySwap', 'pulse-rate': 'Pulse Rate', pdex: 'pDEX' };
const dexName = (id) => DEX_NAMES[String(id || '').toLowerCase()] || (/^0x/.test(id || '') ? 'Unnamed' : cleanLabel(String(id || 'Unnamed'), 12));
// The Swap record each kind of pool writes. V2: what went in and out of each side. V3: each side's change, minus = left the pool.
const SWAP_V2 = '0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822', SWAP_V3 = '0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67',
  SWAP_V3_CAKE = '0x19b47279256b2a23a1665c810c8d55a1758940ee09377d4f8d26497a3577dc83', CHAIN_DAY = 8640;   // 10-second blocks
const QUOTE_DECIMALS = { '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39': 8, '0x57fde0a71132198bbec939b98976993d8d89d225': 8, '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07': 6, '0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f': 6 };
const chainDec = {}, chainWho = new Map();
let chainClock = null;                                      // { block, time, at }: turns a block number into a time

// The pools to read: every one not already read from PulseX's records. pairs: DexScreener's. (pure)
// A pool against a little-known token is read too: money can come in there and go out next door. Its trades are valued at
// this token's own price, never at the other token's claimed one (qUsd 0).
function chainPools(low, pairs, skip) {
  const have = new Set(skip || []), out = [];
  for (const p of pairs || []) {
    const id = String(p.pairAddress || '').toLowerCase(), b = liqAddr(p.baseToken), q = liqAddr(p.quoteToken), other = b === low ? q : b;
    if (p.chainId !== 'pulsechain' || !/^0x[0-9a-f]{40}$/.test(id) || have.has(id) || (b !== low && q !== low) || !other) continue;
    const tx24 = Number(p.txns?.h24?.buys || 0) + Number(p.txns?.h24?.sells || 0), pu = Number(p.priceUsd), pn = Number(p.priceNative);
    if (!tx24 || (Number(p.liquidity?.usd) || 0) < 200) continue;
    have.add(id);
    out.push({ id, dex: dexName(p.dexId), first: low < other, qUsd: !LIQ_KNOWN.has(other) || !(pu > 0) ? 0 : b === other ? pu : pn > 0 ? pu / pn : 0, qDec: QUOTE_DECIMALS[other] ?? 18, tx24 });
  }
  return out.sort((a, b) => b.tx24 - a.tx24).slice(0, 40);
}
// Raw records -> the same pieces the PulseX trades are made of. (pure)
function chainPieces(logs, pools, { px, dec, timeOf }) {
  const by = new Map(pools.map((p) => [p.id, p])), word = (d, i) => BigInt('0x' + (d.slice(2 + 64 * i, 66 + 64 * i) || '0')), out = [];
  for (const l of logs || []) {
    const p = by.get(String(l.address).toLowerCase()), kind = l.topics?.[0], d = String(l.data || '');
    if (!p || l.removed || d.length < 130) continue;
    const net = kind === SWAP_V2 ? [word(d, 0) - word(d, 2), word(d, 1) - word(d, 3)] : kind === SWAP_V3 || kind === SWAP_V3_CAKE ? [BigInt.asIntN(256, word(d, 0)), BigInt.asIntN(256, word(d, 1))] : null;
    if (!net) continue;
    const tok = Number(net[p.first ? 0 : 1]) / 10 ** dec, quote = Number(net[p.first ? 1 : 0]) / 10 ** p.qDec, amt = Math.abs(tok);
    const usd = p.qUsd > 0 ? Math.abs(quote) * p.qUsd : amt * px;
    if (!(amt > 0) || !(usd > 0)) continue;
    const tx = String(l.transactionHash).toLowerCase(), block = Number(l.blockNumber);
    out.push({ id: tx + '-' + Number(l.logIndex), tx, side: tok < 0 ? 'buy' : 'sell', usd, amt, t: l.blockTimestamp ? Number(l.blockTimestamp) : timeOf(block), who: '', ex: p.dex, block, quote: Math.abs(quote), est: !(p.qUsd > 0) });   // est: valued at the price now, so no price of its own to show
  }
  return out;
}
async function chainNow() {
  if (!chainClock || Date.now() - chainClock.at > 10 * 60e3) {
    const b = (await rpcBatch([{ method: 'eth_getBlockByNumber', params: ['latest', false] }]))?.[0];
    if (!b) return null;
    chainClock = { block: Number(b.number), time: Number(b.timestamp), at: Date.now() };
  }
  return chainClock.block + Math.floor((Date.now() - chainClock.at) / 10000);
}
// Trades of these pools between two blocks (to: 0 = up to now), or null when the chain didn't answer.
async function chainRead(low, pools, from, to = 0) {
  if (chainDec[low] === undefined) {
    const known = QUOTE_DECIMALS[low] ?? (LIQ_KNOWN.has(low) ? 18 : null), hex = known ?? (await rpcBatch([{ method: 'eth_call', params: [{ to: low, data: '0x313ce567' }, 'latest'] }]))?.[0], n = Number(hex);
    if (hex === null || hex === undefined || hex === '0x' || !(n >= 0 && n <= 36)) return null;
    chainDec[low] = n;
  }
  const hx = (n) => '0x' + Math.max(0, n).toString(16), clock = chainClock;
  const r = await rpcBatch([{ method: 'eth_getLogs', params: [{ address: pools.map((p) => p.id), topics: [[SWAP_V2, SWAP_V3, SWAP_V3_CAKE]], fromBlock: hx(from), toBlock: to ? hx(to) : 'latest' }] }]);
  if (!Array.isArray(r?.[0])) return null;
  return chainPieces(r[0], pools, { px: getLivePriceUsd(low), dec: chainDec[low], timeOf: (b) => clock.time + (b - clock.block) * 10 });
}
// The recent trades, read back to `since` but no further than about 400 records on a very busy token. had = the last answer: only
// what's new is asked for. Returns { key, pieces: Map, from, last } or null.
async function chainTape(low, pools, since, had) {
  const now = await chainNow(); if (!now) return null;
  const key = pools.map((p) => p.id).sort().join(), old = had?.key === key ? had : null, perBlock = pools.reduce((a, p) => a + p.tx24, 0) / CHAIN_DAY;
  const back = Math.max(30, Math.min(CHAIN_DAY, Math.ceil((Date.now() / 1000 - since) / 10), Math.floor(400 / Math.max(perBlock, 0.001))));
  const start = old ? old.last - 12 : now - back, got = await chainRead(low, pools, start);
  if (!got) return null;
  const pieces = new Map(old?.pieces || []); let last = Math.max(old?.last || 0, now - 2);
  for (const p of got) { pieces.set(p.id, p); last = Math.max(last, p.block); }
  let from = old ? old.from : chainClock.time + (start - chainClock.block) * 10 + 10;
  if (pieces.size > 900) { const keep = [...pieces.values()].sort((a, b) => b.t - a.t).slice(0, 700); from = keep[keep.length - 1].t + 1; pieces.clear(); for (const p of keep) pieces.set(p.id, p); }
  return { key, pieces, from, last };
}
// Everything of the last 24 hours, in four parts at once. Only for "Biggest 24h"; after that only what's new.
async function chainDay(low, pools, had) {
  const now = await chainNow(); if (!now) return null;
  const key = pools.map((p) => p.id).sort().join(), old = had?.key === key && now - had.last < CHAIN_DAY / 2 ? had : null, part = CHAIN_DAY / 4;
  const got = await Promise.all(old ? [chainRead(low, pools, old.last - 12)] : [0, 1, 2, 3].map((i) => chainRead(low, pools, now - CHAIN_DAY + i * part + (i ? 1 : 0), i < 3 ? now - CHAIN_DAY + (i + 1) * part : 0)));
  if (got.some((x) => !x)) return null;
  const pieces = new Map(old?.pieces || []), oldest = now - CHAIN_DAY; let last = Math.max(old?.last || 0, now - 2);
  for (const p of got.flat()) { pieces.set(p.id, p); last = Math.max(last, p.block); }
  for (const [id, p] of pieces) if (p.block < oldest) pieces.delete(id);
  return { key, pieces, last };
}
// The newest candles of a pool on another exchange, straight from its trades, so nobody looks at an empty chart while
// GeckoTerminal is busy. Each trade is worth what the other coin was worth in that hour. [] when it can't be done well.
// A coin's dollar price at the end of each of its last hours, from its main PulseX pool: one small request, not its whole history.
async function recentUsd(tok, hours, depth = 0) {
  if (STABLE_TOKENS_SET.has(tok)) return 'STABLE';
  const pool = String(KNOWN_PRIMARY_POOLS[tok] || await resolveTokenPoolAddress(tok) || '').toLowerCase(), info = pool ? await sgResolvePair(pool, null) : null;
  if (!info || info.none || (info.t0 !== tok && info.t1 !== tok)) return null;
  const isT0 = info.t0 === tok, other = isT0 ? info.t1 : info.t0;
  const [r, unit] = await Promise.all([sgQuery(info.url, `{ h: pairHourDatas(first: ${hours}, orderBy: hourStartUnix, orderDirection: desc, where: { pair: "${pool}" }) { hourStartUnix reserve0 reserve1 } }`, null, 9000, true, TAPE_PRIO),
    STABLE_TOKENS_SET.has(other) ? 'STABLE' : depth < 2 ? recentUsd(other, hours, depth + 1) : null]);
  if (!unit || !r?.data?.h?.length) return null;
  return toUsdRows(r.data.h.map((x) => ({ t: Number(x.hourStartUnix), p01: Number(x.reserve1) / Number(x.reserve0), vol: 0 })).filter((x) => x.p01 > 0 && isFinite(x.p01)).reverse(), isT0, unit);
}
async function chainCandles(h) {
  const pair = (lastPairs[h.low] || []).find((p) => String(p.pairAddress).toLowerCase() === h.poolAddr), pool = pair && chainPools(h.low, [pair])[0], now = pool ? await chainNow() : null;
  if (!now) return [];
  const blocks = Math.round(Math.max(CHAIN_DAY / 2, Math.min(5 * CHAIN_DAY, 800 / pool.tx24 * CHAIN_DAY))), start = now - blocks;
  const [got, unit] = await Promise.all([chainRead(h.low, [pool], start), recentUsd(otherOf(h.low, pair), Math.ceil(blocks / 360) + 24).catch(() => null)]);
  if (!got || !unit) return [];
  got.sort((a, b) => a.block - b.block);
  const rows = toUsdRows(got.filter((p) => p.quote > 0).map((p) => ({ t: p.t, p01: p.quote / p.amt, vol: p.usd })), true, unit);
  const px = getLivePriceUsd(h.low), last = rows[rows.length - 1]?.px;
  if (!(px > 0) || !(last > px / 1.5 && last < px * 1.5)) return [];                 // the wrong decimals or a broken price: draw nothing
  const step = getTimeframeSeconds(h.tf), first = chainClock.time + (start - chainClock.block) * 10;
  return barsOfSwaps(rows.filter((r) => r.vol >= 0.01).map((r, i) => ({ ts: r.t, idx: i, price: r.px, usd: r.vol })), step).filter((b) => b.time >= first);   // the first one may be cut in half
}
// The records don't say who sent the transaction. Looked up for the rows on screen only, once each.
async function chainSenders(rows) {
  const need = [...new Set(rows.filter((r) => !r.who && /^0x[0-9a-f]{64}$/.test(r.txHash)).map((r) => r.txHash))].filter((h) => !chainWho.has(h)).slice(0, 25);
  if (need.length) {
    const r = await rpcBatch(need.map((h) => ({ method: 'eth_getTransactionByHash', params: [h] })));
    need.forEach((h, i) => { if (r?.[i]?.from) chainWho.set(h, String(r[i].from).toLowerCase()); });
    if (chainWho.size > 3000) for (const h of [...chainWho.keys()].slice(0, 1500)) chainWho.delete(h);
  }
  let filled = 0;
  for (const r of rows) if (!r.who && chainWho.has(r.txHash)) { r.who = chainWho.get(r.txHash); filled++; }
  return filled;
}
if (typeof module !== 'undefined') module.exports = { chainPools, chainPieces, dexName, SWAP_V2, SWAP_V3, SWAP_V3_CAKE };
