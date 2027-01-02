// =========================================================================
// 7d2. TOKEN CHECK — what the token's contract allows, from the PulseChain explorer and the chain itself
//   Most scams are in the contract, not the chart: hidden minting, blocking sellers, changeable taxes,
//   pausing trading, swapping the code. This reads the verified source/ABI (api.scan.pulsechain.com),
//   asks the chain who the owner is, and looks at who holds the supply. Automated: it can miss things.
// =========================================================================
const SCAN_API = 'https://api.scan.pulsechain.com/api/v2';
const BURN_ADDRS = new Set(['0x0000000000000000000000000000000000000000', '0x000000000000000000000000000000000000dead', '0x0000000000000000000000000000000000000369']);
const contractChecks = {};              // tLow -> { at, items: [{lvl, text}], verdict }
const CC_TTL = 12 * 3600e3;

async function scanGet(path) {
  const r = await fetchWithTimeout(SCAN_API + path, {}, 12000);
  if (!r.ok) throw new Error('explorer ' + r.status);
  return r.json();
}
// A dry-run call from a given address. Tells "the code refused" apart from "couldn't reach PulseChain".
async function rpcSimulate(from, to, data) {
  for (const url of PULSECHAIN_RPCS) {
    try {
      const r = await fetchWithTimeout(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ from, to, data }, 'latest'] }) }, 8000);
      if (!r.ok) continue;
      const j = await r.json();
      if (j.error) {
        if (j.error.code === 3 || /execution reverted/i.test(j.error.message || '')) return { ok: false };
        continue; // rate limits, invalid requests and unavailable nodes say nothing about the token
      }
      if (/^0x0{64}$/i.test(j.result)) return { ok: false };
      if (/^0x0{63}1$/i.test(j.result)) return { ok: true };
      // No revert and no return data is a successful transfer for tokens that return nothing (the SafeERC20 rule:
      // pUSDT and other older tokens do this; checked on chain 19 Dec). Anything else malformed proves nothing.
      if (j.result === '0x') return { ok: true };
    } catch (_) {}
  }
  return null;
}
// Can ordinary holders sell? Simulates a few real holders sending a little of the token into its PulseX pool
// (the first step of every sale). Nothing is signed or sent: it's a dry run.
async function sellSimulation(tLow, holders, pool, owner) {
  const picks = holders.filter(h => !h.contract && h.addr !== owner && h.value > 0n).slice(0, 3);
  if (!pool || !picks.length) return null;
  let refused = 0;
  for (const h of picks) {
    const amt = h.value / 1000n > 0n ? h.value / 1000n : h.value;
    const r = await rpcSimulate(h.addr, tLow, '0xa9059cbb' + pad32(pool) + amt.toString(16).padStart(64, '0'));   // transfer(pool, amt)
    if (!r) return null;
    if (r.ok) return { ok: true, tried: refused + 1 };
    refused++;
  }
  return { ok: false, tried: refused };
}
async function rpcCall(to, data) {
  for (const url of PULSECHAIN_RPCS) {
    try {
      const r = await fetchWithTimeout(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] }) }, 8000);
      const j = await r.json();
      if (typeof j.result === 'string') return j.result;      // '0x' when the function doesn't exist
      if (j.error && (j.error.code === 3 || /revert/i.test(j.error.message || ''))) return '0x';   // the contract said no
      // rate limits and unavailable nodes say nothing about the token: ask the next one
    } catch (_) {}
  }
  return null;
}

// Pure: turn the contract's function names into plain-English powers (exported for tests).
function contractPowers(fnNames) {
  const n = fnNames.map(x => String(x).toLowerCase());
  const any = (re) => n.some(x => re.test(x));
  return {
    mint: any(/^(mint|mintto|mintfor|issue|_mint)$|^mint[a-z]/),
    block: any(/blacklist|blocklist|denylist|setbots?$|addbots?|blockaddress|blockwallet|isbot|antibot|banaddress/),
    tax: any(/^(set|update|change)[a-z]*(fee|tax)/),
    pause: any(/^(pause|unpause|settrading|enabletrading|opentrading|starttrading|settradingenabled|lock)$|^(set|toggle)trading/),
    limits: any(/maxtx|maxtransaction|maxwallet|maxsell|maxbuy|setmaxamount/),
    roles: any(/^(grantrole|hasrole)$/),
    owner: any(/^owner$/),
    // other ways a contract can name who's in charge
    other: any(/^(_?getowner|admin|getadmin|governance|governor|gov|minters?|isminter|setminter|addminter|operators?|isoperator|setoperator|master|masterminter|controllers?|authority|authorized|isauthorized|authorize|wards|rely|dev|developer|manager|managers|deployer|treasurer)$/),
    proxy: any(/^(implementation|upgradeto|upgradetoandcall|proxiableuuid)$/),
  };
}
// Pure: how to word a power the code has, given who (if anyone) could be shown to control it. "Nobody controls it" is only
// ever said when the owner was read from the chain as given up and there's no other way in.
//   k: { verified, active, code, renounced, roles, other, proxy }
function powerLine(text, k) {
  if (k.unread && k.verified && !k.roles) return { lvl: 'unread', text: `${text}. We couldn't check just now who controls this` };
  if (!k.verified || k.roles || (k.active && !k.code)) return { lvl: 'danger', text };
  if (k.code) return { lvl: 'caution', text: `${text}, through the ${k.code} contract (e.g. for rewards or a bridge), as its code allows` };
  if (k.renounced && !k.other && !k.proxy) return { lvl: 'info', text: `${text}, but ownership has been given up, so no owner can use it` };
  return { lvl: 'caution', text: `${text}. We couldn't confirm who controls this` };
}

// ---------- does the token keep a cut of every trade? ----------
// Measured, not guessed from its code: in recent PulseX trades, how much of what left the pool (a buy) or the seller (a sale) reached
// the other side. pTGC takes 5% each way and nothing in its function list says "tax" (27 Dec 2026). Pure: one trade's record ->
// { buy, sell } as shares, null = this trade doesn't show it.
const FEE_SWAP = '0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822';
// Pools like Uniswap V3 (Liberty, 9mm, 9inch) write another record: each side's change, minus = left the pool.
const FEE_SWAPS = new Set([FEE_SWAP, '0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67', '0x19b47279256b2a23a1665c810c8d55a1758940ee09377d4f8d26497a3577dc83']);
const swapOut = (l) => { const w = String(l.data).slice(2).match(/.{64}/g) || [], v = (x) => hexToBig('0x' + x); return l.topics[0] === FEE_SWAP ? w.slice(2, 4).map((x) => Number(v(x))) : w.slice(0, 2).map((x) => Number(-BigInt.asIntN(256, v(x)))); };
function tradeFee(logs, tok) {
  const L = logs || [], swaps = L.filter((l) => FEE_SWAPS.has(l.topics?.[0])), pools = swaps.map((l) => String(l.address).toLowerCase()), at = (t) => '0x' + String(t).slice(-40).toLowerCase();
  const T = L.filter((l) => String(l.address).toLowerCase() === tok && l.topics?.[0] === TOPIC_TRANSFER && l.topics.length === 3).map((l) => ({ from: at(l.topics[1]), to: at(l.topics[2]), v: Number(hexToBig(l.data)) })).filter((x) => x.v > 0);
  const sum = (a) => a.reduce((s, x) => s + x.v, 0), biggest = (a) => { const by = {}; for (const x of a) by[x.to] = (by[x.to] || 0) + x.v; return Math.max(...Object.values(by)); };
  let buy = null, sell = null;
  for (const p of new Set(pools)) {
    if (pools.filter((x) => x === p).length > 1) continue;                      // used twice in one trade: can't be told apart
    const out = T.filter((x) => x.from === p), into = T.filter((x) => x.to === p);
    if (sum(out) > sum(into)) {                                                 // Liberty's pools pass on a sliver of every sale to two fee wallets: that's not a buy
      if (buy != null) continue;
      const paid = swapOut(swaps[pools.indexOf(p)]).filter((v) => v >= sum(out) * 0.999 && v <= sum(out) * 1.5);
      buy = 1 - biggest(out) / Math.max(sum(out), ...(paid.length ? [Math.min(...paid)] : []));   // the pool's own figure: some tokens don't record the cut as a transfer
    } else if (into.length === 1 && sell == null) {
      const cut = sum(T.filter((x) => x.from === into[0].from && x.to !== p && !pools.includes(x.to)));
      sell = cut / (cut + into[0].v);
    }
  }
  return { buy, sell };
}
// Many trades -> the usual cut each way, or null when too few show it. A cut only counts when most trades have it. (pure)
function usualFee(list) {
  const mid = (k) => { const v = list.map((x) => x[k]).filter((x) => x != null && x >= 0 && x < 0.95).sort((a, b) => a - b); return v.length < 3 ? null : v.filter((x) => x > 0.002).length >= v.length * 0.6 ? v[v.length >> 1] : 0; };
  let buy = mid('buy'), sell = mid('sell'); if (buy > sell && sell > 0 && buy - sell < 0.015) sell = buy;   // a slice of the cut that isn't recorded as a transfer only shows on buys, from the pool's own figure
  return buy == null && sell == null ? null : { buy, sell, n: list.length };
}
// One measurement is shared for 10 minutes (the token check and the Backtest Machine both ask). A failed one isn't kept.
const feeMem = new Map();
function measuredFee(tLow, pool, away) {   // pool: where it trades, when the caller already knows it (saves the look-up, and goes ahead of the page's other reads); away: that pool is on another exchange
  const m = feeMem.get(tLow); if (m && Date.now() - m.at < 600e3) return m.p;
  const e = { at: Date.now(), p: feeRead(tLow, pool, away) }, drop = () => { if (feeMem.get(tLow) === e) feeMem.delete(tLow); };
  feeMem.set(tLow, e); e.p.then((f) => { if (f) feeKnown[tLow] = f; else drop(); }, drop); return e.p;
}
// A token's own cut of an average swap, as last measured. 0 when it has none or nobody has measured it. For tested setups (js/10, js/13).
const feeKnown = {}, ownCutOf = (low) => { const f = contractChecks[low]?.fee || feeKnown[low]; return f ? ((f.buy || 0) + (f.sell ?? f.buy ?? 0)) / 2 : 0; };
// Measured where the token mostly trades (some tokens only tax certain pools), else in the other place.
async function feeRead(tLow, pool, away) {
  const far = away ? pool : pool ? null : feeAway(tLow), here = () => feePulse(tLow, away ? null : pool), there = () => feeChain(tLow, far);
  for (const read of far ? [there, here] : [here]) { const tx = await read().catch(() => []); if (tx.length < 3) continue;
    const rc = await rpcBatch(tx.map((h) => ({ method: 'eth_getTransactionReceipt', params: [h] }))), f = rc && usualFee(rc.filter(Boolean).map((r) => tradeFee(r.logs, tLow))); if (f) return f; }
  return null;
}
const feeAway = (tLow) => { const m = state.marketByAddr[tLow]; return m && m.mainDex !== 'PulseX' && isAddr(m.pairAddress) ? m.pairAddress.toLowerCase() : null; };
async function feePulse(tLow, pool) {
  const ids = pool ? [pool] : (await tapePools(tLow)).slice(0, 12); if (!ids.length) return [];
  const got = await Promise.all(sgUrls().map((u) => sgQuery(u, `{ swaps(first: 100, orderBy: timestamp, orderDirection: desc, where: { pair_in: ${JSON.stringify(ids)}, amountUSD_gt: "0.5" }) { timestamp amount0Out transaction { id } pair { token0 { id } } } }`, null, 12000, true, pool ? -1 : 2).catch(() => null)));
  const all = got.flatMap((r) => r?.data?.swaps || []).sort((a, b) => b.timestamp - a.timestamp), isBuy = (x) => (x.pair.token0.id === tLow) === Number(x.amount0Out) > 0;
  const some = (f) => [...new Set(all.filter(f).map((x) => x.transaction?.id).filter(Boolean))].slice(0, 10); return [...new Set([...some(isBuy), ...some((x) => !isBuy(x))])];
}
// A pool on another exchange: the token's own transfers out of it (buys) and into it (sales), from the chain. Back 5 hours, then 2 days, then 5 (one request may cover 50,000 blocks).
async function feeChain(tLow, pool) {
  const now = await chainNow(); if (!now) return [];
  const at = '0x' + pool.slice(2).toLowerCase().padStart(64, '0'), hx = (n) => '0x' + Math.max(0, n).toString(16); let tx = [];
  for (const back of [1800, 17280, 48000]) {
    const r = await rpcBatch([[TOPIC_TRANSFER, at], [TOPIC_TRANSFER, null, at]].map((topics) => ({ method: 'eth_getLogs', params: [{ address: tLow, topics, fromBlock: hx(now - back), toBlock: 'latest' }] })));
    if (!r || r.some((x) => !Array.isArray(x))) break;                                    // too much to ask for: what's already found has to do
    const some = (l) => [...new Set(l.map((x) => x.transactionHash))].slice(-10), [b, s] = r.map(some); tx = [...new Set([...b, ...s])]; if (b.length >= 6 && s.length >= 6) break;
  }
  return tx;
}
const feePct = (x) => `${x < 0.1 ? +(x * 100).toFixed(1) : Math.round(x * 100)}%`;
function feeLine(f, named) {
  const b = f?.buy || 0, s = f?.sell || 0, top = Math.max(b, s); if (!f) return named ? { lvl: 'caution', text: 'Its code mentions a fee or tax on trades. How much it takes couldn\'t be measured just now' } : null;
  if (top < 0.002) return null;
  return { lvl: top >= 0.15 ? 'danger' : 'caution', text: `Keeps a cut of every trade: about ${Math.abs(b - s) < 0.004 ? `${feePct(top)} each time it's bought or sold` : [b >= 0.002 ? `${feePct(b)} of a buy` : '', s >= 0.002 ? `${feePct(s)} of a sale` : ''] .filter(Boolean).join(' and ')}${f.buy == null || f.sell == null ? ` (too few recent ${f.sell == null ? 'sales' : 'buys'} to measure those)` : ''}, on top of the swap fee (measured on recent trades)` };
}

// The ten biggest wallets' share of what still exists: tokens sent to a burn address stay in the total supply, so with 96% burned
// (Finvesta, 27 Dec 2026) wallets holding a quarter of the rest looked like 1%. null = the supply isn't known. (pure)
function topShare(items, supply, wallets) {
  const burned = (items || []).reduce((a, it) => a + (BURN_ADDRS.has(String(it.address?.hash || '').toLowerCase()) ? Number(it.value) || 0 : 0), 0), left = supply - burned;
  return supply > 0 && left > 0 ? { pct: Math.min(1, wallets / left), burnt: burned / supply } : null;
}

// ---------- was money ever pulled out of its main pool? ----------
// A pool's real size is sqrt(reserve0 * reserve1): trading leaves it alone, only adding or taking out money changes it. Pure:
// rows (oldest first) { t, r0, r1 } -> the biggest sudden removal that never came back, or null. Needs half the pool gone between
// two records, from both sides, and half still missing now. On 25 real pools (24 Dec 2026) that picked out 1 token and 1 stablecoin pool.
function poolPull(rows) {
  const S = rows.filter((x) => x.r0 > 0 && x.r1 > 0), size = (x) => Math.sqrt(x.r0 * x.r1); let hit = null;
  for (let i = 1; i < S.length; i++) {
    const a = S[i - 1], b = S[i], cut = 1 - size(b) / size(a), now = 1 - size(S[S.length - 1]) / size(a);
    if (cut >= 0.5 && now >= 0.5 && b.r0 < a.r0 * 0.7 && b.r1 < a.r1 * 0.7 && (!hit || cut > hit.cut)) hit = { t: b.t, cut, now };
  }
  return hit;
}
// One pool's record: daily for the past, hourly for the newest stretch (a new pool can be emptied on its first day). One request.
async function poolPullAt(url, pool, prio) {
  const f = 'reserve0 reserve1', r = await sgQuery(url, `{ d: pairDayDatas(first: 1000, orderBy: date, orderDirection: desc, where: { pairAddress: "${pool}" }) { t: date ${f} } h: pairHourDatas(first: 1000, orderBy: hourStartUnix, orderDirection: desc, where: { pair: "${pool}" }) { t: hourStartUnix ${f} } }`, null, 15000, true, prio);
  if (!r.data || !r.data.h || !r.data.d) return { unread: 'PulseX' };           // not the same as "nothing was pulled out"
  const row = (x) => ({ t: +x.t, r0: +x.reserve0, r1: +x.reserve1 }), h = r.data.h.map(row).reverse(), h0 = h.length ? h[0].t : Infinity;
  return poolPull(r.data.d.map(row).reverse().filter((x) => x.t + 86400 <= h0).concat(h));   // a day still inside the hourly stretch is already covered by it
}
// Its pool today AND its busiest PulseX pool ever: a drained token can be listed again somewhere else, and price sites then forget the old pool (ZKX did, 24 Dec 2026).
async function poolPullOf(tLow) {
  const prio = tLow === state.selectedAddress.toLowerCase() ? -0.998 : 2;   // the token on screen: right behind its two newest candle parts (js/04), ahead of older ones
  const awayP = dxPull(tLow).catch(() => ({ unread: mainElsewhere(tLow) }));
  const f = 'id volumeUSD', o = 'first: 1, orderBy: volumeUSD, orderDirection: desc', main = primaryPoolOf(tLow), info = main ? await sgResolvePair(main, null) : null;
  const ans = await Promise.all(sgUrls().map(async (url) => { const r = await sgQuery(url, `{ a: pairs(${o}, where: { token0: "${tLow}" }) { ${f} } b: pairs(${o}, where: { token1: "${tLow}" }) { ${f} } }`, null, 15000, true, prio); return r.data ? [...(r.data.a || []), ...(r.data.b || [])].map((p) => ({ url, pool: String(p.id).toLowerCase(), vol: +p.volumeUSD || 0 })) : null; }));
  const busiest = ans.flat().filter(Boolean).sort((a, b) => b.vol - a.vol)[0], look = info && !info.none ? [{ url: info.url, pool: main }] : [];
  if (busiest && busiest.pool !== main) look.push(busiest);
  const [away, ...hits] = await Promise.all([awayP, ...look.map(async (x) => { const p = await poolPullAt(x.url, x.pool, prio); return p && { ...p, old: x.pool !== main }; }).map((p) => p.catch(() => ({ unread: 'PulseX' })))]);
  const pulled = hits.filter((p) => p && p.t), missed = ans.includes(null) || hits.some((p) => p?.unread);
  return [away, pulled.find((p) => !p.old) || pulled[0] || (missed && !away?.unread ? { unread: 'PulseX' } : null)].filter(Boolean);   // away: its real pool on another exchange (or that it couldn't be read)
}
// liq = the money in its pools now, 0 when unknown
function poolPullLine(p, liq = 0) {
  if (p.unread !== undefined) return p.unread ? { lvl: 'info', unread: true, text: `Couldn't check just now whether money was ever pulled out of its ${p.unread === 'PulseX' ? 'PulseX pools' : `main pool, on ${p.unread}`}` } : null;
  const pct = (x) => `${x >= 0.99 ? 'over 99' : Math.round(x * 100)}%`, day = new Date(p.t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }), what = `${pct(p.cut)} went at once around ${day}`;
  if (p.dex) return { lvl: p.cut >= 0.9 ? 'danger' : 'caution', text: `Money was pulled out of its main pool, on ${p.dex}: ${pct(p.cut)} of the ${p.sym} in it went at once around ${day}, and ${p.now >= p.cut - 0.05 ? 'it wasn\'t put back' : 'most of it wasn\'t put back'}. It may have been moved to another pool, which this check can’t confirm` };
  if (p.old && liq >= 10000) return { lvl: 'info', text: `Money left its busiest earlier PulseX pool: ${what}. It now trades from another pool with ${formatCompactUsd(liq)} in it, so this may have been an ordinary move` };
  return { lvl: p.cut >= 0.9 ? 'danger' : 'caution', text: `Money was pulled out of its ${p.old ? 'busiest PulseX' : 'main'} pool: ${what}, and the pool is still ${pct(p.now)} smaller than before. It may have been moved to another pool, which this check can’t confirm` };
}

// A token you hold that isn't in your token list has no prices or pools loaded: without them its sale and liquidity checks came out empty.
async function ccMarket(tLow) {
  if (state.tokens.some((t) => t.address.toLowerCase() === tLow)) return;
  const got = await fetchDexPairsForToken(tLow); if (!got) return;
  lastPairs[tLow] = got; await loadVia(tLow).catch(() => {});
  const st = pickDexStats(tLow, got); if (st) { state.marketByAddr[tLow] = st.market; state.orderflowByAddr[tLow] = st.orderflow; }
}
// The explorer returns one page. A page dominated by contracts may contain
// fewer than ten ordinary holders. Never promote a partial count to a clean bill.
function ccHolderLine(share, count, more, holders) {
  if (!share || count < 1) return { lvl: 'unread', text: 'Couldn’t measure the share held by ordinary wallets.' };
  const { pct, burnt } = share, partial = count < 10 && more;
  const label = count === 1 ? 'The largest ordinary wallet holds' : `Top ${Math.min(count, 10)} ordinary wallets hold`;
  const suffix = partial ? ' · fewer than ten visible on the first page' : '';
  const lvl = pct > 0.5 ? 'danger' : pct > 0.25 ? 'caution' : partial ? 'unread' : 'ok';
  return { lvl, text: `${label} ${(pct * 100).toFixed(1)}% of the supply${burnt >= 0.01 ? ` (leaving out the ${(burnt * 100).toFixed(0)}% that's burned)` : ''}${holders ? ` · ${Number(holders).toLocaleString()} holders` : ''}${suffix}` };
}
async function runContractCheck(tLow) {
  await ccMarket(tLow).catch(() => {});
  const pulled = STABLE_TOKENS_SET.has(tLow) || tLow === PLS_NATIVE.toLowerCase() ? null : poolPullOf(tLow).catch(() => [{ unread: 'PulseX' }]);   // runs alongside the rest
  const items = [];
  const add = (lvl, text) => items.push({ lvl, text });
  // If the explorer can't be reached, say so: never report "not published" just because it didn't answer.
  const tok = await scanGet(`/tokens/${tLow}`);                                   // throws if unreachable
  const named = nameLines(tLow, String(tok?.symbol || ''), String(tok?.name || '')).catch(() => []);   // whose name is it carrying?
  let sc = await scanGet(`/smart-contracts/${tLow}`).catch((e) => { if (/explorer 404/.test(e.message)) return null; throw e; });
  items.push(...await named);
  // 1. is the code public?
  const verified = !!(sc && (sc.is_verified || sc.is_fully_verified || sc.source_code));
  if (verified) add('ok', `Code is public (verified on the explorer)${sc.name ? `: ${cleanLabel(sc.name, 40)}` : ''}`);
  else add('caution', 'Code isn\'t published, so nobody can check what it does');
  // 2. upgradeable?
  const impls = (sc && sc.implementations) || [];
  let abi = (sc && sc.abi) || [];
  const names = () => abi.filter(x => x.type === 'function').map(x => x.name);
  // the explorer doesn't always spot a proxy: the code having an implementation() says so too
  const proxy = impls.length > 0 || contractPowers(names()).proxy;
  if (proxy) {
    // The official bridge's tokens run shared code through a proxy that has no upgrade function of its own.
    const bridged = LIQ_KNOWN.has(tLow) && names().includes('getTokenProxyInterfacesVersion');
    add('caution', bridged ? 'Bridge token: the PulseChain bridge creates and burns it as coins move across, so it relies on that bridge' : 'Its code runs through a proxy: whoever controls it may be able to replace the code later');
    let at = String(impls[0]?.address || impls[0]?.address_hash || '').toLowerCase();
    if (!at) { const r = await rpcCall(tLow, '0x5c60da1b'); if (r && r.length >= 66) at = '0x' + r.slice(26, 66).toLowerCase(); }   // implementation()
    const impl = at ? await scanGet(`/smart-contracts/${at}`).catch(() => null) : null;
    if (impl && impl.abi) abi = abi.concat(impl.abi);
    else add('caution', 'The code behind the proxy couldn\'t be read, so its powers aren\'t listed here');
  }
  const pw = contractPowers(names()), feeP = tLow === PLS_NATIVE.toLowerCase() || STABLE_TOKENS_SET.has(tLow) ? null : measuredFee(tLow).catch(() => null);
  // 3. who's in control?
  let ownerActive = false, ownerIsCode = '', ownerAddr = pw.owner ? null : 'none', ownerUnread = false;
  if (pw.owner) {
    const res = await rpcCall(tLow, '0x8da5cb5b');      // owner()
    const owner = res && res.length >= 66 ? '0x' + res.slice(-40) : null;
    if (owner) ownerAddr = BURN_ADDRS.has(owner.toLowerCase()) ? 'renounced' : owner.toLowerCase();
    if (owner && !BURN_ADDRS.has(owner.toLowerCase())) {
      ownerActive = true;
      // an owner that's a published (verified) contract can only do what its code allows, e.g. a farm
      // minting rewards; a person's wallet, or unpublished code, can do anything the token allows
      const oa = await scanGet(`/addresses/${owner.toLowerCase()}`).catch(() => null);
      const short = `${owner.slice(0, 6)}…${owner.slice(-4)}`;
      if (oa && oa.is_contract && oa.is_verified) { ownerIsCode = oa.name ? cleanLabel(oa.name, 40) : 'a contract'; add('info', `Owner is the ${ownerIsCode} contract (${short}), which can only do what its published code allows. Who controls that contract isn't checked here`); }
      else if (oa && oa.is_contract) add('caution', `Owner is a contract with unpublished code (${short}): nobody can check what it can do`);
      else add('caution', `Owner is a personal wallet (${short}): that person can use the owner-only functions below`);
    } else if (owner && (proxy || pw.other || pw.roles)) add('caution', 'Ownership given up (renounced), but the code has other controls that may still be in use');
    else if (owner) add('ok', 'Ownership given up (renounced): no owner can change it');
    else { ownerUnread = true; add('unread', 'Couldn\'t read who owns it right now'); }
  } else if (verified && !pw.other && !pw.roles && !proxy) add('ok', 'No owner role spotted in the code');
  else if (verified && pw.other) add('caution', 'The code has a special controller (such as an admin or minter). Who that is isn\'t checked here');
  if (pw.roles) { ownerActive = true; add('caution', 'Uses admin roles: some wallets have special powers'); }
  // 4. what can the owner do?
  const power = (has, text) => {
    if (!has) return;
    const l = powerLine(text, { verified, active: ownerActive, unread: ownerUnread, code: ownerIsCode, renounced: ownerAddr === 'renounced', roles: pw.roles, other: pw.other, proxy });
    add(l.lvl, l.text);
  };
  power(pw.mint, 'Can create more tokens (minting), which dilutes holders');
  power(pw.block, 'Can block wallets from trading (blacklist)');
  power(pw.tax, 'Can change buy/sell taxes');
  power(pw.pause, 'Can pause or switch off trading');
  const fee = await feeP, cut = feeLine(fee, verified && names().some((x) => /fee|tax/i.test(x))); if (cut) add(cut.lvl, cut.text);
  if (pw.limits) add(ownerActive ? 'caution' : 'info', 'Has limits on how much one wallet can buy, sell or hold');
  if (verified && !pw.mint && !pw.block && !pw.tax && !pw.pause && !proxy) add('ok', 'No functions spotted for an owner to mint, block sellers, change taxes or pause trading');
  // 5. who holds it? (not meaningful for wrapped PLS or stablecoins, which are backed 1:1)
  if (tLow === PLS_NATIVE.toLowerCase() || STABLE_TOKENS_SET.has(tLow)) add('info', tLow === PLS_NATIVE.toLowerCase() ? 'Wrapped PLS: each WPLS is backed 1:1 by PLS, so who holds it says little about risk' : 'Stablecoin: who holds it says little about its risk');
  else try {
    const supply = Number(tok && tok.total_supply) || 0;
    const h = await scanGet(`/tokens/${tLow}/holders`);
    const pool = primaryPoolOf(tLow);
    let wallets = 0, n = 0;
    const sim = [];
    for (const it of h.items || []) {
      const a = String(it.address?.hash || '').toLowerCase();
      if (!BURN_ADDRS.has(a) && a !== pool) { try { sim.push({ addr: a, contract: !!it.address?.is_contract, value: BigInt(it.value || 0) }); } catch (_) {} }
      if (BURN_ADDRS.has(a) || a === pool || it.address?.is_contract) continue;   // burns, pools, lockers, bridges
      if (n++ < 10) wallets += Number(it.value) || 0;
    }
    const holderLine = ccHolderLine(topShare(h.items, supply, wallets), n, !!h.next_page_params, tok?.holders);
    add(holderLine.lvl, holderLine.text);
    const ss = await sellSimulation(tLow, sim, pool, ownerAddr).catch(() => null);
    if (ss && ss.ok) add('ok', 'In a simulated sale, a holder could send the token to its pool: the first step of every sale. The swap after it wasn\'t tried');
    else if (ss) add('danger', `Selling may be blocked: in a simulated sale, ${ss.tried === 1 ? 'the holder we tried couldn\'t' : `none of the ${ss.tried} holders we tried could`} send the token to its pool`);
    else items.push({ lvl: 'unread', text: 'Couldn\'t try out a sale just now, so this doesn\'t tell you whether it can be sold', again: true });
  } catch (_) { items.push({ lvl: 'unread', text: 'Couldn\'t read who holds it just now, or try out a sale: this doesn\'t tell you whether it can be sold', again: true }); }
  // 6. liquidity and age
  await loadVia(tLow).catch(() => {});   // what a token it mostly trades against is worth
  const liq = Math.max(poolLiquidityUsd(tLow), state.orderflowByAddr[tLow]?.top?.liq || 0);
  const money = liqItem(liq, state.orderflowByAddr[tLow]);
  if (money) items.push(money);
  else if (poolsEmpty(lastPairs[tLow])) add('danger', 'Its pool is empty: there\'s next to nothing left in it, so it can\'t really be sold');
  else if (getMarketData(tLow)) add('caution', 'Couldn\'t work out how much money is in its pool, so be extra careful: it may be hard to sell');   // paired only with a token we can't value
  const pull = await pulled; for (const p of pull || []) { const l = poolPullLine(p, liq); if (l) add(l.unread ? 'unread' : l.lvl, l.text); }
  const listedPool = (lastPairs[tLow] || []).find((p) => String(p.pairAddress).toLowerCase() === primaryPoolOf(tLow));
  const created = sgState.pairs[primaryPoolOf(tLow)]?.created || (mainElsewhere(tLow) ? Math.floor((Number(listedPool?.pairCreatedAt) || 0) / 1000) : 0);
  if (created) { const days = Math.floor((Date.now() / 1000 - created) / 86400); if (days < 30) add('caution', days < 1 ? 'New: its main pool is less than a day old' : `New: its main pool is only ${days} day${days === 1 ? '' : 's'} old`); }
  const verdict = checkVerdict(items); for (const x of items) if (x.lvl === 'unread') { x.lvl = 'info'; x.unread = true; }
  return { at: Date.now(), items, verdict, owner: ownerAddr, fee, incomplete: ownerUnread || !state.orderflowByAddr[tLow] || items.some(i => i.again || /^Couldn't check just now/.test(i.text)) };
}

// Every pool is against a coin we can value and together they hold under a dollar: known to be empty, not "couldn't work out". Pure.
function poolsEmpty(pairs) {
  const P = (pairs || []).filter((p) => p.chainId === 'pulsechain');
  return P.length > 0 && P.every((p) => (LIQ_KNOWN.has(liqAddr(p.baseToken)) || LIQ_KNOWN.has(liqAddr(p.quoteToken))) && Number(p.priceUsd) > 0 && Number.isFinite(p.liquidity?.base) && Number.isFinite(p.liquidity?.quote)) && sumLiq(P) < 1;
}
// "Liquidity $441K, $161K of it in the biggest pool (Liberty)". Pure.
function liqLine(biggest, of) {
  const total = of?.totalLiq || 0;
  return total > biggest * 1.05 ? `Liquidity ${formatCompactUsd(total)}, ${formatCompactUsd(biggest)} of it in the biggest pool (${of.top.dex})` : `Liquidity ${formatCompactUsd(biggest)}`;
}
// The money line, marked so it can follow the figure on the trades card. null = nothing known. Pure.
function liqItem(liq, of) {
  const thin = pdaiLiqLine(of?.allPools?.[0], of?.totalLiq);
  if (thin && liq >= 50000) return { lvl: 'caution', text: thin, money: true };
  if (liq > 0 && liq < 10000) { const total = Math.max(of?.totalLiq || 0, liq), one = total > liq * 1.05 && of?.top?.dex ? `, ${formatCompactUsd(liq)} of it in the biggest (${of.top.dex})` : '';
    return { lvl: 'danger', text: `Only ${formatCompactUsd(total)} in its pools${one}: ${total < 1000 ? 'even a small sale moves the price a lot' : 'selling even a few hundred dollars moves the price'}`, money: true }; }
  return liq > 0 ? { lvl: liq < 10000 ? 'danger' : liq < 50000 ? 'caution' : 'ok', text: `${liqLine(liq, of)}${liq < 50000 ? ': selling a large amount would move the price a lot' : ''}`, money: true } : null;
}
// More pools are found after the check has run (js/03, js/06c), and the trades card counts them at once: the check says the same figure. (js/06 renderOrderflowBar)
function liqFollow(tLow) {
  const r = contractChecks[tLow], i = r && !r.pending && r.items ? r.items.findIndex((x) => x.money) : -1, of = state.orderflowByAddr[tLow]; if (i < 0 || !of) return;
  const now = liqItem(Math.max(poolLiquidityUsd(tLow), of.top?.liq || 0), of); if (!now || (now.text === r.items[i].text && now.lvl === r.items[i].lvl)) return;
  const items = r.items.map((x, k) => (k === i ? now : x));
  contractChecks[tLow] = { ...r, items, verdict: checkVerdict(items.map((x) => (x.unread ? { ...x, lvl: 'unread' } : x))) }; renderContractCard();
}
// The main pool is paired with pDAI and price sites show far more than anyone could take out. Pure: '' = nothing to say.
function pdaiLiqLine(pool, total) {
  if (!pool?.siteUsd || pool.siteUsd < 2 * pool.liquidityUsd) return '';
  return `Liquidity is really about ${formatCompactUsd(Math.max(pool.liquidityUsd, total || 0))}, not the ${formatCompactUsd(pool.siteUsd)} price sites show. Its main pool is paired with pDAI, and pDAI's own biggest pool only holds about ${formatCompactUsd(PDAI_OUT)}`;
}

// The headline. A check that couldn't finish says so: it is never a warning about the token, and never a clean bill of health. (pure)
function checkVerdict(items) {
  const n = (l) => items.filter((x) => (x.unread ? 'unread' : x.lvl) === l).length, d = n('danger'), c = n('caution'), u = n('unread'), left = u ? `${u} check${u === 1 ? '' : 's'} couldn't finish` : '';
  if (d) return { lvl: 'danger', text: `High risk: ${d} serious warning${d === 1 ? '' : 's'}` };
  if (c) return { lvl: 'caution', text: `${c} thing${c === 1 ? '' : 's'} to be careful about${left ? `, ${left}` : ''}` };
  return left ? { lvl: 'info', text: `Nothing bad found so far, but ${left}` } : { lvl: 'ok', text: 'No red flags found' };
}

async function checkSelectedContract(force) {
  const tLow = state.selectedAddress.toLowerCase();
  const have = contractChecks[tLow];
  if (typeof kickSellCheck === 'function') kickSellCheck(tLow);
  if (!force && have && (have.pending || Date.now() - have.at < (have.incomplete ? (have.tries ? 60000 * 2 ** (have.tries - 1) : 15000) : CC_TTL))) { renderContractCard(); return; }
  contractChecks[tLow] = { ...(have || {}), pending: true };
  renderContractCard();
  try { contractChecks[tLow] = { ...await runContractCheck(tLow), tries: have?.incomplete ? Math.min(5, (have.tries || 0) + 1) : 0 }; }   // still incomplete: 15 seconds, then 1, 2, 4… up to 16 minutes apart
  catch (_) { contractChecks[tLow] = { at: Date.now() - CC_TTL + 60000, items: [], verdict: { lvl: 'info', text: 'Couldn\'t reach the PulseChain explorer right now, so the token couldn\'t be checked. Trying again in a minute.' } }; }
  renderContractCard();
}

// The strip under the price is red only for a serious warning, with its main reason (money pulled out first, then the rest in order). Pure: '' = no strip.
function tokWarnText(r) {
  if (!r || !r.verdict || r.verdict.lvl !== 'danger') return '';
  const bad = r.items.filter((x) => x.lvl === 'danger').map((x) => x.text), first = bad.find((t) => /^Money was pulled/.test(t)) || bad[0] || '';
  const short = first.split(/, and |, \$|\. |: selling |: even |: in a sim/)[0], more = bad.length - 1;
  return `${short}${more > 0 ? ` (+${more} more)` : ''}`;
}
function renderTokWarn(r) {
  const el = $('tok-warn'); if (!el) return;
  const text = tokWarnText(r);
  // anything else is a quiet line saying what the check found: the check itself is well below the chart, so new people never saw it
  const v = r && r.verdict && !(r.pending && !r.items) ? r.verdict : null, plain = !v ? 'reading the contract…' : v.lvl === 'info' ? (r.items.length ? 'nothing bad so far, not all checked' : "couldn't be checked right now") : v.text.charAt(0).toLowerCase() + v.text.slice(1);
  el.classList.remove('hidden'); el.classList.toggle('quiet', !text);
  setHTML(el, text ? `<b>✕ High risk</b><span>${text.slice(0, 220).replace(/[<>&"]/g, '')}</span><i>See why ›</i>` : `<b>${!v || v.lvl === 'info' ? '•' : v.lvl === 'ok' ? '✓' : '!'} Token check:</b><span class="${v ? v.lvl : 'info'}">${plain}</span><i>See it ›</i>`);
  if (!el.dataset.b) { el.dataset.b = '1'; el.addEventListener('click', () => { ccOpen = true; renderContractCard(); if (!ccBeside()) { winJump(); const c = $('contract-card'); c.tabIndex = -1; c.focus({ preventScroll: true }); scrollToCard(c); } }); }
}
// On demand only. A token can pretend to be a pool, so require its known
// V2-style factory to return this pair. Verify balances at one block.
const ccLpWord = v => /^0x[0-9a-f]{64}$/i.test(v);
function ccLpPct(supply, balances) {
  if (!ccLpWord(supply) || !balances.length || !balances.every(ccLpWord)) return null;
  const total = BigInt(supply), burned = balances.reduce((s, v) => s + BigInt(v), 0n);
  if (total <= 0n || burned > total) return null;
  if (!burned) return '0%';
  const bp = burned * 10000n / total;
  return bp ? (Number(bp) / 100).toFixed(2) + '%' : 'under 0.01%';
}
async function ccLpRead(low, pool) {
  if (!isAddr(pool) || !isAddr(low)) return null;
  const [block, factory, token0, token1] = await rpcBatch([{ method: 'eth_blockNumber', params: [] },
    ...['0xc45a0155', '0x0dfe1681', '0xd21220a7'].map(data => aplCall(pool, data))]) || [];
  const address = w => /^0x0{24}[0-9a-f]{40}$/i.test(w) ? aplAddr(w) : '';
  const f = address(factory), a = address(token0), b = address(token1);
  if (!/^0x[0-9a-f]+$/i.test(block) || !APL_V2[f] || !a || !b || a === b || (low !== a && low !== b)) return null;
  const [pair, supply, ...held] = await rpcBatch([
    aplCall(f, '0xe6a43905' + pad32(a) + pad32(b), block),
    aplCall(pool, '0x18160ddd', block),
    ...[...BURN_ADDRS].map(addr => aplCall(pool, '0x70a08231' + pad32(addr), block))
  ]) || [];
  if (address(pair) !== pool || held.length !== BURN_ADDRS.size) return null;
  const pct = ccLpPct(supply, held);
  return pct ? { pct, dex: APL_V2[f].join(' '), block: BigInt(block).toString() } : null;
}
// What a burned share means, for someone who has never heard of LP. (pure)
function ccLpSay({ pct, dex, block }) {
  const none = pct === '0%' || pct === 'under 0.01%', v = parseFloat(pct), most = !none && v >= 95;
  return `${none ? 'Yes: next to none of it is locked away for good that we can see.' : most ? `Hardly: ${pct} of it is locked away for good.` : `Partly: ${pct} of it is locked away for good, the other ${+(100 - v).toFixed(2)}% isn’t that we can see.`} Whoever puts money in a pool gets shares (“LP”) and can use them to take it out again. Shares sent to a burn address can never be used. ${most ? '' : 'The rest may still be locked some other way, which isn’t checked here. Many well-known tokens have unlocked pools too. '}Its main pool, ${dex}, read at block ${Number(block).toLocaleString('en-GB')}.`;
}
let ccLpView;
function ccLpHtml(low) {
  const pool = primaryPoolOf(low);
  if (!isAddr(pool)) return '';
  const view = ccLpView?.low === low && ccLpView.pool === pool ? ccLpView : null;
  return `${view ? '<p class="text-[12px] font-bold text-slate-200" style="margin-top:8px">Could the money be taken out of its pool?</p>' : ''}<button type="button" class="lg-link" style="min-height:40px" data-cc-lp="${pool}" ${view?.busy ? 'disabled' : ''}>${view?.busy ? 'Reading the pool…' : view ? 'Check again' : 'Could the money be taken out of its pool?'}</button>
    <p class="text-[11px] text-slate-300" role="status">${view?.text || ''}</p>`;
}
async function ccLpOpen(pool) {
  const low = state.selectedAddress.toLowerCase();
  if (pool !== primaryPoolOf(low)) return;
  const view = ccLpView = { low, pool, busy: true };
  renderContractCard();
  const result = await ccLpRead(low, pool).catch(() => null);
  if (view !== ccLpView) return;
  view.busy = false;
  view.text = result
    ? ccLpSay(result)
    : 'Couldn’t check this. Either the chain didn’t answer, or its main pool isn’t a kind this check can read (V3 pools aren’t). That says nothing good or bad about the token.';
  if (state.selectedAddress.toLowerCase() === low && primaryPoolOf(low) === pool) renderContractCard();
}
function renderContractCard() {
  const el = $('contract-card'); if (!el) return;
  const tLow = state.selectedAddress.toLowerCase(), sym = getTokenMeta(tLow).symbol, r = contractChecks[tLow];
  renderTokWarn(r);
  const col = { ok: 'text-thrustGreen', info: 'text-slate-300', caution: 'text-solarAmber', danger: 'text-dangerRed' };
  const icon = { ok: '✓', info: '•', caution: '!', danger: '✕' };
  const open = ccOpen || (r && r.verdict && r.verdict.lvl === 'danger');   // serious warnings never hide
  const body = !r || (r.pending && !r.items)
    ? '<p class="text-[11px] text-slate-500 mt-2">Reading the contract on the PulseChain explorer…</p>'
    : !r.items.length ? `<p class="mt-2 font-extrabold text-sm ${col[r.verdict.lvl]}">${icon[r.verdict.lvl]} ${r.verdict.text}</p><div>`   // nothing was read: no Details to open
    : `<button data-cc-toggle class="mt-2 w-full flex items-center justify-between gap-2 text-left"><span class="font-extrabold text-sm ${col[r.verdict.lvl]}">${icon[r.verdict.lvl]} ${r.verdict.text}</span><span class="text-[11px] text-pulseCyan font-bold whitespace-nowrap">${open ? 'Hide ▴' : 'Details ▾'}</span></button>
       <div class="${open ? '' : 'hidden'}"><div class="mt-1.5 flex flex-col gap-1 text-[11px]">${r.items.map(x => `<div class="flex gap-2"><b class="${col[x.lvl]} w-3 text-center flex-none">${icon[x.lvl]}</b><span class="${x.lvl === 'ok' || x.lvl === 'info' ? 'text-slate-300' : col[x.lvl]}">${x.text}</span></div>`).join('')}</div>`;
  setHTML(el, `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('check')} Token check · ${sym}</h2>
      <span class="flex gap-3"><button data-share-card class="text-[10px] text-pulseCyan font-bold" title="Make a picture of these checks to post on X, Telegram…">Share</button>${typeof PUBLIC_LAUNCH !== 'undefined' && PUBLIC_LAUNCH ? `<button data-token-link="${tLow}" class="text-[10px] text-pulseCyan font-bold" title="Copy a link that opens this token's checks">Link</button>` : ''}<a href="https://scan.pulsechain.com/token/${tLow}" target="_blank" rel="noopener noreferrer" class="text-[10px] text-pulseCyan">explorer ↗</a></span></div>
    ${body}
    ${r?.items?.length ? ccLpHtml(tLow) : ''}
    ${typeof sellCheckHtml === 'function' ? sellCheckHtml(tLow) : ''}
    <p class="text-[10px] text-slate-500 mt-2">Automatic checks of the contract, holders and liquidity. They can miss things, so a clean result isn't a guarantee.</p>${r && r.items && !(r.pending && !r.items) ? '</div>' : ''}`);
  if (!el.dataset.ccb) { el.dataset.ccb = '1'; el.addEventListener('click', (e) => { const lp = e.target.closest('[data-cc-lp]'); if (lp) return ccLpOpen(lp.dataset.ccLp); if (e.target.closest('[data-cc-toggle]')) { ccOpen = !ccOpen; renderContractCard(); } }); }
}
const ccBeside = () => typeof innerWidth === 'number' && innerWidth >= 1280;   // it sits beside the chart (css/look-clean.css), with room for its details and nothing to scroll to
let ccOpen = ccBeside();   // the token check's details: closed until you tap, except there
if (typeof window !== 'undefined') renderTokWarn(null);   // its line is there from the start (index.html), so the chart doesn't jump when the check arrives
if (typeof module !== 'undefined') module.exports = { checkVerdict, ccHolderLine, topShare, ccLpSay, poolsEmpty, contractPowers, powerLine, liqItem, liqLine, poolPull, poolPullLine, tokWarnText };
