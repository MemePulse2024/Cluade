// =========================================================================
// 7j. WHALES — live big-money flow, a whale finder, and wallets you choose to watch
//     (all public on-chain data; wallets are anonymous unless you name them yourself)
// =========================================================================
const whaleFlow = { by: {}, running: false, at: 0 };
const isCoreToken = (a) => state.tokens.some(x => x.address.toLowerCase() === a) && isTradeTarget(a);
async function bigSwapsFor(tLow, sinceSec, minUsd, first, withFrom) {
  await loadVia(tLow).catch(() => {});
  if (mainElsewhere(tLow)) {                                    // Liberty, 9mm, 9inch: read from the chain (js/06b)
    const rows = wfCombine(await dxTrades(tLow, sinceSec)).filter(r => r.usd >= minUsd).sort((a, b) => b.usd - a.usd).slice(0, first);
    if (withFrom) await chainSendersAll(rows);
    return rows.map(r => ({ t: r.t, usd: r.usd, side: r.side, amt: r.amt, from: r.who || '' }));
  }
  const pool = primaryPoolOf(tLow);
  if (!pool) return null;
  const info = await sgResolvePair(pool, null);
  if (!info || info.none) return null;
  const isT0 = info.t0 === tLow;
  const q = `{ s: swaps(first: ${first}, orderBy: amountUSD, orderDirection: desc, where: { pair: "${pool}", timestamp_gte: ${Math.floor(sinceSec)}, amountUSD_gte: "${Math.round(minUsd)}" }) { timestamp amountUSD amount0In amount0Out amount1In amount1Out${withFrom ? ' from' : ''} } }`;
  const r = await sgQuery(info.url, q, null, 20000, true, 4);
  if (!r || !r.data || !Array.isArray(r.data.s)) return null;
  return r.data.s.map(x => {
    const tokOut = Number(isT0 ? x.amount0Out : x.amount1Out), tokIn = Number(isT0 ? x.amount0In : x.amount1In);
    return { t: Number(x.timestamp), usd: Number(x.amountUSD), side: tokOut > tokIn ? 'buy' : 'sell', amt: Math.abs(tokOut - tokIn), from: x.from ? String(x.from).toLowerCase() : '' };
  });
}
// net big-money flow per core token over the last 24h (refreshed every 10 min while open)
async function refreshWhaleFlow(force) {
  if (whaleFlow.running || (!force && Date.now() - whaleFlow.at < 10 * 60e3)) return;
  whaleFlow.running = true;
  try {
    const since = Date.now() / 1000 - 86400;
    for (const t of state.tokens.map(x => x.address.toLowerCase()).filter(isCoreToken)) {
      const liq = poolLiquidityUsd(t) || 0;
      const minUsd = Math.max(500, liq * 0.002);
      const sw = await bigSwapsFor(t, since, minUsd, 300, false).catch(() => null);
      if (!sw) continue;
      const b = sw.filter(x => x.side === 'buy'), s2 = sw.filter(x => x.side === 'sell');
      whaleFlow.by[t] = { at: Date.now(), minUsd, buyUsd: b.reduce((a, x) => a + x.usd, 0), sellUsd: s2.reduce((a, x) => a + x.usd, 0), nBuy: b.length, nSell: s2.length };
    }
    whaleFlow.at = Date.now();
  } finally { whaleFlow.running = false; }
  try { candMemo.at = 0; renderBestTrade(); renderStrength(); renderWhales(); } catch (_) {}
}

// ---------- watched wallets ----------
const WHALE_KEY = 'pulsesignal_pro_whales';
// auto: follow each day's most active whales by themselves (on unless turned off); active: wallet → last PulseX trade
const whales = (() => {
  const d = { list: [], feed: [], found: [], finding: false, foundAt: 0, err: '', auto: true, autoDay: '', active: {}, activeAt: 0 };
  try { const j = JSON.parse(localStorage.getItem(WHALE_KEY) || '{}'); return { ...d, list: Array.isArray(j.list) ? j.list : [], feed: Array.isArray(j.feed) ? j.feed : [], found: Array.isArray(j.found) ? j.found : [], foundAt: Number(j.foundAt) || 0, auto: j.auto !== false, autoDay: String(j.autoDay || ''), active: j.active && typeof j.active === 'object' ? j.active : {}, activeAt: Number(j.activeAt) || 0 }; } catch (_) { return d; }
})();
function saveWhales() { try { localStorage.setItem(WHALE_KEY, JSON.stringify({ list: whales.list, feed: whales.feed.slice(0, 120), found: whales.found.slice(0, 30), foundAt: whales.foundAt, auto: whales.auto, autoDay: whales.autoDay, active: whales.active, activeAt: whales.activeAt })); } catch (_) {} }
const shortAddr = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
// When did a watched wallet last trade (PulseX swaps, or a core-token move seen by the watcher)? Unix seconds or 0.
function whaleLastSeen(addr) { return Math.max(Number(whales.active[addr]) || 0, ...whales.feed.filter(f => f.addr === addr).map(f => f.time), 0); }
// = no trade for 7 days (only judged once activity has been read, and not for wallets added in the last 7 days)
function whaleInactive(w) { return !!whales.activeAt && Date.now() - (w.addedAt || 0) > 7 * 86400e3 && Date.now() / 1000 - whaleLastSeen(w.addr) > 7 * 86400; }
function watchWallet(addr, label) {
  addr = String(addr || '').trim().toLowerCase();
  if (!isAddr(addr)) { showToast('That isn’t a wallet address (0x… 42 characters)'); return; }
  if (whales.list.some(w => w.addr === addr)) { showToast('Already watching that wallet'); return; }
  if (whales.list.length >= 25) { showToast('You can watch up to 25 wallets — remove one first'); return; }
  whales.list.push({ addr, label: (label || '').trim().slice(0, 24) || `Whale ${whales.list.length + 1}`, addedAt: Date.now(), lastBlock: 0 });
  saveWhales(); renderWhales();
  showToast('Watching — you’ll get an alert when it buys or sells a core token');
  pollWatched(true);
}
function unwatchWallet(addr) { whales.list = whales.list.filter(w => w.addr !== addr); whales.feed = whales.feed.filter(f => f.addr !== addr); saveWhales(); renderWhales(); }
// how many watched wallets bought vs sold a token in the last 24h
function watchedConsensus(tLow) {
  const since = Date.now() / 1000 - 86400, buy = new Set(), sell = new Set();
  for (const f of whales.feed) if (f.time >= since && f.tok === tLow) (f.side === 'buy' ? buy : sell).add(f.addr);
  return { buy: buy.size, sell: sell.size };
}
let watchBusy = false;
async function pollWatched(quietFirst) {
  if (watchBusy || !whales.list.length) return;
  watchBusy = true;
  try {
    const bn = await rpcBatch([{ method: 'eth_blockNumber', params: [] }]);
    const head = bn && bn[0] ? Number(hexToBig(bn[0])) : 0;
    if (!head) return;
    const alerts = [];
    for (const w of whales.list) {
      const first = !w.lastBlock;
      const from = first ? head - 8640 : Math.max(head - 8640, w.lastBlock - 10);   // first look: the last 24h
      let trades = [];
      try { trades = await chainTradesFor(w.addr, from, head, new Set(whales.feed.filter(f => f.addr === w.addr).map(f => f.tx))); } catch (_) { continue; }
      w.lastBlock = head;
      for (const t of trades) {
        const moves = [];
        if (isCoreToken(t.buyTok) && !(t.buyTok === PLS_NATIVE.toLowerCase() && isCoreToken(t.sellTok))) moves.push({ side: 'buy', tok: t.buyTok, sym: t.buySym, amt: t.buyAmt });
        if (isCoreToken(t.sellTok) && !(t.sellTok === PLS_NATIVE.toLowerCase() && isCoreToken(t.buyTok))) moves.push({ side: 'sell', tok: t.sellTok, sym: t.sellSym, amt: t.sellAmt });   // paying with PLS isn't “selling PLS”
        for (const mv of moves) {
          whales.feed.unshift({ addr: w.addr, label: w.label, tx: t.tx, time: t.time, usd: t.usd, ...mv });
          if (!first && !quietFirst && t.usd >= 250) alerts.push([`${w.label} ${mv.side === 'buy' ? 'bought' : 'sold'} ${mv.sym}`, `${formatCompactUsd(t.usd)} · ${formatCompactUnits(mv.amt)} ${mv.sym} · ${t.legs > 3 ? 'via aggregator' : 'swap'}`]);
        }
      }
    }
    whales.feed.sort((a, b) => b.time - a.time);
    whales.feed = whales.feed.slice(0, 120);
    saveWhales();
    for (const [a, b] of alerts.slice(0, 4)) alertUser(a, b, 'info');
  } finally { watchBusy = false; }
  try { candMemo.at = 0; renderWhales(); renderBestTrade(); } catch (_) {}
}

// ---------- whale finder: the wallets moving the most money in core-token pools (last 7 days) ----------
async function findWhales() {
  if (whales.finding) return;
  whales.finding = true; whales.err = ''; renderWhales();
  try {
    const since = Date.now() / 1000 - 7 * 86400;
    const by = new Map();
    for (const t of state.tokens.map(x => x.address.toLowerCase()).filter(isCoreToken)) {
      const sw = await bigSwapsFor(t, since, 1000, 500, true).catch(() => null);
      if (!sw) continue;
      const sym = getTokenMeta(t).symbol;
      for (const x of sw) {
        if (!x.from) continue;
        let e = by.get(x.from);
        if (!e) { e = { addr: x.from, vol: 0, n: 0, last: 0, toks: {} }; by.set(x.from, e); }
        e.vol += x.usd; e.n++; e.last = Math.max(e.last, x.t);
        const k = e.toks[sym] || (e.toks[sym] = { buy: 0, sell: 0 });
        k[x.side] += x.usd;
      }
    }
    const rows = [...by.values()].map(e => {
      const sides = Object.values(e.toks);
      const both = sides.reduce((a, k) => a + Math.min(k.buy, k.sell), 0) * 2;
      e.botLike = e.n >= 12 && both / Math.max(1, e.vol) > 0.6;               // buys ≈ sells, many trades = arbitrage / MEV bot
      e.net = Object.entries(e.toks).map(([sym, k]) => ({ sym, net: k.buy - k.sell })).sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
      return e;
    }).filter(e => e.last >= Date.now() / 1000 - 2 * 86400)                 // only wallets still trading: active in the last 2 days
      .sort((a, b) => (a.botLike - b.botLike) || b.vol - a.vol).slice(0, 30);
    whales.found = rows; whales.foundAt = Date.now(); saveWhales();
    if (!rows.length) whales.err = 'No active big traders found (none traded in the last 2 days, or the PulseX data service is busy — try again).';
  } catch (e) { whales.err = 'Couldn’t reach the PulseX data service — try again in a minute.'; }
  finally { whales.finding = false; renderWhales(); }
}

// ---------- big-trade feed: every buy and sell above a size you choose, for any token, with the wallet's holder rank ----------
const WF_KEY = 'pulsesignal_whale_feed';
const wf = (() => { const d = { tok: '', minUsd: 10000, hours: 24, top: 0, view: 'trades', hPeople: false, hShown: 50 }; try { return { ...d, ...JSON.parse(localStorage.getItem(WF_KEY) || '{}'), rows: [], loading: false, err: '', at: 0, key: '' }; } catch (_) { return { ...d, rows: [], loading: false, err: '', at: 0, key: '' }; } })();
const wfHolders = {};          // token → { at, ranks: Map(addr → { rank, bal, contract }), n, loading }
const WF_SIZES = [1000, 5000, 10000, 25000, 50000, 100000, 250000];
const wfSave = () => { try { localStorage.setItem(WF_KEY, JSON.stringify({ tok: wf.tok, minUsd: wf.minUsd, hours: wf.hours, top: wf.top, view: wf.view, hPeople: wf.hPeople })); } catch (_) {} };
const wfUsd = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : `$${Math.round(v)}`);

// The token's biggest PulseX pools (up to 4), so trades routed through any of them are caught.
// Every meaningful PulseX pool holding the token (both PulseX versions, up to 150 a side, biggest first), so a trade in
// any of them is caught, not just the main pool. Cached for 30 minutes.
const wfPoolCache = {};
// A PulseX data request, retried up to 3 times (the service is sometimes briefly busy). Returns the data or null.
async function wfSg(url, q) {
  for (let a = 0; a < 3; a++) {
    const r = await sgQuery(url, q, null, 30000, true, 4).catch(() => null);
    if (r && r.data) return r.data;
    await sleep(1200 * (a + 1));
  }
  return null;
}
async function wfPools(tLow) {
  const c = wfPoolCache[tLow]; if (c && Date.now() - c.at < 30 * 60e3) return c.byUrl;
  const byUrl = {};
  for (const url of sgUrls()) {
    const d = await wfSg(url, ownPoolsAsk(tLow)); if (d) byUrl[url] = ownPoolsIds(d);   // "no pools there" isn't "couldn't be read"
  }
  if (!Object.keys(byUrl).length) { const pin = primaryPoolOf(tLow); if (pin) for (const url of sgUrls()) byUrl[url] = [pin]; }
  if (Object.keys(byUrl).length === sgUrls().length) wfPoolCache[tLow] = { at: Date.now(), byUrl };   // only remember a complete list
  return byUrl;
}
// One piece of a trade, from the token's side. Pieces of the same transaction are added up later.
function wfPieceFromSwap(x, tLow) {
  const isT0 = String(x.pair?.token0?.id || '').toLowerCase() === tLow;
  const tokOut = Number(isT0 ? x.amount0Out : x.amount1Out), tokIn = Number(isT0 ? x.amount0In : x.amount1In);
  return { id: String(x.id || ''), tx: String(x.transaction?.id || String(x.id).split('-')[0]).toLowerCase(), side: tokOut > tokIn ? 'buy' : 'sell', usd: Number(x.amountUSD) || 0, amt: Math.abs(tokOut - tokIn), t: Number(x.timestamp), who: String(x.from || '').toLowerCase(), other: String((isT0 ? x.pair?.token1?.id : x.pair?.token0?.id) || '').toLowerCase() };
}
// The exchange's own dollar figure for a swap against a little-known coin can be wildly wrong: 1,993 PCOCK ($28) for DREDD was listed as
// $64,684 on 27 Dec 2026. Those are valued at the token's own price now instead (est), or left out when it has none. (pure)
function wfFairUsd(pieces, px) {
  return pieces.filter((p) => !p.other || LIQ_KNOWN.has(p.other) || px > 0).map((p) => (!p.other || LIQ_KNOWN.has(p.other) ? p : { ...p, usd: p.amt * px, est: true }));
}
// Add up every piece of each transaction (a trade routed through several pools or split by an aggregator counts once,
// at its full size). A transaction that both buys and sells the token is an arbitrage bot: left out and counted. (pure)
function wfCombine(pieces) {
  const out = new Map();
  for (const p of pieces) {
    if (!(p.usd > 0) || !p.tx) continue;
    const k = `${p.tx}:${p.side}`, o = out.get(k);
    if (o) { o.usd += p.usd; o.amt += p.amt; o.n++; if (!o.who && p.who) o.who = p.who; if (p.est) o.est = true; }
    else out.set(k, { ...p, n: 1 });
  }
  const rows = [...out.values()], both = new Set(rows.filter(r => r.side === 'sell' && out.has(`${r.tx}:buy`)).map(r => r.tx));
  const res = rows.filter(r => !both.has(r.tx)).sort((a, b) => b.t - a.t);
  res.bots = both.size;
  return res;
}
// A transaction read in full, as one trade: what it bought of the token less what it sold of it. When almost nothing is left the token was only
// passed through: both halves stay, and wfCombine leaves them out and counts them. whole(tx): was every piece of it read? (pure)
function wfNet(pieces, whole) {
  const by = new Map(), out = [], sum = (a, f) => a.reduce((u, p) => u + f(p), 0);
  for (const p of pieces) if (whole(p.tx)) by.set(p.tx, [...(by.get(p.tx) || []), p]); else out.push(p);
  for (const list of by.values()) {
    const got = sum(list, p => p.side === 'buy' ? p.amt : 0), gave = sum(list, p => p.side === 'sell' ? p.amt : 0), net = Math.abs(got - gave), read = list.filter(p => !p.leg && p.usd > 0 && p.amt > 0);
    if (!read.length || net < 0.1 * Math.max(got, gave)) { out.push(...list); continue; }
    out.push({ ...read[0], id: `net:${read[0].tx}`, side: got > gave ? 'buy' : 'sell', amt: net, usd: net * sum(read, p => p.usd) / sum(read, p => p.amt), ...(read.some(p => p.est) ? { est: true } : {}) });   // the pieces the service left out, at the price the others got
  }
  return out;
}
// Whose trade was it? The wallet that sends a transaction is often only the carrier: an order service or a bridge doing it for somebody else.
// On 1 Jan 2027 that was 20 of 104 rows. rc: the chain's own record. -> { gone: true } the token only passed through, { who } the sender traded,
// { ask: wallet } somebody else gave or got (nearly) all of it, or null when it can't be told. (pure)
const WF_VAULT = '0x2170c741c41531aec20e7c107c24eecfdd15e69c9bb0a8dd37b1840b9e0b207b';   // a trade in PHUX's shared vault
function wfWhose(m, rc, tLow, dec) {
  const net = new Map(), pools = new Set(), at = (x) => '0x' + String(x || '').slice(-40).toLowerCase(), add = (a, v) => net.set(a, (net.get(a) || 0) + v), sign = m.side === 'buy' ? 1 : -1;
  const from = String(rc?.from || '').toLowerCase(); if (!from || !Array.isArray(rc.logs)) return null;
  for (const l of rc.logs) {
    const kind = l.topics?.[0], v = Number(BigInt(String(l.data || '0x0').slice(0, 66).replace(/^0x$/, '0x0'))) / 10 ** dec;
    if (FEE_SWAPS.has(kind) || kind === WF_VAULT) pools.add(String(l.address).toLowerCase());
    if (String(l.address).toLowerCase() !== tLow) continue;
    if (kind === TOPIC_TRANSFER && l.topics.length === 3) { add(at(l.topics[1]), -v); add(at(l.topics[2]), v); }
    else if (kind === TOPIC_DEPOSIT) { add(at(l.topics[1]), v); add('plain', -v); } else if (kind === TOPIC_WITHDRAWAL) { add(at(l.topics[1]), -v); add('plain', v); }
  }
  // the chain's own count of what the pools took or gave: more than was read when one of them is on an exchange nobody lists
  const all = -sign * [...pools].reduce((u, p) => u + (net.get(p) || 0), 0), amt = all > m.amt * 1.02 ? all : m.amt, mine = (v) => ({ who: from, ...(amt > m.amt && v >= 0.9 * amt ? { amt } : {}) });
  if (sign * (net.get(from) || 0) >= 0.5 * m.amt) return mine(sign * net.get(from));
  const others = [...net].filter(([a, v]) => !pools.has(a) && a !== from && sign * v >= 0.1 * m.amt);
  if (!others.length) return net.size ? { gone: true } : null;
  const one = others.filter(([a, v]) => a !== 'plain' && !/^0x0{40}$/.test(a) && sign * v >= 0.9 * m.amt);
  return others.length === 1 && one.length === 1 ? { ask: one[0][0], ...(amt > m.amt && sign * one[0][1] >= 0.9 * amt ? { amt } : {}) } : mine(others.length === 1 ? sign * others[0][1] : 0);
}
const wfTold = new Map();                                    // token:transaction:side -> what wfWhose said, so a refresh asks only about new ones
// Puts the right wallet on up to 100 rows and takes out the ones that were no trade: about 45 KB per 20. Returns how many were taken out, or null when the chain didn't answer.
async function wfTrace(tLow, rows, max = 100) {
  const key = (m) => `${tLow}:${m.tx}:${m.side}`, need = rows.slice(0, max).filter(m => !wfTold.has(key(m))), dec = await chainDecOf(tLow); let all = dec !== null;
  for (let i = 0; all && i < need.length; i += 20) {
    const some = need.slice(i, i + 20), rcs = await rpcBatch(some.map(m => ({ method: 'eth_getTransactionReceipt', params: [m.tx] })));
    const said = some.map((m, k) => rcs?.[k] ? wfWhose(m, rcs[k], tLow, dec) : undefined), ask = [...new Set(said.map(x => x?.ask).filter(Boolean))];
    const code = ask.length ? await rpcBatch(ask.map(a => ({ method: 'eth_getCode', params: [a, 'latest'] }))) : [];
    some.forEach((m, k) => {
      let x = said[k]; if (x === undefined) { all = false; return; }
      if (x?.ask) { const c = code?.[ask.indexOf(x.ask)]; if (c == null) { all = false; return; } x = { ...x, who: c === '0x' || /^0xef0100/i.test(c) ? x.ask : String(rcs[k].from).toLowerCase() }; }   // a contract isn't a person: the sender stays
      wfTold.set(key(m), x || {});
    });
  }
  if (wfTold.size > 4000) wfTold.clear();
  let gone = 0;
  for (let i = Math.min(max, rows.length) - 1; i >= 0; i--) { const x = wfTold.get(key(rows[i])); if (x?.gone) { rows.splice(i, 1); gone++; } else if (x?.who) { const m = rows[i]; m.who = x.who; if (x.amt > m.amt) { m.usd *= x.amt / m.amt; m.amt = x.amt; } } }
  return all ? gone : null;
}
function wfMerge(swaps, tLow) { return wfCombine((swaps || []).map(x => wfPieceFromSwap(x, tLow))); }
// Other DEXes for the tokens that trade too often to read from the chain here (PLS, HEX): GeckoTerminal's trade lists (last 24
// hours only, up to 300 trades a pool). Throws when none of them answered.
async function wfOtherDexPieces(tLow, minPiece) {
  const [listed] = await Promise.all([fetchDexPairsForToken(tLow), loadExtraPools(tLow)]), pairs = withExtraPools(tLow, listed || []);
  const other = (pairs || []).filter(p => p.chainId === 'pulsechain' && !/^pulsex/i.test(p.dexId || '') && realLiq(p) >= 3000).sort((a, b) => realLiq(b) - realLiq(a)).slice(0, 4);
  const pieces = []; let read = 0;
  for (const p of other) {
    const r = await geckoFetch(`https://api.geckoterminal.com/api/v2/networks/pulsechain/pools/${String(p.pairAddress).toLowerCase()}/trades?trade_volume_in_usd_greater_than=${Math.floor(minPiece)}`, { prio: 2, tries: 2, fastFail: true }).catch(() => null);
    if (!r || !r.ok) continue;
    const j = await r.json().catch(() => null); if (j) read++;
    for (const t of (j && j.data) || []) {
      const a = t.attributes || {}, buy = String(a.to_token_address || '').toLowerCase() === tLow;
      pieces.push({ tx: String(a.tx_hash || '').toLowerCase(), side: buy ? 'buy' : 'sell', usd: Number(a.volume_in_usd) || 0, amt: Number(buy ? a.to_token_amount : a.from_token_amount) || 0, t: Math.floor(Date.parse(a.block_timestamp) / 1000), who: String(a.tx_from_address || '').toLowerCase(), dex: p.dexId });
    }
  }
  if (other.length && !read) throw new Error('no trade lists');
  return pieces;
}
// The other exchanges are the slow part (4 to 16 seconds): picking another size within two minutes uses the same answer, and PulseX's newer trades wait for the next read.
const wfAway = { key: '', at: 0, list: null };
async function wfAwayRead(tLow, sinceSec) {
  const key = `${tLow}|${Math.round((Date.now() / 1000 - sinceSec) / 600)}`, W = wfAway; if (W.list && W.key === key && Date.now() - W.at < 120e3) return W;
  const at = Date.now(), list = await dxTrades(tLow, sinceSec); return Object.assign(W, { key, at, list });
}
const WF_PAGES = 12;             // of 1,000 pieces, per PulseX version: a full day of PLS at $1,000+ is about 10
async function wfLoadSwaps(tLow, sinceSec, minUsd) {
  wf.busyDex = '';
  const byUrl = await wfPools(tLow);
  // collect small pieces too (aggregators split big trades), then add them up per transaction
  const minPiece = Math.max(25, minUsd / 15), pieces = [], missing = []; let from = 0;   // from: when there are too many to read, the time everything was read back to
  for (const url of sgUrls()) if (!byUrl[url]) missing.push(/pulsexv2/.test(url) ? 'PulseX v2' : 'PulseX v1');
  await Promise.all(Object.entries(byUrl).map(async ([url, ids]) => {
    if (!ids.length) return;
    let before = Math.floor(Date.now() / 1000) + 60;
    for (let page = 0; page < WF_PAGES; page++) {
      const q = `{ s: swaps(first: 1000, orderBy: timestamp, orderDirection: desc, where: { pair_in: ${JSON.stringify(ids)}, timestamp_gte: ${Math.floor(sinceSec)}, timestamp_lt: ${before}, amountUSD_gte: "${minPiece.toFixed(2)}" }) { id timestamp amountUSD amount0In amount0Out amount1In amount1Out from transaction { id } pair { token0 { id } token1 { id } } } }`;
      const d = await wfSg(url, q);
      if (!d) { missing.push(/pulsexv2/.test(url) ? 'PulseX v2' : 'PulseX v1'); break; }
      const rows = d.s || [];
      // PulseX v1 and v2 number swaps per transaction from 0 each, so the same id can mean two different pieces: tag the version
      const tag = /pulsexv2/.test(url) ? 'v2:' : 'v1:';
      for (const x of rows) { const pc = wfPieceFromSwap(x, tLow); pc.id = tag + pc.id; pieces.push(pc); }
      if (rows.length < 1000) break;
      if (page === WF_PAGES - 1) from = Math.max(from, Number(rows[rows.length - 1].timestamp) + 1);
      before = Number(rows[rows.length - 1].timestamp) + 1;    // next page: older trades (re-reads the boundary second; duplicates merge by id below)
    }
  }));
  let other = null, busy = false, upTo = Infinity;
  try { const W = await wfAwayRead(tLow, sinceSec); other = W.list; if (other.length) upTo = W.at / 1000; }
  catch (e) { busy = /too many/.test(e.message); if (Date.now() / 1000 - sinceSec <= 86400 + 60) other = await wfOtherDexPieces(tLow, minPiece).catch(() => null); }
  if (!other && busy && mainElsewhere(tLow)) wf.busyDex = mainElsewhere(tLow);
  else if (!other && (mainElsewhere(tLow) || Date.now() / 1000 - sinceSec <= 86400 + 60)) missing.push(mainElsewhere(tLow) ? `${mainElsewhere(tLow)}, where it mostly trades,` : 'The other exchanges');
  // the same swap can be read twice at a page boundary: keep each (tx, side, usd, amt) piece once
  const seen = new Set(), uniq = [];
  for (const p of pieces.concat(other || [])) { if (p.t > upTo) continue; const k = p.id || `${p.tx}|${p.side}|${p.usd.toFixed(4)}|${p.amt.toFixed(6)}`; if (!seen.has(k)) { seen.add(k); uniq.push(p); } }
  // the small pieces and the pools not read: without them half a bot's trade looks like a buy, and a split trade too small (js/06 loadLegs)
  const fair = wfFairUsd(uniq, getLivePriceUsd(tLow)), near = wfCombine(fair).filter(m => m.usd >= minUsd * 0.6 && m.t >= from).slice(0, 600);
  for (let i = 0; i < near.length; i += 150) await loadLegs(tLow, null, near.slice(i, i + 150)).catch(() => {});
  const ours = new Set(near.map(m => m.tx)), merged = wfCombine(wfNet([...fair.filter(p => !ours.has(p.tx)), ...withLegs(tLow, fair.filter(p => ours.has(p.tx)), true)], (tx) => tapeLegs.has(`all:${tLow}:${tx}`)));
  const res = merged.filter(m => m.usd >= minUsd && m.t >= from); res.from = from;
  const traced = await wfTrace(tLow, res).catch(() => null); res.untold = traced === null;
  const big = new Map(); for (const p of fair) if (p.t >= from) { const k = `${p.tx}:${p.side}`; big.set(k, (big.get(k) || 0) + p.usd); }
  const shown = new Set(res.map(m => m.tx)); res.bots = new Set([...big].filter(([k, usd]) => usd >= minUsd && !shown.has(k.split(':')[0])).map(([k]) => k.split(':')[0])).size; res.missing = [...new Set(missing)]; res.pools = Object.values(byUrl).reduce((a, x) => a + x.length, 0); res.otherDex = !!other;
  await chainSendersAll(res);
  return res;
}
async function wfLoadHolders(tLow) {
  const h = wfHolders[tLow] || (wfHolders[tLow] = { at: 0, ranks: new Map(), n: 0, loading: null });
  if (h.loading) return h.loading;
  if (Date.now() - h.at < 30 * 60e3 && h.n) return h;
  const isPls = tLow === PLS_NATIVE.toLowerCase();
  h.loading = (async () => {
    const ranks = new Map(); let next = '', rank = 0;
    const dec = isPls ? 18 : await chainDecOf(tLow); if (dec === null) { await sleep(5000); h.loading = null; return h; }   // the chain didn't answer: the list asks again when drawn
    for (let page = 0; page < 5; page++) {
      const base = isPls ? 'https://api.scan.pulsechain.com/api/v2/addresses' : `https://api.scan.pulsechain.com/api/v2/tokens/${tLow}/holders`;
      const r = await fetchWithTimeout(base + (next ? `?${next}` : ''), {}, 12000).catch(() => null);
      if (!r || !r.ok) break;
      const j = await r.json().catch(() => null); if (!j || !Array.isArray(j.items)) break;
      for (const it of j.items) {
        const a = String(isPls ? it.hash : it.address?.hash || '').toLowerCase(); if (!a) continue;
        const raw = isPls ? it.coin_balance : it.value, contract = !!(isPls ? it.is_contract : it.address?.is_contract);
        ranks.set(a, { rank: ++rank, bal: Number(raw || 0) / 10 ** dec, contract, name: (isPls ? it.name : it.address?.name) || '' });
      }
      if (!j.next_page_params) break;
      next = new URLSearchParams(Object.entries(j.next_page_params).map(([k, v]) => [k, String(v)])).toString();
    }
    if (!isPls) { const r = await fetchWithTimeout(`https://api.scan.pulsechain.com/api/v2/tokens/${tLow}`, {}, 10000).catch(() => null); const j = r && r.ok ? await r.json().catch(() => null) : null; if (j && Number(j.total_supply) > 0) { h.supply = Number(j.total_supply) / 10 ** dec; h.holders = Number(j.holders || j.holders_count || 0); } }
    if (ranks.size) { h.ranks = ranks; h.n = ranks.size; h.at = Date.now(); }
    h.loading = null; return h;
  })();
  return h.loading;
}
function wfHoldersHtml(tLow, sym, h, watched) {
  if (!h || (!h.n && h.loading)) { wfLoadHolders(tLow).then(() => renderWhales()).catch(() => {}); return '<div class="wf-note">Loading the top holders…</div>'; }
  if (!h.n) { wfLoadHolders(tLow).then(() => renderWhales()).catch(() => {}); return '<div class="wf-note">Loading the top holders…</div>'; }
  const px = getLivePriceUsd(tLow) || 0, recent = new Map();
  for (const m of wf.rows || []) if (m.who && !recent.has(m.who)) recent.set(m.who, m);
  let list = [...h.ranks.entries()].map(([a, v]) => ({ a, ...v }));
  if (wf.hPeople) list = list.filter(x => !x.contract);
  const totalPct = h.supply ? list.slice(0, 100).reduce((s2, x) => s2 + x.bal, 0) / h.supply * 100 : null;
  const rows = list.slice(0, wf.hShown).map(x => {
    const pct = h.supply ? x.bal / h.supply * 100 : null, m = recent.get(x.a);
    return `<div class="wf-hrow">
      <span class="wf-hr">#${x.rank}</span>
      <span class="wf-ha"><a href="https://scan.pulsechain.com/address/${x.a}" target="_blank" rel="noopener noreferrer">${shortAddr(x.a)}↗</a>${x.contract ? ` <span class="wf-rank">${x.name ? String(x.name).replace(/[<>&"]/g, '').slice(0, 18) : 'contract'}</span>` : ''}${m ? ` <span class="wf-recent ${m.side}">${m.side === 'buy' ? '▲ bought' : '▼ sold'} ${wfUsd(m.usd)}</span>` : ''}</span>
      <span class="wf-hb">${formatCompactUnits(x.bal)} ${sym}${pct != null ? `<i>${pct >= 0.01 ? pct.toFixed(2) : '<0.01'}%</i>` : ''}${px ? `<i>${wfUsd(x.bal * px)}</i>` : ''}</span>
      <span class="wf-hw">${!x.contract && !watched.has(x.a) ? `<button data-wh="watch-feed" data-addr="${x.a}" class="wf-watch">+ watch</button>` : watched.has(x.a) ? '<span class="wf-dim">watching</span>' : ''}</span>
    </div>`;
  }).join('');
  return `<div class="wf-filters"><label><input type="checkbox" data-wf="hPeople" ${wf.hPeople ? 'checked' : ''}> hide contracts (pools, bridges, apps)</label></div>
    <div class="wf-sum"><span>${h.holders ? `<b>${h.holders.toLocaleString()}</b> holders in total` : `top ${h.n} wallets`}</span>${totalPct != null ? `<span>top 100 shown hold <b>${totalPct.toFixed(1)}%</b> of supply</span>` : ''}</div>
    ${rows}
    ${list.length > wf.hShown ? `<button data-wh="wf-hmore" class="wf-more">Show more (${Math.min(list.length, wf.hShown + 50)} of ${list.length})</button>` : ''}
    <div class="wf-note">From the PulseChain explorer, refreshed every 30 minutes. ${sym === 'PLS' ? 'PLS = the biggest native PLS balances. ' : ''}"bought / sold" = a big trade by that wallet in the Big trades period you picked.</div>`;
}
const wfWant = () => { const t = wf.tok || String(state.selectedAddress || PLSX_ADDR).toLowerCase(); return [t, `${t}|${wf.minUsd}|${wf.hours}`]; };
async function wfRefresh(force) {
  const [tLow, key] = wfWant();
  if (wf.loading || (!force && wf.key === key && Date.now() - wf.at < 2 * 60e3)) return;
  wf.loading = true; wf.err = ''; wf.key = key; renderWhales();
  try {
    const [rows] = await Promise.all([wfLoadSwaps(tLow, Date.now() / 1000 - wf.hours * 3600, wf.minUsd), wfLoadHolders(tLow).catch(() => null)]);
    wf.rows = rows; wf.bots = rows.bots || 0; wf.pools = rows.pools || 0; wf.otherDex = !!rows.otherDex; wf.from = rows.from || 0; wf.missing = rows.missing || []; wf.untold = !!rows.untold; wf.at = Date.now(); wf.more = false;
  } catch (e) { wf.rows = []; wf.err = e.message || 'Couldn’t reach the PulseX data service: try again in a minute.'; }
  wf.loading = false;
  if (wfWant()[1] !== key) return wfRefresh(true);           // another token, size or period was picked meanwhile: these trades aren't the ones asked for (PLSX's were shown as PLS's)
  renderWhales();
}
function wfHtml() {
  const tLow = wf.tok || String(state.selectedAddress || PLSX_ADDR).toLowerCase(), sym = getTokenMeta(tLow).symbol || 'PLS';
  const h = wfHolders[tLow], ago = (t) => { const s2 = Date.now() / 1000 - t; return s2 < 3600 ? `${Math.max(1, Math.round(s2 / 60))}m` : s2 < 86400 ? `${Math.round(s2 / 3600)}h` : `${Math.round(s2 / 86400)}d`; };
  const toks = state.tokens.map(t => t.address.toLowerCase()).filter(a => a !== USDC_NATIVE.toLowerCase());
  if (!toks.includes(PLS_NATIVE.toLowerCase())) toks.push(PLS_NATIVE.toLowerCase());
  let rows = wf.rows.map(m => ({ ...m, h: h && h.ranks.get(m.who) }));
  if (wf.top) rows = rows.filter(m => m.h && m.h.rank <= wf.top);
  const buy = rows.filter(m => m.side === 'buy').reduce((a, m) => a + m.usd, 0), sell = rows.filter(m => m.side === 'sell').reduce((a, m) => a + m.usd, 0);
  const sel = (k, opts, cur) => `<select data-wf="${k}" class="bg-black/60 border border-white/10 rounded-md px-1.5 py-1 text-[11px] text-white font-bold">${opts.map(([v, t]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const watched = new Set(whales.list.map(w => w.addr));
  const shown = wf.more ? 100 : 20;
  const list = rows.slice(0, shown).map(m => {
    const rk = m.h ? `<span class="wf-rank ${m.h.rank <= 100 ? 'top' : ''}" title="${m.h.contract ? 'A contract (pool, bridge or app), not a person' : 'Position among all holders of ' + sym}">${m.h.contract ? 'contract · ' : ''}#${m.h.rank} holder</span>` : (h && h.n ? `<span class="wf-rank dim">not top ${h.n}</span>` : '');
    const hold = m.h && !m.h.contract ? ` · holds ${formatCompactUnits(m.h.bal)}` : '';
    return `<div class="wf-row ${m.side}">
      <span class="wf-side">${m.side === 'buy' ? '▲ BUY' : '▼ SELL'}</span>
      <b class="wf-usd">${m.est ? '≈' : ''}${wfUsd(m.usd)}</b>
      <span class="wf-amt">${formatCompactUnits(m.amt)} ${sym}</span>
      <span class="wf-who"><a href="https://scan.pulsechain.com/address/${m.who}" target="_blank" rel="noopener noreferrer">${m.who ? shortAddr(m.who) : '?'}↗</a> ${rk}<span class="wf-dim">${hold}</span></span>
      <span class="wf-t"><a href="https://scan.pulsechain.com/tx/${m.tx}" target="_blank" rel="noopener noreferrer">${ago(m.t)} ago</a>${m.who && !watched.has(m.who) && !(m.h && m.h.contract) ? ` <button data-wh="watch-feed" data-addr="${m.who}" class="wf-watch" title="Get alerts when this wallet trades">+ watch</button>` : ''}</span>
    </div>`;
  }).join('');
  const tabs = `<div class="wf-tabs"><button data-wh="wf-view" data-addr="trades" class="${wf.view !== 'holders' ? 'on' : ''}">Big trades</button><button data-wh="wf-view" data-addr="holders" class="${wf.view === 'holders' ? 'on' : ''}">Top ${h && h.n ? h.n : 250} holders</button></div>`;
  const tokBar = `<div class="wf-toks">${toks.map(a => `<button data-wh="wf-tok" data-addr="${a}" class="${a === tLow ? 'on' : ''}">${tokenLogoHtml(a, 16)}${getTokenMeta(a).symbol || 'PLS'}</button>`).join('')}</div>`;
  if (wf.view === 'holders') return `<div class="wf-box">${tabs}${tokBar}${wfHoldersHtml(tLow, sym, h, watched)}</div>`;
  return `<div class="wf-box">${tabs}
    <div class="wf-toks">${toks.map(a => `<button data-wh="wf-tok" data-addr="${a}" class="${a === tLow ? 'on' : ''}">${tokenLogoHtml(a, 16)}${getTokenMeta(a).symbol || 'PLS'}</button>`).join('')}</div>
    <div class="wf-filters">
      <label>Trades of ${sel('min', WF_SIZES.map(v => [v, wfUsd(v) + '+']), wf.minUsd)}</label>
      <label>in the last ${sel('hours', [[1, 'hour'], [6, '6 hours'], [24, '24 hours'], [48, '48 hours'], [72, '3 days'], [168, '7 days']], wf.hours)}</label>
      <label>from ${sel('top', [[0, 'any wallet'], [100, 'top 100 holders'], [250, 'top 250 holders']], wf.top)}</label>
    </div>
    ${wf.loading ? '<div class="wf-note">Loading big trades and holder ranks…</div>' : wf.err ? `<div class="wf-note warn">${wf.err}</div>` : ''}
    ${!wf.loading && wf.missing && wf.missing.length ? `<div class="wf-note warn">⚠ ${wf.missing.join(' and ')} couldn't be read, so trades there are missing and the totals may be too low. <button data-wh="refresh" class="underline">Try again</button></div>` : ''}
    ${!wf.loading && wf.from ? `<div class="wf-note warn">Too many trades to read them all: this list and its totals cover the last ${Math.max(1, Math.floor((Date.now() / 1000 - wf.from) / 3600))} hours only. Pick a bigger size to go further back.</div>` : ''}
    ${!wf.loading && wf.busyDex ? `<div class="wf-note warn">⚠ ${sym} mostly trades on ${wf.busyDex}, with too many trades to read for a period this long, so only its PulseX trades are below. Pick 24 hours or less to see them all.</div>` : ''}
    ${!wf.loading && !wf.err ? `<div class="wf-sum"><span><b>${rows.length}</b> trade${rows.length === 1 ? '' : 's'} ${wfUsd(wf.minUsd)}+</span><span class="up">buys ${wfUsd(buy)}</span><span class="down">sells ${wfUsd(sell)}</span><span class="${buy >= sell ? 'up' : 'down'}">net ${buy >= sell ? '+' : '−'}${wfUsd(Math.abs(buy - sell))}</span></div>
      ${list || `<div class="wf-note">No ${sym} trades of ${wfUsd(wf.minUsd)}+ ${wf.top ? `from the top ${wf.top} holders ` : ''}in this period. Try a smaller size or a longer period.</div>`}
      ${rows.length > shown ? `<button data-wh="wf-more" class="wf-more">Show ${wf.more ? 'fewer' : `all ${Math.min(rows.length, 100)}`}${rows.length > 100 ? ' (latest 100)' : ''}</button>` : wf.more && rows.length > 20 ? '<button data-wh="wf-more" class="wf-more">Show fewer</button>' : ''}
      ${wf.bots ? `<div class="wf-note">${wf.bots.toLocaleString('en-GB')} more transaction${wf.bots === 1 ? '' : 's'} of this size left out: ${sym} was bought and sold in one go (mostly bots), so nobody really bought or sold that much.</div>` : ''}
      ${wf.untold ? '<div class="wf-note warn">The chain didn’t answer, so some rows may name the service that sent a trade instead of the wallet behind it.</div>' : ''}
      <div class="wf-note">Every ${sym} trade in ${wf.pools || 'its'} PulseX pools (v1 + v2)${wf.otherDex ? ' and on the other exchanges (Liberty, 9mm, 9inch…)' : '. Trades on the other exchanges (Liberty, 9mm, 9inch…) are not in this list'}. A trade split across several pools counts once, at its full size. The wallet shown is the one whose ${sym} came or went, also when a service sent the trade for it. ${rows.some(m => m.est) ? '≈ = swapped for a little-known token, valued at the price now. ' : ''}Holder ranks: top ${h && h.n ? h.n : 250} ${sym} holders (PulseChain explorer). "contract" = a pool, bridge or app.</div>` : ''}
  </div>`;
}

let whaleBound = false;
// Main tools view: the server's saved daily report (a few KB, there at once). The live board asks some 200 questions (1 MB), so it
// only runs when asked for.
const whaleRep = { r: null, at: 0, busy: false, err: false, tab: 'buy', live: false };
// The last report seen is kept on the device (about 4 KB): it's there at once on the next visit, with its date, while a newer one is asked for.
const WHALE_REP_KEY = 'pulsesignal_whale_report';
try { const j = JSON.parse(localStorage.getItem(WHALE_REP_KEY) || 'null'); if (j && j.at > 0 && j.buys && j.sells) whaleRep.r = j; } catch (_) {}
async function whaleRepLoad() {
  if (whaleRep.busy || Date.now() - whaleRep.at < (whaleRep.err ? 60e3 : 15 * 60e3)) return;
  whaleRep.busy = true;
  try { const j = await sbFetch('whale_reports?select=report&order=day.desc&limit=1'); const r = j && j[0] && j[0].report; whaleRep.err = !r; if (r) { whaleRep.r = r; try { localStorage.setItem(WHALE_REP_KEY, JSON.stringify(r)); } catch (_) {} } }
  catch (_) { whaleRep.err = true; }
  whaleRep.at = Date.now(); whaleRep.busy = false; renderWhales();
}
// The rows of one tab as { usd, sym, who?, tx?, t? }. A token's name is whatever its maker typed, so it is cleaned first.
function whaleRepRows(r, tab) {
  const list = !r ? [] : tab === 'flow' ? [...(r.flow?.in || []), ...(r.flow?.out || [])].map((x) => ({ sym: x.sym, tok: x.tok, usd: x.net })) : ((r[tab === 'sell' ? 'sells' : 'buys'] || {}).real || []);
  return list.filter((x) => Number.isFinite(+x.usd)).map((x) => ({ ...x, usd: +x.usd, sym: x.sym === 'HEX' && !x.tok ? 'HEX/eHEX' : cleanLabel(x.sym).replace(/^\?$/, x.tok ? `${String(x.tok).slice(0, 6)}…${String(x.tok).slice(-4)}` : '?') }));   // reports before 24 Dec saved no address and called eHEX "HEX"
}
// The saved report's trades that are still inside the last 24 hours. The server reads some 40 pools on the other exchanges, the live check 6 to 8: ten
// minutes after the report of 1 Jan 2027 the live list had lost three of its five top buys ($6,000, $5,000 and $3,000). (pure)
function whaleRepTrades(r, [a, b]) {
  return ['buy', 'sell'].flatMap((side) => ((r && r[`${side}s`] || {}).real || []).filter((x) => x.t >= a && x.t < b && +x.usd > 0 && /^0x[0-9a-f]{40}$/.test(x.tok || '') && /^0x[0-9a-f]{40}$/.test(x.who || '') && /^0x[0-9a-f]{64}$/.test(x.tx || ''))
    .map((x) => ({ tx: x.tx, who: x.who, t: x.t, side, token: x.tok, sym: cleanLabel(x.sym), usd: +x.usd, amt: null, legs: 1, dex: [], exact: !!x.exact, saved: true })));
}
// A live list with those added: one a list already has, measured, stays as it is. (pure)
function whaleRepJoin(trades, saved) {
  const at = new Map(trades.map((t) => [t.tx, t])), add = saved.filter((s) => !at.get(s.tx)?.exact), drop = new Set(add.map((s) => s.tx));
  return add.length ? [...trades.filter((t) => !drop.has(t.tx)), ...add].sort((x, y) => y.usd - x.usd) : trades;
}
// The biggest token on the tab that can be tested: by its address, or by name for the few names an older report can't mix up.
function whaleRepTest(rows) {
  for (const x of rows) { const tok = /^0x[0-9a-f]{40}$/.test(x.tok || '') ? x.tok : ['PLSX', 'INC', 'PRVX'].includes(x.sym) ? BT_TOKENS[x.sym].token : ''; if (tok) return { sym: x.sym, tok }; }
  return null;
}
const whaleRepWhen = (r, timeZone) => new Date(r.at * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone });
// garage369.win/#whales (or #whales-sell, #whales-flow) opens this card on that tab: the link in a shared whale post.
function whaleLinkOpen() {
  const m = String(location.hash).match(/^#whales(?:-(sell|flow))?$/); if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  whaleRep.tab = m[1] || 'buy'; whaleRep.live = false; wf.open = false;
  if (!document.body.classList.contains('simple')) { tb.tab = whaleRep.tab; tb.day = 0; }
  setMobileTab('markets'); renderWhales();
  const show = () => $('whale-card')?.scrollIntoView({ block: 'start' });
  setTimeout(show, 400); setTimeout(() => { const y = $('whale-card')?.getBoundingClientRect().top; if (y > innerHeight * 0.4) show(); }, 1800);   // the token list above may still be filling
}
if (typeof document !== 'undefined') bindGuideLink(whaleLinkOpen, 800);
// Which exchanges the saved report read: the other ones since 27 Dec 2026, and not on an evening the chain didn't answer.
function whaleRepCovers(r) {
  if (!r) return '';
  const dex = ((r.away && r.away.dexes) || []).filter((d) => d !== 'Unnamed').slice(0, 4).map((d) => cleanLabel(d));
  return dex.length ? ` Covers PulseX and the busiest pools on ${dex.join(', ')}${r.away.dexes.length > dex.length ? ' and others' : ''}.` : ' This report covers PulseX only: trades on Liberty, 9mm and the other exchanges aren\'t in it.';
}
// A report from before 31 Dec 2026 holds flow figures measured the old way (flowIn, flowOut), which could point the wrong way: they aren't shown.
const whaleRepFlowNote = (r, n) => (!('flow' in r) ? 'We changed how money flow is measured, because the old way could show money coming in when more had gone out. This report is from before the change, so its figures aren’t shown. The next evening’s report has the new ones, or check live below.'
  : !r.flow ? 'Money flow couldn’t be read in full for this report, so nothing is shown. You can check live below.' : !n ? 'No token had $1,000 more bought than sold, or sold than bought.' : tbFlowNote(r.flow.pools));
// The day in two lines, for somebody who reads nothing else: the biggest each way, then where the money went. (pure)
function whaleRepSum(r) {
  if (!r) return '';
  const [b] = whaleRepRows(r, 'buy'), [s] = whaleRepRows(r, 'sell'), f = whaleRepRows(r, 'flow'), up = f.find((x) => x.usd > 0), down = f.filter((x) => x.usd < 0).sort((x, y) => x.usd - y.usd)[0], of = (x) => (x ? `<b>${wfUsd(x.usd)} of ${x.sym}</b>` : 'none found');
  return `Biggest buy: ${of(b)}. Biggest sell: ${of(s)}.${up ? ` Most bought: <b>${up.sym}</b> (+${wfUsd(up.usd)} after sells).` : ''}${down ? ` Most sold: <b>${down.sym}</b> (−${wfUsd(-down.usd)} after buys).` : ''}`;
}
function whaleMainHtml() {
  const head = `<h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('whale')} Whale Watch</h2>
    <div class="mt-1.5 text-[11px] text-slate-400">The biggest buys and sells on PulseChain by wallets that don't look like bots.${whaleRep.live ? '' : whaleRepCovers(whaleRep.r)}</div>`;
  const more = `<button data-wh="all-tools" class="wf-more">More whale tools${whales.list.length ? ` · watching ${whales.list.length}` : ''} ›</button>`;
  if (whaleRep.live) return head + tbHtml(true) + `<div class="wf-btns">${whaleRep.r ? '<button data-wh="wr-saved" class="wf-more">‹ Back to the daily report</button>' : ''}${more}</div>`;
  setTimeout(whaleRepLoad, 0);
  const r = whaleRep.r, tab = whaleRep.tab, rows = whaleRepRows(r, tab), hex = (x, n) => (new RegExp(`^0x[0-9a-f]{${n}}$`, 'i').test(x || '') ? x : ''), max = Math.max(1, ...rows.map((x) => Math.abs(x.usd)));
  const body = !r ? `<div class="wf-note">${whaleRep.err ? 'Couldn’t load the daily report just now. <button data-wh="wr-again" class="underline">Try again</button> or check live below.' : 'Loading the daily whale report…'}</div>`
    : tab === 'flow' ? rows.map((x) => `<div class="tb-flow"><span class="tb-fsym">${x.sym}</span><span class="tb-fbar"><i class="${x.usd >= 0 ? 'in' : 'out'}" style="width:${Math.max(3, (100 * Math.abs(x.usd)) / max).toFixed(0)}%"></i></span><b class="${x.usd >= 0 ? 'up' : 'down'}">${x.usd >= 0 ? '+' : '−'}${wfUsd(Math.abs(x.usd))}</b></div>`).join('') + `<div class="wf-note">${whaleRepFlowNote(r, rows.length)}</div>`
    : rows.map((x, i) => `<div class="tb-row ${tab}"><span class="tb-rank">#${i + 1}</span><div class="tb-main"><b class="tb-usd">${wfUsd(x.usd)}</b> <span class="tb-tok">of ${x.sym}${tab === 'sell' ? ' sold' : ''}</span>
        <div class="tb-sub">${shortAddr(hex(x.who, 40))}${hex(x.tx, 64) ? ` · <a href="https://scan.pulsechain.com/tx/${x.tx}" target="_blank" rel="noopener noreferrer">${tbAgo(x.t)}↗</a>` : ''}${x.exact ? '' : r.away ? ' · size from the pools' : ' · PulseX part only'}${x.unchecked ? ' · not fully checked, may be a bot' : ''}</div></div>${hex(x.who, 40) ? `<button data-wh="tb-score" data-addr="${x.who}" class="wf-watch">Past buys</button>` : ''}</div>`).join('') || '<div class="wf-note">None found that day.</div>';
  const test = whaleRepTest(rows), bots = tab === 'flow' || !r ? 0 : Number(r[`${tab}s`]?.bots) || 0;
  return `${head}<div class="tb-box"><div class="tb-tabs">${[['buy', 'Top buys'], ['sell', 'Top sells'], ['flow', 'Money flow']].map(([k, n]) => `<button data-wh="wr-tab" data-addr="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    ${r ? `<p class="wh-sum">${whaleRepSum(r)}</p>` : ''}
    ${r ? `<div class="wf-note ${Date.now() / 1000 - r.at > 36 * 3600 ? 'warn' : ''}">The 24 hours up to ${whaleRepWhen(r)}. A new report comes out each evening.${whaleRep.err ? ' Couldn’t check for a newer one just now.' : ''}${r.missing && r.missing.length ? ' Some of the data didn’t arrive, so trades may be missing.' : ''}</div>` : ''}
    ${body}
    ${test ? `<button data-wh="wr-test" data-addr="${test.tok}" class="ps-cta">Test ${test.sym} on past prices</button>` : ''}
    <div class="wf-btns">${rows.length && typeof srvWantWhales === 'function' && !(srvOn() && srvPrefs().whale.daily) ? '<button data-wh="wr-daily" class="wf-more">Send me this every evening</button>' : ''}${rows.length ? '<button data-wh="wr-share" class="wf-more">Share as a picture</button>' : ''}
    <button data-wh="wr-live" class="wf-more">Check the last 24 hours live<small>${tab === 'flow' ? 'about 20 seconds' : 'about half a minute, 1 MB'}</small></button>${more}</div>
    ${bots ? `<div class="wf-note">${bots} bigger ${tab === 'sell' ? 'sell' : 'buy'}${bots === 1 ? '' : 's'} by wallets that look like bots left out.</div>` : ''}
    <div class="wf-note">${tab === 'flow' ? '' : 'A big trade is not a tip. Past buys shows how a wallet’s buys have done, and lets you test copying it with pretend money. '}Public on-chain data; wallets are anonymous. Not advice.</div></div>`;
}
function renderWhales() {
  const el = $('whale-card');
  // setMobileTab renders this on entry. Keep watched-wallet polling independent.
  if (!el || (isPhone() && document.body.dataset.mtab !== 'markets')) return;
  if (!whaleBound) {
    whaleBound = true;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-wh]'); if (!b) return;
      const act = b.getAttribute('data-wh'), a = b.getAttribute('data-addr');
      if (act === 'find') findWhales();
      else if (act === 'wr-tab') { whaleRep.tab = a; renderWhales(); }
      else if (act === 'wr-again') { whaleRep.at = 0; whaleRep.err = false; renderWhales(); }
      else if (act === 'wr-saved') { whaleRep.live = false; renderWhales(); el.scrollIntoView({ block: 'start' }); }
      else if (act === 'wr-daily') { srvWantWhales(); renderWhales(); }
      else if (act === 'wr-test') openBacktestFor(a);
      else if (act === 'wr-live') { whaleRep.live = true; tb.tab = whaleRep.tab; tb.day = 0; renderWhales(); }
      else if (act === 'wr-share') tbSharePost(whaleRepRows(whaleRep.r, whaleRep.tab), whaleRep.tab, `24 hours to ${whaleRepWhen(whaleRep.r, 'UTC')} UTC`, !!whaleRep.r.missing?.length);
      else if (act === 'all-tools' || act === 'fewer-tools') { wf.open = act === 'all-tools'; renderWhales(); el.scrollIntoView({ block: 'start' }); }   // only this card: the rest of the app stays as it was
      else if (act === 'auto-toggle') { whales.auto = !whales.auto; if (!whales.auto) whales.autoDay = ''; saveWhales(); renderWhales(); }
      else if (act === 'pin') { const w = whales.list.find(x => x.addr === a); if (w) { w.auto = false; w.label = w.label.replace(/^Auto · /, ''); saveWhales(); renderWhales(); showToast('Kept: this wallet stays on your list'); } }
      else if (act === 'prune') { const before = whales.list.length; whales.list = whales.list.filter(w => !whaleInactive(w)); whales.feed = whales.feed.filter(f => whales.list.some(w => w.addr === f.addr)); saveWhales(); renderWhales(); showToast(`Removed ${before - whales.list.length} inactive wallet${before - whales.list.length === 1 ? '' : 's'}`); }
      else if (act === 'watch') { const f = whales.found.find(x => x.addr === a); watchWallet(a, f ? `Whale #${whales.found.indexOf(f) + 1}` : ''); }
      else if (act === 'unwatch') unwatchWallet(a);
      else if (act === 'add') { watchWallet($('whale-addr-input')?.value, $('whale-label-input')?.value); }
      else if (act === 'refresh') { pollWatched(false); refreshWhaleFlow(true); wfRefresh(true); }
      else if (act === 'wf-tok') { wf.tok = a; wfSave(); wfRefresh(true); }
      else if (act === 'wf-more') { wf.more = !wf.more; renderWhales(); }
      else if (act === 'wf-view') { wf.view = a; wf.hShown = 50; wfSave(); renderWhales(); }
      else if (act === 'wf-hmore') { wf.hShown += 50; renderWhales(); }
      else if (act.startsWith('tb-')) tbAction(act, a);
      else if (act === 'watch-feed') { const hh = wfHolders[wf.tok || String(state.selectedAddress).toLowerCase()]?.ranks.get(a); watchWallet(a, hh ? `Holder #${hh.rank}` : ''); }
    });
  }
  if (!el.__wfBound) {
    el.__wfBound = true;
    el.addEventListener('change', (e) => { if (typeof tbChange === 'function' && tbChange(e)) return;
      const k = e.target.getAttribute && e.target.getAttribute('data-wf'); if (!k) return; const v = Number(e.target.value);
      if (k === 'hPeople') { wf.hPeople = e.target.checked; wfSave(); return renderWhales(); }
      if (k === 'min') wf.minUsd = v; else if (k === 'hours') wf.hours = v; else if (k === 'top') wf.top = v;
      wfSave(); if (k === 'top') renderWhales(); else wfRefresh(true); });
  }
  const mainView = document.body.classList.contains('simple');
  if (mainView && !wf.open) return setHTML(el, whaleMainHtml());
  if (!wf.at && !wf.loading && !wf.err) setTimeout(() => wfRefresh(false), 0);
  if (!whales.finding && Date.now() - whales.foundAt > 20 * 3600e3 && !renderWhales.finderQueued) { renderWhales.finderQueued = true; setTimeout(() => { renderWhales.finderQueued = false; if (!isPhone() || document.body.dataset.mtab === 'markets') findWhales(); }, 6000); }
  const flows = state.tokens.map(x => x.address.toLowerCase()).filter(isCoreToken).map(t => ({ sym: getTokenMeta(t).symbol, f: whaleFlow.by[t] })).filter(x => x.f);
  const flowHtml = flows.length ? `<div class="flex flex-wrap gap-1 mt-2">${flows.map(x => { const net = x.f.buyUsd - x.f.sellUsd; if (!(x.f.nBuy + x.f.nSell)) return `<span class="ps-stat">${x.sym} <span class="text-slate-500">no big trades</span></span>`; return `<span class="ps-stat">${x.sym} <b style="color:${net >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${net >= 0 ? '+' : '−'}${formatCompactUsd(Math.abs(net))}</b><span class="text-slate-500"> ${x.f.nBuy}↑${x.f.nSell}↓</span></span>`; }).join('')}</div>` : `<div class="text-[10.5px] text-slate-500 mt-2">${whaleFlow.running ? 'Reading big swaps…' : 'Loading…'}</div>`;
  const ago = (t) => { const s2 = Date.now() / 1000 - t; return s2 < 3600 ? `${Math.max(1, Math.round(s2 / 60))}m` : s2 < 86400 ? `${Math.round(s2 / 3600)}h` : `${Math.round(s2 / 86400)}d`; };
  if (typeof whaleActivity === 'function') whaleActivity();
  const inactive = whales.list.filter(whaleInactive).length;
  const watched = whales.list.length ? whales.list.map(w => {
    const last = whales.feed.find(f => f.addr === w.addr), seen = whaleLastSeen(w.addr), sleepy = whaleInactive(w);
    return `<div class="flex items-center justify-between gap-2 py-1.5 border-b border-white/[0.05] text-[11px] ${sleepy ? 'opacity-60' : ''}">
      <div class="min-w-0"><b class="text-white">${w.label.replace(/</g, '')}</b>${w.auto ? ' <span class="wh-auto">auto</span>' : ''} <a href="https://scan.pulsechain.com/address/${w.addr}" target="_blank" rel="noopener noreferrer" class="text-pulseCyan font-mono text-[10px]">${shortAddr(w.addr)}↗</a>
        <div class="text-[10px] text-slate-400 truncate">${last ? `${last.side === 'buy' ? '<span class="text-thrustGreen">bought</span>' : '<span class="text-dangerRed">sold</span>'} ${last.sym} · ${formatCompactUsd(last.usd)} · ${ago(last.time)} ago` : seen ? `last trade ${ago(seen)} ago` : whales.activeAt ? '' : 'checking activity…'}${sleepy ? ` · ${seen ? `no trades for ${Math.floor((Date.now() / 1000 - seen) / 86400)} days` : 'no trades in 30 days'}` : ''}</div></div>
      <div class="flex items-center gap-1">${w.auto ? `<button data-wh="pin" data-addr="${w.addr}" class="wf-watch" title="Keep this wallet when the daily auto-follow changes">Keep</button>` : ''}<button data-wh="tb-score" data-addr="${w.addr}" class="wf-watch" title="How have this wallet's buys done?">Past buys</button><button data-wh="unwatch" data-addr="${w.addr}" class="text-slate-500 text-[12px] px-1.5">✕</button></div></div>`;
  }).join('') : '<div class="text-[11px] text-slate-500 py-1">Not watching any wallets yet — use the whale finder below, or add one by its address.</div>';
  const feed = whales.feed.slice(0, 8).map(f => `<div class="flex justify-between gap-2 text-[10.5px] font-mono py-0.5"><span class="truncate"><b class="text-slate-200">${f.label.replace(/</g, '')}</b> <span style="color:${f.side === 'buy' ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${f.side === 'buy' ? 'bought' : 'sold'} ${f.sym}</span></span><span class="text-slate-400 whitespace-nowrap">${formatCompactUsd(f.usd)} · ${ago(f.time)}</span></div>`).join('');
  const found = whales.found.length ? whales.found.map((e, i) => `
      <div class="py-1.5 border-b border-white/[0.05] text-[11px]">
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0"><b class="text-white">#${i + 1}</b> <a href="https://scan.pulsechain.com/address/${e.addr}" target="_blank" rel="noopener noreferrer" class="text-pulseCyan font-mono text-[10px]">${shortAddr(e.addr)}↗</a>${e.botLike ? ' <span class="px-1 rounded bg-white/10 text-[9px] text-slate-400">bot-like</span>' : ''}
            <span class="text-slate-400 font-mono text-[10px]"> · ${formatCompactUsd(e.vol)} · ${e.n} trades · ${ago(e.last)} ago</span></div>
          ${whales.list.some(w => w.addr === e.addr) ? '<span class="text-[10px] text-thrustGreen font-bold">watching</span>' : `<button data-wh="watch" data-addr="${e.addr}" class="px-2 py-1 rounded-md bg-pulseCyan text-black text-[10px] font-bold">Watch</button>`}
        </div>
        <div class="text-[10px] font-mono mt-0.5">${e.net.slice(0, 4).map(x => `<span style="color:${x.net >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${x.sym} ${x.net >= 0 ? '+' : '−'}${formatCompactUsd(Math.abs(x.net))}</span>`).join(' · ')}</div>
      </div>`).join('') : '';
  setHTML(el, `
    <div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('whale')} Whale Watch</h2>${mainView ? '<button data-wh="fewer-tools" class="text-[12px] text-pulseCyan font-bold ml-auto mr-3" style="min-height:40px">‹ Show less</button>' : ''}<button data-wh="refresh" class="text-[10px] text-slate-400 underline decoration-dotted">refresh</button></div>
    <div class="mt-1.5 text-[10.5px] text-slate-400">Every big buy and sell, for any token. Pick the size and see who's trading, and where they rank among holders.</div>
    ${typeof tbHtml === 'function' ? tbHtml() : ''}
    ${wfHtml()}
    <div class="mt-3 text-[10.5px] text-slate-400">Big swaps only, last 24h, core tokens: buys minus sells. Small trades aren't in it, so the full picture can differ (see Money flow above).</div>
    ${flowHtml}
    ${typeof pgWhaleBtn === 'function' ? pgWhaleBtn() : ''}
    <div class="mt-3 text-[10px] font-mono uppercase tracking-wider text-slate-500">Wallets you watch (${whales.list.length}/25)</div>
    <div class="wh-ctrl"><button data-wh="auto-toggle" class="${whales.auto ? 'on' : ''}">Auto-follow today's top whales: <b>${whales.auto ? 'ON' : 'OFF'}</b></button>${inactive ? `<button data-wh="prune">Remove ${inactive} inactive</button>` : ''}</div>
    <div class="text-[10px] text-slate-500 mb-1">${whales.auto ? `Each day the 5 biggest real-wallet buyers and sellers of the last 24 hours are added (marked “auto”) and yesterday's automatic picks are swapped out. Tap Keep to hold on to one. Wallets you add yourself are never removed.${whales.autoDay ? ` Last updated ${whales.autoDay === new Date().toISOString().slice(0, 10) ? 'today' : whales.autoDay}.` : ''}` : 'Auto-follow is off: only wallets you add are watched.'} Wallets with no PulseX trades for 7 days are marked quiet.</div>
    ${watched}
    ${feed ? `<div class="mt-2 text-[10px] font-mono uppercase tracking-wider text-slate-500">Latest moves</div>${feed}` : ''}
    <div class="mt-3 p-2.5 rounded-xl bg-black/40 border border-white/[0.08]">
      <div class="flex items-center justify-between gap-2"><b class="text-[11px] text-white">${ico('search')} Whale finder</b><button data-wh="find" class="ps-cta" style="width:auto;margin-top:0;padding:7px 12px;font-size:11px">${whales.finding ? 'Searching…' : whales.found.length ? 'Search again' : 'Find active whales'}</button></div>
      <p class="text-[10px] text-slate-400 mt-1 leading-snug">The wallets that moved the most money through core-token pools in the last 7 days <b>and are still trading</b> (a trade in the last 2 days). Refreshes by itself once a day${whales.foundAt ? ` · updated ${ago(whales.foundAt / 1000)} ago` : ''}. Wallets are anonymous. “Bot-like” = buys and sells about equally. Moving a lot of money doesn’t mean making money: look at Past buys first.</p>
      ${whales.err ? `<div class="text-[10.5px] text-solarAmber mt-1">${whales.err}</div>` : ''}
      ${found}
    </div>
    <div class="mt-2 flex gap-1.5">
      <input id="whale-addr-input" class="flex-1 min-w-0 bg-black/50 border border-white/10 rounded-lg px-2 py-1.5 text-[11px] font-mono text-white placeholder-slate-500" placeholder="0x… wallet to watch" />
      <input id="whale-label-input" class="w-24 bg-black/50 border border-white/10 rounded-lg px-2 py-1.5 text-[11px] text-white placeholder-slate-500" placeholder="name" />
      <button data-wh="add" class="px-2.5 rounded-lg bg-white/[0.08] border border-white/10 text-slate-100 text-[11px] font-bold">Add</button>
    </div>`);
}

if (typeof module !== 'undefined') module.exports = { wfMerge, wfCombine, wfNet, wfWhose, wfFairUsd, whaleRepCovers, whaleRepRows, whaleRepFlowNote, whaleRepTrades, whaleRepJoin, whaleRepSum };
