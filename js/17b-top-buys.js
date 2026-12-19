// 🏆 Top buys of the day (19 Dec, owner request): the biggest buys across EVERY token and pool, not just the main
// pools. Candidates are the biggest PLS / stablecoin payments into any PulseX pool (v1 + v2), plus the busiest pools on
// other DEXes. Every piece of each transaction is then read and added up, and the buy is valued by the PLS or
// stablecoins actually spent (the PulseX data's own dollar figure is wrong for some thin pairs). The biggest buyers are
// then checked: wallets that trade all day, have huge transaction counts or sell again within minutes are bot-like.

const TB_DAYS = 7, TB_MIN_PIECE = 250, TB_TXS = 200;
const tbCache = {};             // day → { at, p: Promise<{ trades, other, missing }> }
const tbWallets = {};           // addr|day → Promise<verdict>
// PulseChain's fork copies of Ethereum stablecoins share their names but are worth a fraction of a cent: name them clearly.
const TB_FORK = { '0x6b175474e89094c44da98b954eedeac495271d0f': 'pDAI', '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': 'pUSDC', '0xdac17f958d2ee523a2206206994597c13d831ec7': 'pUSDT' };
// A PulseX data request, tried up to 3 times (the service is sometimes briefly busy). Returns the data or null.
async function tbSg(url, q, ms = 30000) {
  for (let a = 0; a < 3; a++) {
    const r = await sgQuery(url, q, null, ms, true, 3).catch(() => null);
    if (r && r.data) return r.data;
    await new Promise((ok) => setTimeout(ok, 1200 * (a + 1)));
  }
  return null;
}

// Each buy from a list of swap pieces (pure: tested). s: { tx, who, t, t0, t1, s0, s1, a0In, a0Out, a1In, a1Out, dex }.
// Per transaction, what the trader put in and took out is netted, so the hops of a routed or split trade cancel out.
// A buy pays PLS or stablecoins (net) and ends with a token that isn't a stablecoin (PLS itself counts when bought with
// stablecoins). Token-for-token swaps and transactions that end with more money than they started (arbitrage) aren't buys.
function tbTrades(swaps, plsUsd) {
  const W = PLS_NATIVE.toLowerCase(), price = (a) => (a === W ? plsUsd : STABLE_TOKENS_SET.has(a) ? 1 : null);
  const txs = new Map();
  for (const s of swaps) {
    if (!s || !s.tx) continue;
    let x = txs.get(s.tx);
    if (!x) txs.set(s.tx, (x = { tx: s.tx, who: s.who || '', t: 0, net: new Map(), sym: new Map(), legs: 0, dex: new Set() }));
    x.t = Math.max(x.t, +s.t || 0); x.legs++; if (s.dex) x.dex.add(s.dex); if (!x.who && s.who) x.who = s.who;
    for (const [tok, sym, inn, out] of [[s.t0, s.s0, +s.a0In || 0, +s.a0Out || 0], [s.t1, s.s1, +s.a1In || 0, +s.a1Out || 0]]) {
      if (!tok) continue;
      const k = String(tok).toLowerCase(), n = x.net.get(k) || { n: 0, g: 0 };
      n.n += out - inn; n.g += out + inn; x.net.set(k, n); if (sym) x.sym.set(k, sym);
    }
  }
  const out = [];
  for (const x of txs.values()) {
    if (!(plsUsd > 0)) break;
    const net = [...x.net].map(([k, v]) => [k, Math.abs(v.n) < v.g * 0.005 ? 0 : v.n]);   // dust from fee-on-transfer tokens
    if (net.some(([k, n]) => n < 0 && price(k) == null)) continue;                         // paid with another token
    const gotTokens = net.filter(([k, n]) => n > 0 && k !== W && price(k) == null);
    const plsGot = net.find(([k, n]) => k === W && n > 0);
    let token;
    if (gotTokens.length) token = gotTokens.sort((a, b) => b[1] - a[1])[0];
    else if (plsGot) token = plsGot;
    else continue;
    let usd = 0;
    for (const [k, n] of net) {
      if (k === token[0] || !n || price(k) == null) continue;
      usd += -n * price(k);                                                                 // spent minus any money back
    }
    if (!(usd > 0)) continue;
    out.push({ tx: x.tx, who: x.who, t: x.t, token: token[0], sym: token[0] === W ? 'PLS' : TB_FORK[token[0]] || x.sym.get(token[0]) || '?', amt: token[1], usd, legs: x.legs, dex: [...x.dex] });
  }
  return out.sort((a, b) => b.usd - a.usd);
}

// The exact buy from the explorer's record of one transaction (pure: tested): what left the wallet (PLS sent with the
// transaction plus tokens) and what arrived in it. Catches every DEX and aggregator route. tr: [{ token, sym, amt, from, to }].
function tbFromTransfers(who, plsSent, tr, plsUsd) {
  const W = PLS_NATIVE.toLowerCase(), price = (a) => (a === W ? plsUsd : STABLE_TOKENS_SET.has(a) ? 1 : null);
  if (!(plsUsd > 0)) return null;
  const net = new Map([[W, -(+plsSent || 0)]]), sym = new Map();
  for (const t of tr) {
    const k = String(t.token).toLowerCase(), v = +t.amt || 0; if (t.sym) sym.set(k, t.sym);
    if (String(t.to).toLowerCase() === who) net.set(k, (net.get(k) || 0) + v);
    if (String(t.from).toLowerCase() === who) net.set(k, (net.get(k) || 0) - v);
  }
  const rows = [...net].filter(([, v]) => v);
  if (rows.some(([k, v]) => v < 0 && price(k) == null)) return null;                     // paid with another token
  let got = rows.filter(([k, v]) => v > 0 && price(k) == null).sort((x, y) => y[1] - x[1])[0] || rows.find(([k, v]) => k === W && v > 0);
  // Plain PLS paid out to the wallet isn't a token transfer (it arrives inside the transaction), so a stablecoin
  // payment with nothing else arriving is a PLS buy; the amount of PLS then comes from the pool data.
  if (!got && rows.some(([k, v]) => v < 0 && STABLE_TOKENS_SET.has(k))) got = [W, null];
  if (!got) return null;
  let usd = 0;
  for (const [k, v] of rows) if (k !== got[0] && price(k) != null) usd += -v * price(k);
  if (!(usd > 0)) return null;
  return { token: got[0], sym: got[0] === W ? 'PLS' : TB_FORK[got[0]] || sym.get(got[0]) || '?', amt: got[1], usd };
}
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
    next = new URLSearchParams(Object.entries(j.next_page_params).map(([k, v]) => [k, String(v)])).toString();
  }
  return tbFromTransfers(t.who, Number(txr.value || 0) / 1e18, tr, t.pls);
}
// The day's buys, the biggest 20 re-measured from the explorer (cached with the day's data).
function tbBest(day = 0) {
  const c = tbCache[day];
  return c && c.best ? c.best : (async () => {
    const d = await tbLoad(day), cc = tbCache[day];
    if (cc && cc.best) return cc.best;
    const p = (async () => {
      const top = d.trades.slice(0, 20), out = d.trades.slice(20).map((t) => ({ ...t, exact: false }));
      for (let i = 0; i < top.length; i += 5) {
        const ex = await Promise.all(top.slice(i, i + 5).map((t) => tbExact({ ...t, pls: d.pls }).catch(() => null)));
        top.slice(i, i + 5).forEach((t, k) => out.push(ex[k] ? { ...t, ...ex[k], amt: ex[k].amt ?? t.amt, exact: true } : { ...t, exact: false }));
      }
      return { ...d, trades: out.sort((x, y) => y.usd - x.usd) };
    })();
    if (tbCache[day]) tbCache[day].best = p;
    return p;
  })();
}

// Is the wallet behind a big buy a person or a bot? (pure: tested) s: { trades, lifetime, flipMins }
function tbBotReason(s) {
  if (!s) return '';
  if (s.trades >= 25) return `traded ${s.trades} times that day`;
  if (s.lifetime >= 20000) return `${Math.round(s.lifetime).toLocaleString('en-GB')} transactions in total`;
  if (s.flipMins != null && s.flipMins <= 30) return `sold it again within ${Math.max(1, Math.round(s.flipMins))} min`;
  return '';
}

// The time window: day 0 = the last 24 hours, day n = the whole UTC day n days ago.
function tbWindow(day, nowSec = Date.now() / 1000) {
  if (!day) return [Math.floor(nowSec - 86400), Math.floor(nowSec)];
  const start = Math.floor(nowSec / 86400) * 86400 - day * 86400;
  return [start, start + 86400];
}
const tbSwapFields = 'transaction { id } timestamp from amount0In amount0Out amount1In amount1Out pair { token0 { id symbol } token1 { id symbol } }';
const tbPiece = (x, dex) => ({ tx: String(x.transaction?.id || '').toLowerCase(), who: String(x.from || '').toLowerCase(), t: +x.timestamp,
  t0: x.pair?.token0?.id, t1: x.pair?.token1?.id, s0: cleanLabel(x.pair?.token0?.symbol || ''), s1: cleanLabel(x.pair?.token1?.symbol || ''),
  a0In: x.amount0In, a0Out: x.amount0Out, a1In: x.amount1In, a1Out: x.amount1Out, dex });

// Other DEXes (9mm, Liberty Swap…): their busiest pools' trades from GeckoTerminal (last 24 hours only).
async function tbOtherDex(a, b) {
  const pools = [];
  for (const page of [1]) {
    const r = await geckoFetch(`https://api.geckoterminal.com/api/v2/networks/pulsechain/pools?sort=h24_volume_usd_desc&page=${page}`, { prio: 3, tries: 2, fastFail: true }).catch(() => null);
    const j = r && r.ok ? await r.json().catch(() => null) : null;
    for (const p of (j && j.data) || []) {
      const dex = p.relationships?.dex?.data?.id || '';
      if (!/^pulsex/i.test(dex) && +p.attributes?.volume_usd?.h24 >= 3000) pools.push({ id: String(p.attributes.address).toLowerCase(), dex });
    }
  }
  const pieces = [];
  for (const p of pools.slice(0, 8)) {
    const r = await geckoFetch(`https://api.geckoterminal.com/api/v2/networks/pulsechain/pools/${p.id}/trades?trade_volume_in_usd_greater_than=250`, { prio: 3, tries: 2, fastFail: true }).catch(() => null);
    const j = r && r.ok ? await r.json().catch(() => null) : null;
    for (const t of (j && j.data) || []) {
      const x = t.attributes || {}, ts = Math.floor(Date.parse(x.block_timestamp) / 1000);
      if (!(ts >= a && ts < b)) continue;
      const from = String(x.from_token_address || '').toLowerCase(), to = String(x.to_token_address || '').toLowerCase();
      pieces.push({ tx: String(x.tx_hash || '').toLowerCase(), who: String(x.tx_from_address || '').toLowerCase(), t: ts, t0: from, t1: to,
        s0: from === PLS_NATIVE.toLowerCase() ? 'PLS' : cleanLabel(getTokenMeta(from)?.symbol || ''), s1: to === PLS_NATIVE.toLowerCase() ? 'PLS' : '',
        a0In: x.from_token_amount, a0Out: 0, a1In: 0, a1Out: x.to_token_amount, dex: p.dex });
    }
  }
  return { pieces, n: pools.length };
}

function tbLoad(day = 0) {
  const c = tbCache[day];
  if (c && Date.now() - c.at < (day ? 6 * 3600e3 : 10 * 60e3)) return c.p;
  const p = (async () => {
    const [a, b] = tbWindow(day), urls = sgUrls().slice(0, 2), missing = [];
    // 1. every trade piece worth $250+ in the window on both PulseX versions (fast: one indexed read per 1,000), then the
    // 200 biggest transactions by those pieces. The data service's dollar figures only pick candidates here; the value
    // shown comes from what was actually spent, read in step 3. A split trade needs just one $250+ piece to be found.
    const otherP = day ? Promise.resolve({ pieces: [], n: 0 }) : tbOtherDex(a, b).catch(() => ({ pieces: [], n: 0 }));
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
    const other = await otherP;
    for (const pc of other.pieces) if (!ids.includes(pc.tx)) ids.push(pc.tx);
    // 3. every PulseX piece of those transactions, on both versions (a split trade can use both)
    const pieces = other.pieces.slice(), jobs = [];
    for (const u of urls) {
      const dex = /pulsexv2/.test(u) ? 'pulsex-v2' : 'pulsex';
      for (let i = 0; i < ids.length; i += 100) jobs.push((async () => {
        const data = await tbSg(u, `{ s: swaps(first:1000, where:{transaction_in:${JSON.stringify(ids.slice(i, i + 100))}}) { ${tbSwapFields} } }`);
        if (!data) { missing.push(dex === 'pulsex' ? 'PulseX v1' : 'PulseX v2'); return; }
        for (const x of data.s || []) pieces.push(tbPiece(x, dex));
      })());
    }
    await Promise.all(jobs);
    for (const pc of pieces) if (!pc.s1 && pc.t1) pc.s1 = cleanLabel(getTokenMeta(pc.t1)?.symbol || '') || pieces.find((q) => q.t0 === pc.t1 && q.s0)?.s0 || pieces.find((q) => q.t1 === pc.t1 && q.s1)?.s1 || '';
    const pls = (!day && getLivePriceUsd(PLS_NATIVE)) || tbPlsFromPieces(pieces);
    return { trades: tbTrades(pieces, pls), other: other.n, missing: [...new Set(missing)], window: [a, b], pls };
  })();
  tbCache[day] = { at: Date.now(), p };
  p.catch(() => { delete tbCache[day]; });
  return p;
}
// PLS's dollar price from the day's own PLS ↔ stablecoin swaps (for past days), median of the pieces.
function tbPlsFromPieces(pieces) {
  const W = PLS_NATIVE.toLowerCase(), r = [];
  for (const s of pieces) {
    const [p, q] = s.t0 === W && STABLE_TOKENS_SET.has(s.t1) ? [+s.a0In + +s.a0Out, +s.a1In + +s.a1Out] : s.t1 === W && STABLE_TOKENS_SET.has(s.t0) ? [+s.a1In + +s.a1Out, +s.a0In + +s.a0Out] : [0, 0];
    if (p > 0 && q > 0) r.push(q / p);
  }
  r.sort((x, y) => x - y);
  return r.length ? r[r.length >> 1] : getLivePriceUsd(PLS_NATIVE);
}

// The wallet behind a buy: trades that day, transactions ever, and whether it sold the token again soon after.
function tbWallet(addr, trade, day) {
  const k = addr + '|' + day;
  if (tbWallets[k]) return tbWallets[k];
  return (tbWallets[k] = (async () => {
    const [a, b] = tbWindow(day), pieces = [];
    const [counters] = await Promise.all([
      fetchWithTimeout(`https://api.scan.pulsechain.com/api/v2/addresses/${addr}/counters`, {}, 10000).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ...sgUrls().slice(0, 2).map(async (u) => {
        const r = await sgQuery(u, `{ s: swaps(first:500, orderBy:timestamp, where:{from:"${addr}", timestamp_gte:${a - 3600}, timestamp_lt:${b + 3600}}) { ${tbSwapFields} } }`, null, 20000, true, 3).catch(() => null);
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
      if (n < 0 && t >= trade.t && (flipMins == null || (t - trade.t) / 60 < flipMins)) flipMins = (t - trade.t) / 60;
    }
    const s = { trades: Math.max(1, inDay.size), lifetime: Number(counters?.transactions_count) || 0, flipMins };
    return { ...s, bot: tbBotReason(s) };
  })());
}

// The top real-wallet buys, checking the biggest buyers until enough people are found (bots are kept aside).
async function tbTop(day = 0, n = 5) {
  const d = await tbBest(day), real = [], bots = [], seen = new Set(), list = [];
  for (const t of d.trades) {                          // one row per wallet and token (its biggest buy)
    if (!t.who || seen.has(t.who + t.token)) continue;
    seen.add(t.who + t.token); list.push(t);
  }
  // check the wallets 8 at a time, in order, until 5 real ones are found (or 16 checked)
  for (let i = 0; i < Math.min(list.length, 16) && real.length < n; i += 8) {
    const chunk = list.slice(i, i + 8), ws = await Promise.all(chunk.map((t) => tbWallet(t.who, t, day).catch(() => null)));
    chunk.forEach((t, k) => { if (real.length < n || (ws[k] && ws[k].bot)) (ws[k] && ws[k].bot ? bots : real).push({ ...t, w: ws[k] }); });
  }
  // only bot-like buys bigger than the 5th real one are worth mentioning
  const floor = real.length ? real[real.length - 1].usd : 0;
  return { ...d, real, bots: bots.filter((t) => t.usd >= floor) };
}

// ---- Whale watch: the "Top 5 buys" box ----
const tb = { day: 0, res: null, loading: false, err: '', showBots: false, run: 0 };
async function tbRefresh(force) {
  const day = tb.day, run = ++tb.run;                  // a newer request (e.g. another day picked) wins
  if (force) { delete tbCache[day]; }
  tb.loading = true; tb.err = ''; renderWhales();
  let res = null, err = '';
  try { res = await tbTop(day, 5); } catch (_) { err = 'Couldn’t reach the PulseX data service: try again in a minute.'; }
  if (run !== tb.run) return;
  tb.res = res; tb.err = err; tb.loading = false; renderWhales();
}
function tbHtml() {
  if (!tb.res && !tb.loading && !tb.err) setTimeout(() => tbRefresh(false), 0);
  const days = Array.from({ length: TB_DAYS }, (_, i) => [i, i === 0 ? 'last 24 hours' : i === 1 ? 'yesterday' : new Date(tbWindow(i)[0] * 1000).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })]);
  const sel = `<select data-tb="day" class="bg-black/60 border border-white/10 rounded-md px-1.5 py-1 text-[11px] text-white font-bold">${days.map(([v, t]) => `<option value="${v}" ${v === tb.day ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const ago = (t) => { const s = Date.now() / 1000 - t; return s < 3600 ? `${Math.max(1, Math.round(s / 60))}m ago` : s < 86400 ? `${Math.round(s / 3600)}h ago` : new Date(t * 1000).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' }); };
  const watched = new Set(whales.list.map((w) => w.addr));
  const row = (t, i, bot) => `<div class="tb-row${bot ? ' bot' : ''}">
      <span class="tb-rank">${bot ? '🤖' : '#' + (i + 1)}</span>
      <div class="tb-main"><b class="tb-usd">${wfUsd(t.usd)}</b> <span class="tb-tok">of ${t.sym}</span>
        <div class="tb-sub"><a href="https://scan.pulsechain.com/address/${t.who}" target="_blank" rel="noopener noreferrer">${shortAddr(t.who)}↗</a> · <a href="https://scan.pulsechain.com/tx/${t.tx}" target="_blank" rel="noopener noreferrer">${ago(t.t)}</a>${t.exact ? '' : ' · PulseX part only'}${t.legs > 1 ? ` · ${t.legs} pools` : ''}${t.dex.some((x) => !/^pulsex/.test(x)) ? ' · ' + t.dex.filter((x) => !/^pulsex/.test(x)).join(', ') : ''}</div>
        <div class="tb-why">${bot ? 'Bot-like: ' + t.w.bot : t.w ? `Real wallet: ${t.w.trades} trade${t.w.trades === 1 ? '' : 's'} that day · ${t.w.lifetime.toLocaleString('en-GB')} transactions ever${t.w.flipMins != null ? ` · sold again after ${t.w.flipMins < 120 ? Math.round(t.w.flipMins) + ' min' : Math.round(t.w.flipMins / 60) + 'h'}` : ' · no PulseX sale seen since'}` : 'Wallet check unavailable'}</div></div>
      ${bot ? '' : watched.has(t.who) ? '<span class="tb-on">watching</span>' : `<button data-wh="tb-watch" data-addr="${t.who}" class="wf-watch">+ watch</button>`}
    </div>`;
  const r = tb.res;
  return `<div class="tb-box">
    <div class="tb-head"><b>${ico('whale')} Top 5 buys</b><label>${sel}</label></div>
    ${tb.loading ? '<div class="wf-note">Reading every buy on PulseX and the busiest other DEX pools, then checking the wallets…</div>' : tb.err ? `<div class="wf-note warn">${tb.err} <button data-wh="tb-refresh" class="underline">Try again</button></div>` : ''}
    ${!tb.loading && r ? `${r.missing.length ? `<div class="wf-note warn">⚠ ${r.missing.join(' and ')} didn't answer, so some buys may be missing. <button data-wh="tb-refresh" class="underline">Try again</button></div>` : ''}
      ${r.real.map((t, i) => row(t, i)).join('') || '<div class="wf-note">No buys by real wallets found for this day.</div>'}
      ${r.real.some((t) => !watched.has(t.who)) ? '<button data-wh="tb-watch-all" class="wf-more">+ Watch all of these wallets (alerts when they trade)</button>' : ''}
      ${r.bots.length ? `<button data-wh="tb-bots" class="wf-more">${tb.showBots ? 'Hide' : 'Show'} ${r.bots.length} bigger buy${r.bots.length === 1 ? '' : 's'} by bot-like wallets</button>${tb.showBots ? r.bots.map((t) => row(t, 0, true)).join('') : ''}` : ''}
      <div class="wf-note">Every buy paid with PLS or stablecoins in every PulseX pool (v1 + v2)${r.other ? ` and the ${r.other} busiest pools on other DEXes` : tb.day ? ' (other DEXes only for the last 24 hours)' : ''}. Each buy is measured from what actually left and arrived in the wallet (the explorer's record of the transaction), so trades split across pools, DEXes and aggregators count once, at full size. Bot-like = traded 25+ times that day, 20,000+ transactions ever, or sold again within 30 minutes. Public on-chain data; wallets are anonymous. Not advice.</div>` : ''}
  </div>`;
}

if (typeof module !== 'undefined') module.exports = { tbTrades, tbFromTransfers, tbBotReason, tbWindow };
