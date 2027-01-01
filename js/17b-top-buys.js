// Top buys of the day (19 Dec, owner request): the biggest buys across EVERY token and pool, not just the main
// pools. Candidates are the biggest PLS / stablecoin payments into any PulseX pool (v1 + v2), plus the busiest pools on
// other DEXes. Every piece of each transaction is then read and added up, and the buy is valued by the PLS or
// stablecoins actually spent (the PulseX data's own dollar figure is wrong for some thin pairs). The biggest buyers are
// then checked: wallets that trade all day, have huge transaction counts or sell again within minutes are bot-like.

const TB_DAYS = 7, TB_MIN_PIECE = 250, TB_TXS = 3000;   // the cap is only a safety net: a busy day has about 900
const tbCache = {};             // day → { at, p: Promise<{ trades, other, missing }> }
// Both rolling and calendar-day snapshots expire at the UTC boundary.
// Keep wallet checks and rankings tied to their source snapshot, including on manual refresh.
function tbSnapshot(day) {
  const entry = tbCache[day], now = Date.now();
  if (!entry || now < entry.at || Math.floor(entry.at / 86400000) !== Math.floor(now / 86400000)) return null;
  const ttl = (!day || day === 'today') ? 15 * 60e3 : 6 * 3600e3;
  return now - entry.at < ttl ? entry : null;
}
// A PulseX data request, tried up to 3 times (the service is sometimes briefly busy). Returns the data or null.
async function tbSg(url, q, ms = 30000) {
  for (let a = 0; a < 3; a++) {
    const r = await sgQuery(url, q, null, ms, true, 3).catch(() => null);
    if (r && r.data) return r.data;
    await new Promise((ok) => setTimeout(ok, 1200 * (a + 1)));
  }
  return null;
}

// Every PulseX piece of these transactions, or null when it can't all be read. One answer holds 1,000 pieces at most, and a bot's single trade can have 40:
// 100 transactions at once were cut short without a word, so on 1 Jan 2027 two sales of $7,653 and $7,586 showed as one of $693 and as nothing. A full answer is asked again in halves.
async function tbPiecesOf(u, ids) {
  const d = await tbSg(u, `{ s: swaps(first:1000, where:{transaction_in:${JSON.stringify(ids)}}) { ${tbSwapFields} } }`); if (!d) return null;
  if ((d.s || []).length < 1000 || ids.length < 2) return d.s || [];
  const half = ids.length >> 1, got = await Promise.all([tbPiecesOf(u, ids.slice(0, half)), tbPiecesOf(u, ids.slice(half))]);
  return got.includes(null) ? null : got.flat();
}

// The trade as the wallet's own record shows it, { none: true } when that was read in full and shows no trade, null when it couldn't be read.
async function tbExact(t) {
  const base = `https://api.scan.pulsechain.com/api/v2/transactions/${t.tx}`;
  const txr = await fetchWithTimeout(base, {}, 10000).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!txr || String(txr.from?.hash || '').toLowerCase() !== t.who) return null;
  const tr = []; let next = '';
  for (let page = 0; page < 4; page++) {
    const j = await fetchWithTimeout(`${base}/token-transfers${next ? '?' + next : ''}`, {}, 10000).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!j || !Array.isArray(j.items)) return null;
    for (const x of j.items) {
      const dec = Number(x.total?.decimals ?? x.token?.decimals ?? 18);
      tr.push({ token: x.token?.address_hash || x.token?.address || '', sym: cleanLabel(x.token?.symbol || ''), amt: Number(x.total?.value || 0) / 10 ** dec, from: x.from?.hash || '', to: x.to?.hash || '' });
    }
    if (!j.next_page_params) break;
    if (page === 3) return null;                             // more than was read: it can't be judged
    next = new URLSearchParams(Object.entries(j.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  let plsGot = 0; next = '';                                 // plain PLS paid out inside the transaction
  for (let page = 0; page < 4; page++) {
    const it = await fetchWithTimeout(`${base}/internal-transactions${next ? '?' + next : ''}`, {}, 10000).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!it || !Array.isArray(it.items) || (page === 3 && it.next_page_params)) { plsGot = null; break; }
    plsGot += it.items.filter((x) => String(x.to?.hash || '').toLowerCase() === t.who).reduce((u, x) => u + Number(x.value || 0) / 1e18, 0);
    if (!it.next_page_params) break;
    next = new URLSearchParams(Object.entries(it.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  return tbRecord(t, Number(txr.value || 0) / 1e18, tr, t.pls, plsGot);
}
// The day's trades, the biggest 20 buys and 20 sells re-measured from the explorer (cached with the day's data).
function tbBest(day = 0) {
  const source = tbLoad(day), entry = tbCache[day];
  if (entry.best) return entry.best;
  const p = source.then(async d => {
    // the top 12 each way is plenty (only the top few are ever shown) and halves the explorer reads (20 Dec: 26 s → ~8 s)
    const pick = new Set(['buy', 'sell'].flatMap((s) => tbDistinct(d.trades.filter((t) => t.side === s), 12)));
    const top = [...pick], out = [], gone = new Set(), key = (t) => t.side + t.who + t.token;
    for (let i = 0; i < top.length; i += 8) {
      const ex = await Promise.all(top.slice(i, i + 8).map((t) => tbExact({ ...t, pls: d.plsAt ? d.plsAt(t.t) : d.pls }).catch(() => null)));
      top.slice(i, i + 8).forEach((t, k) => { const m = tbMeasured(t, ex[k]); if (m) out.push(m); else gone.add(key(t)); });
    }
    for (const t of d.trades) if (!pick.has(t) && !gone.has(key(t))) out.push({ ...t, exact: false });   // a wallet whose biggest was a loan or an arbitrage isn't named for its next one either
    const all = out.sort((x, y) => y.usd - x.usd);
    return { ...d, trades: day || typeof whaleRepTrades !== 'function' ? all : whaleRepJoin(all, whaleRepTrades(whaleRep.r, d.window)) };   // what the evening's report found elsewhere
  });
  entry.best = p;
  p.catch(() => { if (tbCache[day] === entry) delete tbCache[day]; });
  return p;
}

const tbSwapFields = 'transaction { id } timestamp from amount0In amount0Out amount1In amount1Out pair { token0 { id symbol } token1 { id symbol } }';
const tbPiece = (x, dex) => ({ tx: String(x.transaction?.id || '').toLowerCase(), who: String(x.from || '').toLowerCase(), t: +x.timestamp,
  t0: x.pair?.token0?.id, t1: x.pair?.token1?.id, s0: cleanLabel(x.pair?.token0?.symbol || ''), s1: cleanLabel(x.pair?.token1?.symbol || ''),
  a0In: x.amount0In, a0Out: x.amount0Out, a1In: x.amount1In, a1Out: x.amount1Out, dex });

// Other DEXes (9mm, Liberty Swap…): their busiest pools' trades from GeckoTerminal (last 24 hours only). n: how many were read; lost: some weren't.
async function tbOtherDex(a, b) {
  const pools = []; let lost = false, n = 0;
  for (const page of [1]) {
    const r = await geckoFetch(`https://api.geckoterminal.com/api/v2/networks/pulsechain/pools?sort=h24_volume_usd_desc&page=${page}`, { prio: 3, tries: 2, fastFail: true }).catch(() => null);
    const j = r && r.ok ? await r.json().catch(() => null) : null; if (!Array.isArray(j?.data)) lost = true;
    for (const p of (j && j.data) || []) {
      const dex = p.relationships?.dex?.data?.id || '';
      if (!/^pulsex/i.test(dex) && +p.attributes?.volume_usd?.h24 >= 3000) pools.push({ id: String(p.attributes.address).toLowerCase(), dex });
    }
  }
  const pieces = [];
  for (const p of pools.slice(0, 8)) {
    const r = await geckoFetch(`https://api.geckoterminal.com/api/v2/networks/pulsechain/pools/${p.id}/trades?trade_volume_in_usd_greater_than=250`, { prio: 3, tries: 2, fastFail: true }).catch(() => null);
    const j = r && r.ok ? await r.json().catch(() => null) : null; if (Array.isArray(j?.data)) n++; else lost = true;
    for (const t of (j && j.data) || []) {
      const x = t.attributes || {}, ts = Math.floor(Date.parse(x.block_timestamp) / 1000);
      if (!(ts >= a && ts < b)) continue;
      const from = String(x.from_token_address || '').toLowerCase(), to = String(x.to_token_address || '').toLowerCase();
      pieces.push({ tx: String(x.tx_hash || '').toLowerCase(), who: String(x.tx_from_address || '').toLowerCase(), t: ts, t0: from, t1: to,
        s0: from === PLS_NATIVE.toLowerCase() ? 'PLS' : cleanLabel(getTokenMeta(from)?.symbol || ''), s1: to === PLS_NATIVE.toLowerCase() ? 'PLS' : '',
        a0In: x.from_token_amount, a0Out: 0, a1In: 0, a1Out: x.to_token_amount, dex: p.dex });
    }
  }
  return { pieces, n, lost };
}

// Where the money went in PulseX's pools over that day (js/17a tbFlowRead): about 17 small questions, 160 KB, 10 to 20 seconds. Rejects when it couldn't all be read.
const tbFlows = {};              // day → { at, p }
function tbFlowDay(day = 0) {
  const c = tbFlows[day], now = Date.now();
  if (c && now - c.at < 15 * 60e3 && Math.floor(c.at / 864e5) === Math.floor(now / 864e5)) return c.p;
  const [a, b] = tbWindow(day), p = tbFlowRead(tbSg, sgUrls().slice(0, 2), a, b).then((r) => { if (!r) throw new Error('not all read'); return r; });
  tbFlows[day] = { at: now, p }; p.catch(() => { if (tbFlows[day]?.p === p) delete tbFlows[day]; });
  return p;
}
function tbLoad(day = 0) {
  const c = tbSnapshot(day);
  const live = !day || day === 'today';
  if (c) return c.p;
  const p = (async () => {
    const [a, b] = tbWindow(day), urls = sgUrls().slice(0, 2), missing = [];
    // 1. every trade piece worth $250+ in the window on both PulseX versions (fast: one indexed read per 1,000), then the
    // transactions they belong to, biggest first. The data service's dollar figures only pick candidates here; the value
    // shown comes from what was actually spent, read in step 3. A split trade needs just one $250+ piece to be found.
    const otherP = !live ? Promise.resolve({ pieces: [], n: 0 }) : tbOtherDex(a, b).catch(() => ({ pieces: [], n: 0, lost: true }));
    const txByUrl = await Promise.all(urls.map(async (u) => {
      const sum = new Map();
      let before = b;
      for (let page = 0; page < 6; page++) {
        const data = await tbSg(u, `{ s: swaps(first:1000, orderBy:timestamp, orderDirection:desc, where:{timestamp_gte:${a}, timestamp_lt:${before}, amountUSD_gte:"${TB_MIN_PIECE}"}) { timestamp amountUSD transaction { id } } }`);
        if (!data) { missing.push(/pulsexv2/.test(u) ? 'PulseX v2' : 'PulseX v1'); break; }
        for (const x of data.s || []) { const k = String(x.transaction?.id || '').toLowerCase(); if (k) sum.set(k, (sum.get(k) || 0) + (+x.amountUSD || 0)); }
        if ((data.s || []).length < 1000) break;
        before = +data.s[data.s.length - 1].timestamp + 1;
      }
      return [...sum];
    }));
    const best = new Map();
    for (const [k, v] of txByUrl.flat()) best.set(k, (best.get(k) || 0) + v);
    const ids = [...best].sort((x, y) => y[1] - x[1]).slice(0, TB_TXS).map(([k]) => k);
    // 2. other DEXes (last 24 hours only)
    const other = await otherP; if (other.lost) missing.push(other.n ? 'Some of the other exchanges' : 'The other exchanges');
    for (const pc of other.pieces) if (!ids.includes(pc.tx)) ids.push(pc.tx);
    // 3. every PulseX piece of those transactions, on both versions (a split trade can use both)
    const pieces = other.pieces.slice(), jobs = [];
    for (const u of urls) {
      const dex = /pulsexv2/.test(u) ? 'pulsex-v2' : 'pulsex';
      for (let i = 0; i < ids.length; i += 50) jobs.push((async () => {
        const data = await tbPiecesOf(u, ids.slice(i, i + 50));
        if (!data) { missing.push(dex === 'pulsex' ? 'PulseX v1' : 'PulseX v2'); return; }
        for (const x of data) pieces.push(tbPiece(x, dex));
      })());
    }
    await Promise.all(jobs);
    for (const pc of pieces) if (!pc.s1 && pc.t1) pc.s1 = cleanLabel(getTokenMeta(pc.t1)?.symbol || '') || pieces.find((q) => q.t0 === pc.t1 && q.s0)?.s0 || pieces.find((q) => q.t1 === pc.t1 && q.s1)?.s1 || '';
    const pls = (live && getLivePriceUsd(PLS_NATIVE)) || tbPlsFromPieces(pieces) || getLivePriceUsd(PLS_NATIVE);
    const plsAt = tbPlsAt(pieces, pls);
    return { trades: tbTrades(pieces, plsAt).filter((t) => t.usd >= TB_MIN_PIECE), other: other.n, missing: [...new Set(missing)], window: [a, b], pls, plsAt };
  })();
  const entry = { at: Date.now(), p, wallets: new Map(), top: new Map() };
  tbCache[day] = entry;
  const keys = Object.keys(tbCache).sort((a,b) => tbCache[a].at - tbCache[b].at);
  if (keys.length > TB_DAYS + 2) delete tbCache[keys.find(k => k !== String(day))];
  p.catch(() => { if (tbCache[day] === entry) delete tbCache[day]; });
  return p;
}

// The wallet behind a buy: trades that day, transactions ever, and whether it sold the token again soon after.
function tbWallet(addr, trade, day, entry = tbSnapshot(day)) {
  const k = addr + '|' + day + '|' + trade.tx;
  const cache = entry?.wallets;
  if (cache?.has(k)) return cache.get(k);
  const verdict = (async () => {
    const [a, b] = tbWindow(day), pieces = []; let blind = false;
    const [counters] = await Promise.all([
      fetchWithTimeout(`https://api.scan.pulsechain.com/api/v2/addresses/${addr}/counters`, {}, 10000).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ...sgUrls().slice(0, 2).map(async (u) => {
        const r = await sgQuery(u, `{ s: swaps(first:100, orderBy:timestamp, where:{from:"${addr}", timestamp_gte:${a - 3600}, timestamp_lt:${b + 3600}}) { ${tbSwapFields} } }`, null, 20000, true, 3).catch(() => null);
        if (!r?.data) blind = true;
        for (const x of r?.data?.s || []) pieces.push(tbPiece(x, ''));
      }),
    ]);
    const inDay = new Set(pieces.filter((p) => p.t >= a && p.t < b).map((p) => p.tx));
    // a later transaction in which the wallet's balance of the bought token went down = sold again
    let flipMins = null;
    const byTx = new Map();
    for (const p of pieces) { if (!byTx.has(p.tx)) byTx.set(p.tx, []); byTx.get(p.tx).push(p); }
    for (const [tx, legs] of byTx) {
      if (tx === trade.tx) continue;
      let n = 0, t = 0;
      for (const p of legs) { t = p.t; if (p.t0 === trade.token) n += +p.a0Out - +p.a0In; if (p.t1 === trade.token) n += +p.a1Out - +p.a1In; }
      if ((trade.side === 'sell' ? n > 0 : n < 0) && t >= trade.t && (flipMins == null || (t - trade.t) / 60 < flipMins)) flipMins = (t - trade.t) / 60;
    }
    const s = { trades: Math.max(1, inDay.size), lifetime: Number(counters?.transactions_count) || 0, flipMins }, bot = tbBotReason(s);
    if (blind && !bot) throw new Error('its trades that day couldn\'t be read');      // shown as "Wallet check unavailable", never as a real wallet
    const fresh = s.lifetime && s.lifetime <= 50 ? await tbFresh(addr).catch(() => null) : null;
    return { ...s, bot, fresh };
  })();
  if (cache) {
    if (cache.size >= 64) cache.delete(cache.keys().next().value);
    cache.set(k, verdict);
    verdict.catch(() => { if (cache.get(k) === verdict) cache.delete(k); });
  }
  return verdict;
}

// The top real-wallet buys, checking the biggest buyers until enough people are found (bots are kept aside).
async function tbTop(day = 0, n = 5, side = 'buy') {
  const best = tbBest(day), entry = tbCache[day], key = side + ':' + n;
  if (entry.top.has(key)) return entry.top.get(key);
  const result = best.then(d => tbRank(d, entry, day, n, side));
  if (entry.top.size < 8) entry.top.set(key, result);
  result.catch(() => entry.top.delete(key));
  return result;
}
async function tbRank(d, entry, day, n, side) {
  const real = [], bots = [], seen = new Set(), list = [], measured = new Set(d.trades.filter((t) => t.exact && t.side === side).map((t) => t.who + t.token));
  for (const t of d.trades.filter((x) => x.side === side)) {                          // one row per wallet and token (its biggest buy)
    if (!t.who || seen.has(t.who + t.token) || (!t.exact && measured.has(t.who + t.token))) continue;   // the one measured exactly speaks for the rest
    seen.add(t.who + t.token); list.push(t);
  }
  // check the wallets 8 at a time, in order, until 5 real ones are found (or 16 checked)
  const step = Math.min(8, n + 2);                     // a couple more than needed per round (bots are skipped)
  for (let i = 0; i < Math.min(list.length, 16) && real.length < n; i += step) {
    const chunk = list.slice(i, Math.min(i + step, 16)), ws = await Promise.all(chunk.map((t) => tbWallet(t.who, t, day, entry).catch(() => null)));
    chunk.forEach((t, k) => { if (real.length < n || (ws[k] && ws[k].bot)) (ws[k] && ws[k].bot ? bots : real).push({ ...t, w: ws[k] }); });
  }
  // only bot-like buys bigger than the 5th real one are worth mentioning
  const floor = real.length ? real[real.length - 1].usd : 0;
  return { ...d, real, bots: bots.filter((t) => t.usd >= floor) };
}

