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
// The token's decimals, or null when the chain didn't answer.
async function chainDecOf(low) {
  if (chainDec[low] === undefined) {
    const known = QUOTE_DECIMALS[low] ?? (LIQ_KNOWN.has(low) ? 18 : null), hex = known ?? (await rpcBatch([{ method: 'eth_call', params: [{ to: low, data: '0x313ce567' }, 'latest'] }]))?.[0], n = Number(hex);
    if (hex === null || hex === undefined || hex === '0x' || !(n >= 0 && n <= 36)) return null;
    chainDec[low] = n;
  }
  return chainDec[low];
}
// Trades of these pools between two blocks (to: 0 = up to now), or null when the chain didn't answer.
async function chainRead(low, pools, from, to = 0) {
  if (await chainDecOf(low) === null) return null;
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
// Who sent each of these rows, up to 100 of them, four requests at a time.
async function chainSendersAll(rows, max = 100) {
  const need = rows.filter((r) => !r.who).slice(0, max), packs = [];
  for (const r of need) r.txHash = r.txHash || r.tx;
  for (let i = 0; i < need.length; i += 25) packs.push(need.slice(i, i + 25));
  for (let i = 0; i < packs.length; i += 4) await Promise.all(packs.slice(i, i + 4).map((x) => chainSenders(x)));
}

// Every trade since then on the exchanges PulseX's records leave out. Throws when they can't be read, or when there are too many to ask for.
const DX_MOST = 8000, DX_POOLS = 10;                          // the chain service refuses more than 10 pools in one question
async function dxTrades(low, sinceSec, minUsd = 0) {
  const listed = lastPairs[low] || await fetchDexPairsForToken(low); if (!listed) throw new Error('no pool list');
  const [now] = await Promise.all([chainNow(), loadExtraPools(low).catch(() => {})]), days = Math.max(1, (Date.now() / 1000 - sinceSec) / 86400);
  const pools = chainPools(low, withExtraPools(low, listed).filter((p) => !/^pulsex/i.test(p.dexId || ''))); if (!pools.length) return [];
  if (pools.reduce((a, p) => a + p.tx24, 0) * days > DX_MOST) throw new Error('too many trades');
  if (!now || await chainDecOf(low) === null) throw new Error('the chain did not answer');
  const clock = chainClock, ids = pools.map((p) => p.id), from = now - Math.ceil((Date.now() / 1000 - sinceSec) / 10), packs = [];
  for (let i = 0; i < ids.length; i += DX_POOLS) packs.push(ids.slice(i, i + DX_POOLS));
  const logs = (await Promise.all(packs.map((x) => btxLogs(x, [SWAP_V2, SWAP_V3, SWAP_V3_CAKE], from, now, () => {})))).flat();
  return chainPieces(logs, pools, { px: getLivePriceUsd(low), dec: chainDec[low], timeOf: (b) => clock.time + (b - clock.block) * 10 }).filter((p) => p.t >= sinceSec && p.usd >= minUsd);
}

// ---------- money put into and taken out of a pool on another exchange ----------
// PulseX's records give a pool's reserves hour by hour; on the other exchanges the pool's own records say what was put in and taken
// out. Only the other coin counts (the PLS in a LEND/PLS pool): that's the money somebody selling the token is paid with. In a V3
// pool the token's own side comes and goes as people move their price ranges, and says nothing about that.
const LP_TOPICS = { v3: ['0x7a53080ba414158be7ec69b987b5fb7d07dee101fe85488f0853ae16239d0bde', '0x0c396cd989a39f4459b5fa1aed6a9a8dcdbc45908acfd67e028cd568da98982c'],
  v2: ['0x4c209b5fc8ad50758f13e2e1088ba56a560dff690a1c6fef26394f4c03821c4f', '0xdccd412f0b1252819cb1fd330b93224ca42612892bb3f4f789976e6d81936496'] };   // [put in, taken out]
// Raw records -> [{ t, block, put, swap }], oldest first, in raw units of the other coin: put is minus when it was taken out,
// swap is what a trade brought in or took away. (pure)
function lpFlows(logs, isT0, timeOf = () => 0) {
  const out = [], [in3, out3] = LP_TOPICS.v3, [in2, out2] = LP_TOPICS.v2;
  for (const l of logs || []) {
    const kind = l.topics?.[0], d = String(l.data || ''), w = (i) => BigInt('0x' + (d.slice(2 + 64 * i, 66 + 64 * i) || '0')), side = isT0 ? 1 : 0; if (l.removed) continue;
    const put = kind === in3 ? w(2 + side) : kind === out3 ? -w(1 + side) : kind === in2 ? w(side) : kind === out2 ? -w(side) : 0n;
    const swap = kind === SWAP_V2 ? w(side) - w(2 + side) : kind === SWAP_V3 || kind === SWAP_V3_CAKE ? BigInt.asIntN(256, w(side)) : 0n;
    if (!put && !swap) continue;                                             // collecting fees writes a record that moves nothing
    out.push({ t: l.blockTimestamp ? Number(l.blockTimestamp) : timeOf(Number(l.blockNumber)), block: Number(l.blockNumber), i: Number(l.logIndex) || 0, put: Number(put), swap: Number(swap) });
  }
  return out.sort((a, b) => a.block - b.block || a.i - b.i);
}
// The hours in which the most was taken out (less what was put back in the same hour): [{ t, block, taken }]. (pure)
function lpExits(flows, n = 8) {
  const by = new Map();
  for (const f of flows) { if (!f.put) continue; const h = Math.floor(f.t / 3600), x = by.get(h) || { t: f.t, block: f.block, taken: 0 }; x.taken -= f.put; by.set(h, x); }
  return [...by.values()].filter((x) => x.taken > 0).sort((a, b) => b.taken - a.taken).slice(0, n);
}
// The worst one in which at least half the pool's money went, with at least half still not put back. had[i]: what the pool held just
// before exits[i]. Same rule as poolPull (js/11b) for PulseX. (pure)
function lpGone(flows, exits, had) {
  let hit = null;
  exits.forEach((x, i) => {
    if (!(had[i] > 0)) return;
    const cut = Math.min(1, x.taken / had[i]), now = Math.min(1, -flows.reduce((a, f) => a + (f.block >= x.block ? f.put : 0), 0) / had[i]);
    if (cut >= 0.5 && now >= 0.5 && (!hit || cut > hit.cut)) hit = { t: x.t, cut, now };
  });
  return hit;
}
// How much of its money has been taken out since each moment, at worst: 0.4 = 40% gone and not put back. has: what it holds now. (pure)
function lpDrop(flows, has, since) {
  let left = has, taken = 0, worst = 0;
  for (let i = flows.length - 1; i >= 0 && flows[i].t >= since; i--) {
    left -= flows[i].put + flows[i].swap; taken -= flows[i].put;             // back to just before this record
    if (left > 0) worst = Math.max(worst, taken / left);
  }
  return Math.min(1, worst);
}
// The pool a token's price comes from when that isn't PulseX, with what's needed to read it: { P, X, other, pair }. null = a kind that can't be read.
async function dxPool(low) {
  await loadVia(low).catch(() => {});                                        // DEX and PNS: only then is their real pool known
  if (!mainElsewhere(low)) return null;
  const P = await btxPool(low), pair = P && (lastPairs[low] || []).find((p) => liqAddr({ address: p.pairAddress }) === P.pool); if (!pair) return null;
  const other = otherOf(low, pair), q = liqAddr(pair.baseToken) === other ? pair.baseToken : pair.quoteToken;
  return { P, X: P.away, other, pair, sym: other === PLS_NATIVE.toLowerCase() ? 'PLS' : cleanLabel(q.symbol, 12) };
}
const dxHeld = (D, block) => ({ method: 'eth_call', params: [{ to: D.other, data: '0x70a08231' + pad32(D.P.pool) }, block] });
// Was half of its money ever taken out at once? The last 6 months at most. Throws when that can't be read.
async function dxPull(low) {
  const D = await dxPool(low); if (!D) { if (mainElsewhere(low)) throw new Error('a kind of pool this cannot read'); return null; }
  const tip = Number(await btxAsk('eth_blockNumber', [], 12000)) - 3, born = D.P.born ? tip - Math.ceil((Date.now() / 1000 - D.P.born) / 10) - 400 : 0;
  const flows = lpFlows(await btxLogs(D.P.pool, LP_TOPICS[D.X.v3 ? 'v3' : 'v2'], Math.max(born, tip - BTX_SPAN * BTX_WINDOWS + 1, 0), tip, () => {}), D.P.isT0), exits = lpExits(flows);
  if (!exits.length) return null;
  const had = await rpcBatch(exits.map((x) => dxHeld(D, '0x' + (x.block - 1).toString(16))));   // rpc.pulsechain.com keeps old balances
  if (!had || had.every((h) => !h || h === '0x')) throw new Error('no old balances');
  const hit = lpGone(flows, exits, had.map((h) => (h && h !== '0x' ? Number(BigInt(h)) : 0)));
  return hit && { ...hit, dex: D.X.dex, sym: D.sym };
}
// Its last 26 hours: money taken out, sales and the price, in the shape the safety alarm uses. null when it can't be read.
async function dxSafety(low, nowSec = Date.now() / 1000) {
  const D = await dxPool(low), now = D && await chainNow(); if (!now || await chainDecOf(low) === null) return null;
  const pools = chainPools(low, [{ ...D.pair, txns: { h24: { buys: 1 } } }]), clock = chainClock, timeOf = (b) => clock.time + (b - clock.block) * 10;
  const r = await rpcBatch([{ method: 'eth_getLogs', params: [{ address: D.P.pool, topics: [[SWAP_V2, SWAP_V3, SWAP_V3_CAKE, ...LP_TOPICS[D.X.v3 ? 'v3' : 'v2']]], fromBlock: '0x' + (now - 26 * 360).toString(16), toBlock: 'latest' }] }, dxHeld(D, 'latest')]);
  if (!Array.isArray(r?.[0]) || !r[1] || r[1] === '0x') return null;
  return dxReading(lpFlows(r[0], D.P.isT0, timeOf), chainPieces(r[0], pools, { px: getLivePriceUsd(low), dec: chainDec[low], timeOf }), Number(BigInt(r[1])), nowSec);
}
function dxReading(flows, pieces, has, nowSec) {
  const hour = nowSec - 3600, priced = pieces.filter((p) => p.quote > 0).sort((a, b) => a.t - b.t), was = priced.filter((p) => p.t < hour).pop(), is = priced[priced.length - 1];
  let sells = 0, buys = 0, bigSell = 0; const txs = new Map();
  for (const p of pieces) if (p.t >= hour) { if (p.side === 'sell') { sells += p.usd; txs.set(p.tx, (txs.get(p.tx) || 0) + p.usd); } else buys += p.usd; }
  for (const usd of txs.values()) bigSell = Math.max(bigSell, usd);
  return { liqDrop24: lpDrop(flows, has, nowSec - 26 * 3600), liqDrop1h: lpDrop(flows, has, hour), netSell1h: sells - buys, bigSell1h: bigSell,
    ...(was && is.t >= hour ? { pxChange1h: (is.quote / is.amt) / (was.quote / was.amt) - 1 } : {}) };
}
if (typeof module !== 'undefined') module.exports = { chainPools, chainPieces, dexName, SWAP_V2, SWAP_V3, SWAP_V3_CAKE, lpFlows, lpExits, lpGone, lpDrop, dxReading };
