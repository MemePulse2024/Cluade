// Whale board (19 Dec, owner request): built on the Top buys engine (17b).
//   Top buys / Top sells · Money flow · Streaks · Grand Prix (weekly) · Scorecard (are they any good?)
//   Fresh-wallet whales · Big holders selling · New money in (bridged from Ethereum)
// All public on-chain data, read-only; wallets are anonymous. Past results only, never advice.

const TB_BRIDGE = '0x4fd0aaa7506f3d9cb8274bdb946ec42a1b8751ef';      // PulseChain's OmniBridge (home side)
const TB_BRIDGED = [                                                   // assets that arrive from Ethereum (minted here)
  ['0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', 'USDC'], ['0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f', 'USDT'],
  ['0xefd766ccb38eaf1dfd701853bfce31359239f305', 'DAI'], ['0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c', 'WETH'],
  ['0x57fde0a71132198bbec939b98976993d8d89d225', 'eHEX']];   // WBTC left out: the explorer times out on it
const tbJson = (url, ms = 12000) => fetchWithTimeout(url, {}, ms).then((r) => (r.ok ? r.json() : null)).catch(() => null);


// ---------- data ----------
// The week (today so far + the 6 UTC days before), 2 days at a time. Pool estimates; fine for totals and streaks.
let tbWeekP = null, tbWeekAt = 0;
function tbWeek() {
  if (tbWeekP && Date.now() - tbWeekAt < 15 * 60e3) return tbWeekP;
  tbWeekAt = Date.now();
  tbWeekP = (async () => {
    const want = ['today', 1, 2, 3, 4, 5, 6], out = [];
    for (let i = 0; i < want.length; i += 2) {
      const got = await Promise.all(want.slice(i, i + 2).map((d) => tbLoad(d).then((r) => ({ day: d, trades: r.trades, missing: r.missing })).catch(() => ({ day: d, trades: [], missing: ['PulseX'] }))));
      out.push(...got);
    }
    return out;
  })();
  tbWeekP.catch(() => { tbWeekP = null; });
  return tbWeekP;
}
// Fresh wallet: first used within 7 days? who funded it, and did money arrive over the bridge from Ethereum?
async function tbFresh(addr) {
  const [txs, tts] = await Promise.all([tbJson(`https://api.scan.pulsechain.com/api/v2/addresses/${addr}/transactions`), tbJson(`https://api.scan.pulsechain.com/api/v2/addresses/${addr}/token-transfers`)]);
  const items = [...(txs?.items || []), ...(tts?.items || [])];
  if (!items.length || txs?.next_page_params) return null;                 // more history than one page: not new
  const first = Math.min(...items.map((x) => Date.parse(x.timestamp)).filter(Number.isFinite));
  const days = (Date.now() - first) / 86400e3;
  if (!(days <= 7)) return null;
  const incoming = (txs?.items || []).filter((x) => String(x.to?.hash || '').toLowerCase() === addr && Number(x.value) > 0).sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))[0];
  const bridged = (tts?.items || []).find((x) => x.type === 'token_minting' && /affirmation/i.test(x.method || '') && String(x.to?.hash || '').toLowerCase() === addr);
  return { days, funder: incoming ? String(incoming.from?.hash || '').toLowerCase() : '',
    bridged: bridged ? { sym: cleanLabel(bridged.token?.symbol || ''), amt: Number(bridged.total?.value || 0) / 10 ** Number(bridged.total?.decimals ?? 18) } : null };
}
// Dollar prices for any tokens (DexScreener, deepest pool per token), 30 at a time.
async function tbPrices(addrs) {
  const out = {}, list = [...new Set(addrs)];
  for (const a of list) { const p = getLivePriceUsd(a); if (p > 0) out[a] = p; }
  const need = list.filter((a) => !out[a]);
  for (let i = 0; i < need.length; i += 30) {
    const j = await tbJson(`https://api.dexscreener.com/tokens/v1/pulsechain/${need.slice(i, i + 30).join(',')}`);
    for (const a of need.slice(i, i + 30)) { const q = poolPrice(a, Array.isArray(j) ? j : []); if (q.usd > 0 && q.liq > 0) out[a] = q.usd; }
  }
  for (const a of list) if (STABLE_TOKENS_SET.has(a)) out[a] = 1;
  return out;
}
// PulseX's record shows only its own part of a trade: USDC for HEX by way of PLSX read as "bought PLSX, down 98%" (1 Jan 2027). So what was really paid and
// received comes from each transaction itself. got: chainDecode's answer. → { buys, unread: how many couldn't be read }. Anything that wasn't a buy is dropped. (pure)
function tbScoreBuys(found, got, plsAt) {
  const by = new Map(got.map((x) => [x.tx, x])), none = new Set(got.none || []), pls = PLS_NATIVE.toLowerCase(), buys = []; let unread = 0;
  for (const b of found) {
    const x = by.get(b.tx); if (!x) { if (!none.has(b.tx)) unread++; continue; }
    const paid = STABLE_TOKENS_SET.has(x.sellTok) ? x.sellAmt : x.sellTok === pls ? x.sellAmt * (plsAt(x.time) || 0) : 0;
    if (!STABLE_TOKENS_SET.has(x.buyTok) && paid > 0) buys.push({ tx: x.tx, t: x.time, token: x.buyTok, sym: x.buyTok === b.token ? b.sym : x.buySym, amt: x.buyAmt, usd: paid });
  }
  return { buys, unread };
}
// Scorecard: the wallet's biggest buys over 30 days (found through PulseX, measured on the chain), against today's prices.
const tbScores = {};
const tbList = (m) => m.map((x, i) => (i ? x.replace(/^(The|Some) /, (y) => y.toLowerCase()) : x)).join(', ').replace(/, ([^,]*)$/, ' and $1');   // "PulseX v2, PulseX v1 and the other exchanges"
function tbScore(addr) {
  if (tbScores[addr] && Date.now() - tbScores[addr].at < 15 * 60e3) return tbScores[addr].p;
  const p = (async () => {
    const since = Math.floor(Date.now() / 1000) - 30 * 86400, pieces = [], urls = sgUrls().slice(0, 2); let cut = 0;   // cut: a busy wallet has more than one answer holds: only what came after this was read in full
    const [, pd] = await Promise.all([
      Promise.all(urls.map(async (u) => { const d = await tbSg(u, `{ s: swaps(first:1000, orderBy:timestamp, orderDirection:desc, where:{from:"${addr}", timestamp_gte:${since}}) { ${tbSwapFields} } }`); if (!d) throw new Error('not all read'); if ((d.s || []).length >= 1000) cut = Math.max(cut, +d.s[d.s.length - 1].timestamp + 1); for (const x of d.s || []) pieces.push(tbPiece(x, '')); })),
      tbSg(urls[urls.length - 1], `{ d: tokenDayDatas(first:32, orderBy:date, orderDirection:desc, where:{token:"${PLS_NATIVE.toLowerCase()}"}) { date priceUSD } }`),
    ]);
    const plsDay = new Map((pd?.d || []).map((x) => [+x.date, +x.priceUSD])), nowPls = getLivePriceUsd(PLS_NATIVE);
    const byDay = new Map();
    for (const pc of pieces) { if (pc.t < cut) continue; const d = Math.floor(pc.t / 86400) * 86400; if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(pc); }
    const trades = [];
    for (const [d, list] of byDay) trades.push(...tbTrades(list, plsDay.get(d) || nowPls));
    const found = trades.filter((t) => t.side === 'buy').sort((a, b) => b.usd - a.usd).slice(0, 25);
    await plsPricesFor(found.map((b) => b.t)).catch(() => {});
    const { buys, unread } = tbScoreBuys(found, await chainDecode(addr, found.map((b) => b.tx), true), (t) => plsHourAt(t) || plsDay.get(Math.floor(t / 86400) * 86400));
    if (unread && !buys.length) throw new Error('not all read');
    const now = await tbPrices(buys.map((b) => b.token));
    return { cut, unread, score: tbScoreOf(buys, now), trades: trades.length };
  })();
  tbScores[addr] = { at: Date.now(), p };
  p.catch(() => { delete tbScores[addr]; });
  return p;
}
// Top-10 holders of the tokens in your list who sold through PulseX in the last 24 hours, with the share of their bag.
let tbHoldP = null, tbHoldAt = 0;
function tbHolderMoves() {
  if (tbHoldP && Date.now() - tbHoldAt < 10 * 60e3) return tbHoldP;
  tbHoldAt = Date.now();
  tbHoldP = (async () => {
    const toks = state.tokens.map((t) => t.address.toLowerCase()).filter(isTradeTarget), who = new Map(), lost = [];
    await Promise.all(toks.map(async (tok) => {
      const isPls = tok === PLS_NATIVE.toLowerCase();
      const j = await tbJson(isPls ? 'https://api.scan.pulsechain.com/api/v2/addresses' : `https://api.scan.pulsechain.com/api/v2/tokens/${tok}/holders`);
      const dec = isPls ? 18 : await chainDecOf(tok); if (dec === null || !Array.isArray(j?.items)) { lost.push(getTokenMeta(tok).symbol || 'PLS'); return; }
      let rank = 0;
      for (const it of j?.items || []) {
        const a = String(isPls ? it.hash : it.address?.hash || '').toLowerCase(), contract = !!(isPls ? it.is_contract : it.address?.is_contract);
        rank++;
        if (!a || contract) continue;
        if ([...who.values()].flat().filter((x) => x.token === tok).length >= 10) break;
        if (!who.has(a)) who.set(a, []);
        who.get(a).push({ token: tok, rank, bal: Number(isPls ? it.coin_balance : it.value || 0) / 10 ** dec });
      }
    }));
    const addrs = [...who.keys()], since = Math.floor(Date.now() / 1000) - 86400, pieces = [];
    if (!addrs.length) throw new Error('no holder list');
    await Promise.all(sgUrls().slice(0, 2).map(async (u) => {
      const d = await tbSg(u, `{ s: swaps(first:1000, orderBy:amountUSD, orderDirection:desc, where:{from_in:${JSON.stringify(addrs)}, timestamp_gte:${since}}) { ${tbSwapFields} } }`);
      if (!d) throw new Error('not all read');                          // "nobody sold" may only be said after reading everything
      for (const x of d.s || []) pieces.push(tbPiece(x, ''));
    }));
    const moves = [];
    for (const t of tbTrades(pieces, getLivePriceUsd(PLS_NATIVE))) {
      if (t.side !== 'sell') continue;
      const h = (who.get(t.who) || []).find((x) => x.token === t.token); if (!h) continue;
      const pct = t.amt / (h.bal + t.amt);
      if (pct >= 0.01 || t.usd >= 1000) moves.push({ ...t, rank: h.rank, pct });
    }
    return { moves: moves.sort((a, b) => b.pct - a.pct), n: addrs.length, toks: toks.length - lost.length, lost };
  })();
  tbHoldP.catch(() => { tbHoldP = null; });
  return tbHoldP;
}
// New money in: assets minted here by the bridge (arrived from Ethereum) minus those burned to go back, last 7 days.
let tbBridgeP = null, tbBridgeAt = 0;
function tbBridge() {
  if (tbBridgeP && Date.now() - tbBridgeAt < 15 * 60e3) return tbBridgeP;
  tbBridgeAt = Date.now();
  tbBridgeP = (async () => {
    const now = Math.floor(Date.now() / 1000), since = Math.floor(now / 86400) * 86400 - 6 * 86400, prices = await tbPrices(TB_BRIDGED.map(([a]) => a));
    const ev = []; let partial = false;
    await Promise.all(TB_BRIDGED.map(async ([tok, sym]) => {
      let next = '';
      for (let page = 0; page < 20; page++) {
        const j = await tbJson(`https://api.scan.pulsechain.com/api/v2/addresses/0x0000000000000000000000000000000000000000/token-transfers?filter=from&token=${tok}${next ? '&' + next : ''}`, 15000);
        if (!j || !Array.isArray(j.items)) { partial = true; return; }
        let old = false;
        for (const x of j.items) {
          const t = Math.floor(Date.parse(x.timestamp) / 1000); if (t < since) { old = true; break; }
          const amt = Number(x.total?.value || 0) / 10 ** Number(x.total?.decimals ?? 18), usd = amt * (prices[tok] || 0);
          if (x.type === 'token_minting' && /affirmation/i.test(x.method || '')) ev.push({ t, usd, dir: 'in', sym, who: String(x.to?.hash || '').toLowerCase() });
          else if (x.type === 'token_burning' && String(x.from?.hash || '').toLowerCase() === TB_BRIDGE) ev.push({ t, usd, dir: 'out', sym });
        }
        if (old || !j.next_page_params) return;
        if (page === 19) partial = true;
        next = new URLSearchParams(Object.entries(j.next_page_params).map(([k, v]) => [k, String(v)])).toString();
      }
    }));
    const big = ev.filter((e) => e.dir === 'in' && e.t >= now - 86400).sort((a, b) => b.usd - a.usd).slice(0, 3);
    return { ...tbBridgeDays(ev, now), big, partial, priced: TB_BRIDGED.every(([a]) => prices[a] > 0) };
  })();
  tbBridgeP.catch(() => { tbBridgeP = null; });
  return tbBridgeP;
}

// ---------- keeping the watch list active ----------
// When each watched wallet last traded on PulseX (last 30 days), read at most once an hour.
let whaleActBusy = false, whaleActAgain = false;
async function whaleActivity(force) {
  const addrs = whales.list.map((w) => w.addr);
  if (whaleActBusy) { if (force || !addrs.every((a) => a in whales.active)) whaleActAgain = true; return; }   // read again after this one
  if (!addrs.length || (!force && Date.now() - whales.activeAt < 3600e3 && addrs.every((a) => a in whales.active))) return;
  whaleActBusy = true;
  try {
    const since = Math.floor(Date.now() / 1000) - 30 * 86400, last = {};
    const got = await Promise.all(sgUrls().slice(0, 2).map((u) => tbSg(u, `{ s: swaps(first:1000, orderBy:timestamp, orderDirection:desc, where:{from_in:${JSON.stringify(addrs)}, timestamp_gte:${since}}) { from timestamp } }`)));
    if (got.some((d) => !d)) return;                                  // judge only on a full answer
    for (const d of got) for (const x of d.s || []) { const a = String(x.from).toLowerCase(); last[a] = Math.max(last[a] || 0, +x.timestamp); }
    for (const a of addrs) whales.active[a] = last[a] || 0;
    for (const a of Object.keys(whales.active)) if (!addrs.includes(a)) delete whales.active[a];
    whales.activeAt = Date.now(); saveWhales();
  } finally {
    whaleActBusy = false;
    if (whaleActAgain) { whaleActAgain = false; setTimeout(() => whaleActivity(true), 0); }
    setTimeout(renderWhales, 0);                       // always redraw, also after an early return above
  }
}
// Auto-follow: once a day, swap yesterday's automatic picks for the 5 biggest real-wallet buyers and sellers of the
// last 24 hours. Wallets added by hand or pinned (kept) are never touched. (pure part: tbAutoPicks, tested)
function tbAutoPicks(buys, sells, n = 5) {
  const all = [...buys.map((t) => ({ ...t, side: 'buy' })), ...sells.map((t) => ({ ...t, side: 'sell' }))].sort((a, b) => b.usd - a.usd), out = [];
  for (const t of all) if (t.who && !out.some((x) => x.who === t.who)) { out.push(t); if (out.length >= n) break; }
  return out;
}
function tbAutoMerge(list, picks, now = Date.now(), cap = 25) {
  const keep = list.filter((w) => !w.auto || picks.some((p) => p.who === w.addr));
  for (const p of picks) {
    if (keep.some((w) => w.addr === p.who) || keep.length >= cap) continue;
    keep.push({ addr: p.who, label: `Auto · ${p.side === 'sell' ? 'sold' : 'bought'} ${p.sym}`, addedAt: now, lastBlock: 0, auto: true });
  }
  return keep;
}
let tbAutoBusy = false;
async function tbAutoFollow() {
  const today = new Date().toISOString().slice(0, 10);
  if (!whales.auto || whales.autoDay === today || tbAutoBusy) return;
  tbAutoBusy = true;
  try {
    const [b, s2] = await Promise.all([tbTop(0, 5, 'buy'), tbTop(0, 5, 'sell')]);
    if (!b.real.length && !s2.real.length) return;
    whales.list = tbAutoMerge(whales.list, tbAutoPicks(b.real, s2.real));
    whales.autoDay = today; saveWhales();
    pollWatched(true); whaleActivity(true);
  } catch (_) { /* try again next time Whale watch opens */ } finally { tbAutoBusy = false; setTimeout(renderWhales, 0); }
}

// ---------- state + actions ----------
const tb = { tab: 'buy', day: 0, top: {}, err: '', loading: false, run: 0, showBots: false, week: null, weekErr: '', weekLoading: false, hold: null, holdLoading: false, bridge: null, bridgeLoading: false };
async function tbRefresh(force) {
  const tab = tb.tab, day = tb.day, run = ++tb.run;
  if (tab === 'streak' || tab === 'gp') {
    if (force) tbWeekP = null;
    tb.weekLoading = true; tb.weekErr = ''; renderWhales();
    try { tb.week = await tbWeekChecked(); } catch (_) { tb.weekErr = 'Couldn’t reach the PulseX data service: try again in a minute.'; }
    tb.weekLoading = false; renderWhales(); return;
  }
  const key = `${day}|${tab}`;
  if (force) { delete tbCache[day]; delete tbFlows[day]; }
  tb.loading = true; tb.err = ''; renderWhales();
  let res = null, err = '';
  try { res = tab === 'flow' ? { ...await tbFlowDay(day), day } : await tbTop(day, 5, tab); } catch (_) { err = 'Couldn’t reach the PulseX data service: try again in a minute.'; }
  if (run !== tb.run) return;
  if (res) tb.top[key] = res;
  tb.err = err; tb.loading = false; renderWhales();
}
// Streaks and Grand Prix with the bot check on the leaders (their biggest buy of the week).
// The first `need` wallets that don't look like bots, in order. The first 12 streaks of 1 Jan 2027 were all bots, so the page said nobody bought on 3 days
// while a wallet had put $10,000 into PLSX on five of them. A wallet found to be a bot once isn't asked about again.
async function tbWeekPick(rows, need, check, max = 60) {
  const real = [], bots = new Set();
  for (let i = 0; i < Math.min(rows.length, max) && real.length < need; i += 8)
    for (const r of await Promise.all(rows.slice(i, Math.min(i + 8, max)).filter((r) => !bots.has(r.who)).map(check))) { if (r.w?.bot) bots.add(r.who); else real.push(r); }
  return { real: real.slice(0, need), bots: bots.size };
}
// Each real row counted again from the transactions themselves (its 30 biggest buys): a route through PLSX to HEX is no buy of PLSX. One that can't be
// read in full keeps PulseX's figures. → the row, or null when it had none. (trades: [{ day, tx, usd, ... }] of this row)
function tbWeekExact(r, trades, got, plsAt) {
  const { buys, unread } = tbScoreBuys(trades, got, plsAt), day = new Map(trades.map((t) => [t.tx, t.day])), mine = r.token ? buys.filter((b) => b.token === r.token) : buys;
  if (unread) return r; if (!mine.length) return null;
  const toks = new Map(); for (const b of mine) toks.set(b.sym, (toks.get(b.sym) || 0) + b.usd);
  return { ...r, usd: mine.reduce((u, b) => u + b.usd, 0), n: mine.length, last: Math.max(...mine.map((b) => b.t)), days: new Set(mine.map((b) => day.get(b.tx))).size, toks: [...toks].sort((a, b) => b[1] - a[1]).map(([x]) => x).slice(0, 3) };
}
async function tbWeekChecked() {
  const days = await tbWeek(), dayOf = (t) => days.find((d) => d.trades.includes(t))?.day ?? 0;
  const check = async (r) => ({ ...r, w: await tbWallet(r.who, r.best, r.bestDay ?? dayOf(r.best)).catch(() => null) });
  const all = new Map(); for (const d of days) for (const t of d.trades) if (t.side === 'buy' && t.who) { if (!all.has(t.who)) all.set(t.who, []); all.get(t.who).push({ ...t, day: String(d.day) }); }
  const exact = async (list) => (await Promise.all(list.map(async (r) => {
    const trades = all.get(r.who).filter((t) => !r.token || t.token === r.token); if (trades.length > 30) return r;
    await plsPricesFor(trades.map((t) => t.t)).catch(() => {});
    return tbWeekExact(r, trades, await chainDecode(r.who, trades.map((t) => t.tx), true).catch(() => []), plsHourAt);
  }))).filter(Boolean);
  const st = await tbWeekPick(tbStreaks(days), 12, check), gp = await tbWeekPick(tbGrandPrix(days), 12, check), big = (a, b) => b.usd - a.usd;
  return { streaks: (await exact(st.real)).filter((r) => r.days >= 3).sort((a, b) => b.days - a.days || big(a, b)), gp: (await exact(gp.real)).sort(big), bots: st.bots,
    missing: [...new Set(days.flatMap((d) => d.missing || []))].filter((m) => !/exchanges/.test(m)) };   // the week is PulseX's, and its notes say so
}
function tbLoadSide() {
  if (!tb.hold && !tb.holdLoading) { tb.holdLoading = true; tbHolderMoves().then((r) => { tb.hold = r; }).catch(() => { tb.hold = { err: true }; }).finally(() => { tb.holdLoading = false; renderWhales(); }); }
  if (!tb.bridge && !tb.bridgeLoading) { tb.bridgeLoading = true; tbBridge().then((r) => { tb.bridge = r; }).catch(() => { tb.bridge = { err: true }; }).finally(() => { tb.bridgeLoading = false; renderWhales(); }); }
}
function tbWatchList(list, label) {
  let n = 0;
  for (const r of list) if (r.who && !whales.list.some((w) => w.addr === r.who) && whales.list.length < 25) { whales.list.push({ addr: r.who, label: label(r), addedAt: Date.now(), lastBlock: 0 }); n++; }
  saveWhales(); renderWhales(); pollWatched(true);
  showToast(n ? `Watching ${n} wallet${n === 1 ? '' : 's'}: you’ll get alerts when they trade core tokens` : 'Already watching these (or the list of 25 is full)');
}
function tbAction(act, a) {
  if (act === 'tb-share') { tbShare(); return true; }
  const cur = tb.top[`${tb.day}|${tb.tab}`];
  if (act === 'tb-tab') { tb.tab = a; tb.showBots = false; if (((a === 'streak' || a === 'gp') && !tb.week) || (a !== 'streak' && a !== 'gp' && !tb.top[`${tb.day}|${a}`])) tbRefresh(false); else renderWhales(); }
  else if (act === 'tb-refresh') tbRefresh(true);
  else if (act === 'tb-bots') { tb.showBots = !tb.showBots; renderWhales(); }
  else if (act === 'tb-watch') { const r = [...(cur?.real || []), ...(tb.week?.streaks || []), ...(tb.week?.gp || [])].find((x) => x.who === a); watchWallet(a, r ? (r.side === 'sell' ? `Top seller · ${r.sym}` : r.sym ? `Top buyer · ${r.sym}` : 'Grand Prix whale') : ''); }
  else if (act === 'tb-watch-all') {
    if (tb.tab === 'streak') tbWatchList((tb.week?.streaks || []).filter((r) => !r.w?.bot), (r) => `Streak · ${r.sym}`);
    else if (tb.tab === 'gp') tbWatchList((tb.week?.gp || []).filter((r) => !r.w?.bot).slice(0, 5), () => 'Grand Prix whale');
    else tbWatchList(cur?.real || [], (r) => `${r.side === 'sell' ? 'Top seller' : 'Top buyer'} · ${r.sym}`);
  }
  else if (act === 'tb-score') tbOpenScore(a);
  else if (act === 'tb-side-refresh') { tbHoldP = null; tbBridgeP = null; tb.hold = null; tb.bridge = null; tbLoadSide(); renderWhales(); }
}
function tbChange(e) {
  if (e.target.getAttribute?.('data-tb') !== 'day') return false;
  tb.day = Number(e.target.value) || 0; tb.showBots = false;
  if (!tb.top[`${tb.day}|${tb.tab}`]) tbRefresh(false); else renderWhales();
  return true;
}

// ---------- display ----------
const tbAgo = (t) => { const s = Date.now() / 1000 - t; return s < 3600 ? `${Math.max(1, Math.round(s / 60))}m ago` : s < 86400 ? `${Math.round(s / 3600)}h ago` : new Date(t * 1000).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' }); };
const tbAddr = (a) => `<a href="https://scan.pulsechain.com/address/${a}" target="_blank" rel="noopener noreferrer">${shortAddr(a)}↗</a>`;
const tbPct = (v) => (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(v !== 0 && Math.abs(v) < 0.1 ? 1 : 0) + '%';
function tbFreshHtml(f) {
  if (!f) return '';
  const age = f.days < 1 ? `${Math.max(1, Math.round(f.days * 24))}h` : `${Math.round(f.days)} day${Math.round(f.days) === 1 ? '' : 's'}`;
  return `<div class="tb-fresh">Fresh wallet: first used ${age} ago${f.bridged ? ` · ${f.bridged.sym} bridged in from Ethereum` : f.funder ? ` · funded by ${tbAddr(f.funder)}` : ''}</div>`;
}
function tbWhy(t, bot) {
  if (bot) return `<div class="tb-why">Bot-like: ${t.w.bot}</div>`;
  if (!t.w) return '<div class="tb-why">Wallet check unavailable</div>';
  const back = t.side === 'sell' ? (t.w.flipMins != null ? ` · bought back after ${t.w.flipMins < 120 ? Math.round(t.w.flipMins) + ' min' : Math.round(t.w.flipMins / 60) + 'h'}` : ' · no PulseX buy-back seen since')
    : (t.w.flipMins != null ? ` · sold again after ${t.w.flipMins < 120 ? Math.round(t.w.flipMins) + ' min' : Math.round(t.w.flipMins / 60) + 'h'}` : ' · no PulseX sale seen since');
  return `<div class="tb-why">No signs of a bot: ${t.w.trades} trade${t.w.trades === 1 ? '' : 's'} that day · ${t.w.lifetime ? t.w.lifetime.toLocaleString('en-GB') + ' transactions ever' : 'total transactions not known'}${back}</div>${tbFreshHtml(t.w.fresh)}`;
}
function tbBtns(who, bot, watched) {
  return `<div class="tb-btns"><button data-wh="tb-score" data-addr="${who}" class="wf-watch" title="How this wallet's buys have done in the last 30 days">Past buys</button>${bot ? '' : watched.has(who) ? '<span class="tb-on">watching</span>' : `<button data-wh="tb-watch" data-addr="${who}" class="wf-watch">+ watch</button>`}</div>`;
}
function tbTradeRow(t, i, bot, watched) {
  return `<div class="tb-row${bot ? ' bot' : ''} ${t.side}">
    <span class="tb-rank">${bot ? 'Bot' : '#' + (i + 1)}</span>
    <div class="tb-main"><b class="tb-usd">${wfUsd(t.usd)}</b> <span class="tb-tok">${t.side === 'sell' ? 'of' : 'of'} ${t.sym}${t.side === 'sell' ? ' sold' : ''}</span>
      <div class="tb-sub">${tbAddr(t.who)} · <a href="https://scan.pulsechain.com/tx/${t.tx}" target="_blank" rel="noopener noreferrer">${tbAgo(t.t)}</a>${t.exact ? '' : ' · PulseX part only'}${t.legs > 1 ? ` · ${t.legs} pools` : ''}${(t.dex || []).some((x) => !/^pulsex/.test(x)) ? ' · ' + t.dex.filter((x) => !/^pulsex/.test(x)).join(', ') : ''}</div>
      ${tbWhy(t, bot)}</div>
    ${tbBtns(t.who, bot, watched)}
  </div>`;
}
function tbTopHtml(r, side, watched) {
  const word = side === 'sell' ? 'sells' : 'buys';
  return `${r.missing?.length ? `<div class="wf-note warn">⚠ ${tbList(r.missing)} didn't answer, so some ${word} may be missing. <button data-wh="tb-refresh" class="underline">Try again</button></div>` : ''}
    ${r.real.map((t, i) => tbTradeRow(t, i, false, watched)).join('') || `<div class="wf-note">No ${word} by real wallets found for this day.</div>`}
    ${r.real.some((t) => !watched.has(t.who)) ? `<button data-wh="tb-watch-all" class="wf-more">+ Watch all of these wallets (alerts when they trade)</button>` : ''}
    ${r.bots.length ? `<button data-wh="tb-bots" class="wf-more">${tb.showBots ? 'Hide' : 'Show'} ${r.bots.length} bigger ${side === 'sell' ? 'sell' : 'buy'}${r.bots.length === 1 ? '' : 's'} by bot-like wallets</button>${tb.showBots ? r.bots.map((t) => tbTradeRow(t, 0, true, watched)).join('') : ''}` : ''}
    <div class="wf-note">${side === 'sell' ? 'Sales for' : 'Buys paid with'} PLS or stablecoins in every PulseX pool${r.other ? ` and the ${r.other} busiest pools on other exchanges` : tb.day ? ' (other exchanges only for the last 24 hours)' : ''}${r.real.some((t) => t.saved) ? ', and the ones the daily report found elsewhere' : ''}. The biggest are measured from what actually left and arrived in the wallet (the explorer's record), so split trades count once, at full size. Trades a service made for somebody else's wallet are left out. Bot-like = traded 25+ times that day, 20,000+ transactions ever, or ${side === 'sell' ? 'bought back' : 'sold again'} within 30 minutes.</div>`;
}
function tbFlowHtml(d) {
  const top = d.rows.filter((r) => r.net > 0).slice(0, 5), out = d.rows.filter((r) => r.net < 0).slice(-5).reverse(), max = Math.max(1, ...top.map((r) => r.net), ...out.map((r) => -r.net));
  const bar = (r) => `<div class="tb-flow"><span class="tb-fsym">${r.sym}</span><span class="tb-fbar"><i class="${r.net >= 0 ? 'in' : 'out'}" style="width:${Math.max(3, (100 * Math.abs(r.net)) / max).toFixed(0)}%"></i></span><b class="${r.net >= 0 ? 'up' : 'down'}">${r.net >= 0 ? '+' : '−'}${wfUsd(Math.abs(r.net))}</b></div>`;
  return `<div class="tb-sec">Money flowing in</div>${top.map(bar).join('') || '<div class="wf-note">No token had $1,000 more bought than sold.</div>'}
    <div class="tb-sec">Money flowing out</div>${out.map(bar).join('') || '<div class="wf-note">No token had $1,000 more sold than bought.</div>'}
    <div class="wf-note">${tbFlowNote(d.pools)}</div>`;
}
// What the money-flow figures are, in one place (the daily report's tab uses it too).
const tbFlowNote = (pools) => `Buys minus sells per token. Every trade counts, whatever its size, in the ${pools ? `${pools} ` : ''}PulseX pools that hold $1,000 or more of PLS, a dollar coin or another well-known coin. Adding or taking out liquidity isn't counted. Trades on the other exchanges aren't in it. Shows where money moved, not where it will go.`;
function tbWeekHtml(watched) {
  const w = tb.week;
  if (tb.weekLoading || !w) return tb.weekErr ? `<div class="wf-note warn">${tb.weekErr} <button data-wh="tb-refresh" class="underline">Try again</button></div>` : '<div class="wf-note">Reading every buy of the last 7 days and checking the wallets… (a minute or two the first time)</div>';
  const warn = w.missing.length ? `<div class="wf-note warn">⚠ ${tbList(w.missing)} didn't answer for some days, so totals may be low. <button data-wh="tb-refresh" class="underline">Try again</button></div>` : '';
  if (tb.tab === 'streak') {
    const rows = w.streaks;
    return warn + (rows.map((r, i) => `<div class="tb-row"><span class="tb-rank">${r.days}d</span>
      <div class="tb-main"><b class="tb-tok">${r.sym}</b> bought on <b>${r.days} different days</b> · ${wfUsd(r.usd)} in ${r.n} buys
        <div class="tb-sub">${tbAddr(r.who)} · last buy ${tbAgo(r.last)}</div>${tbWhy({ ...r, side: 'buy' }, false)}</div>${tbBtns(r.who, false, watched)}</div>`).join('') || '<div class="wf-note">No real wallet bought the same token on 3+ days this week.</div>')
      + (rows.some((r) => !watched.has(r.who)) ? '<button data-wh="tb-watch-all" class="wf-more">+ Watch all of these wallets</button>' : '')
      + `<div class="wf-note">Wallets that bought the same token through PulseX on 3 or more of the last 7 days (today so far + 6 full days, UTC), buys of about $250+. Buying often doesn't mean buying well: look at Past buys. ${w.bots ? `${w.bots} bot-like wallet${w.streaks.length - rows.length === 1 ? '' : 's'} left out.` : ''}</div>`;
  }
  const rows = w.gp.slice(0, 10);
  const pod = rows.slice(0, 3), medal = ['1st', '2nd', '3rd'];
  return warn + (pod.length ? `<div class="tb-podium">${[1, 0, 2].filter((i) => pod[i]).map((i) => `<div class="p${i + 1}"><span>${medal[i]}</span><b>${wfUsd(pod[i].usd)}</b><em>${shortAddr(pod[i].who)}</em><small>${pod[i].toks.join(' · ')}</small></div>`).join('')}</div>` : '')
    + rows.map((r, i) => `<div class="tb-row"><span class="tb-rank">P${i + 1}</span>
      <div class="tb-main"><b class="tb-usd">${wfUsd(r.usd)}</b> <span class="tb-tok">bought in ${r.n} buy${r.n === 1 ? '' : 's'}</span>
        <div class="tb-sub">${tbAddr(r.who)} · mostly ${r.toks.join(', ')}</div>${tbWhy({ ...r, side: 'buy' }, false)}</div>${tbBtns(r.who, false, watched)}</div>`).join('')
    + (rows.length ? '' : '<div class="wf-note">No buys found this week.</div>')
    + (rows.slice(0, 5).some((r) => !watched.has(r.who)) ? '<button data-wh="tb-watch-all" class="wf-more">+ Watch the top 5</button>' : '')
    + `<div class="wf-note">This week's grid: real wallets ranked by everything they bought through PulseX over the last 7 days (today so far + 6 full days, UTC), buys of about $250+. Bot-like wallets are left out.</div>`;
}
function tbHoldHtml(watched) {
  const h = tb.hold;
  const body = !h || tb.holdLoading ? '<div class="wf-note">Checking the top 10 holders of each token in your list…</div>'
    : h.err ? '<div class="wf-note warn">Couldn’t load holder data. <button data-wh="tb-side-refresh" class="underline">Try again</button></div>'
    : (h.moves.map((m) => `<div class="tb-row sell"><span class="tb-rank">#${m.rank}</span>
        <div class="tb-main"><b class="down">sold ${tbPct(m.pct).replace('+', '')}</b> <span class="tb-tok">of their ${m.sym}</span> · ${wfUsd(m.usd)}
          <div class="tb-sub">${tbAddr(m.who)} · #${m.rank} ${m.sym} holder · <a href="https://scan.pulsechain.com/tx/${m.tx}" target="_blank" rel="noopener noreferrer">${tbAgo(m.t)}</a></div></div>${tbBtns(m.who, false, watched)}</div>`).join('')
      || '<div class="wf-note">None of the top 10 holders sold 1% or more of their bag through PulseX in the last 24 hours.</div>')
      + `<div class="wf-note">Top 10 holders (people, not contracts) of the ${h.toks} tokens in your list. Sales through PulseX in the last 24 hours of 1%+ of their bag or $1,000+. Moves to other wallets or exchanges aren't counted.${h.lost?.length ? ` The holders of ${h.lost.join(', ')} couldn't be read.` : ''}</div>`;
  return `<div class="tb-box"><div class="tb-head"><b>Big holders selling</b><button data-wh="tb-side-refresh" class="text-[10px] text-slate-400 underline">refresh</button></div>${body}</div>`;
}
function tbBridgeHtml() {
  const b = tb.bridge;
  if (!b || tb.bridgeLoading) return '<div class="tb-box"><div class="tb-head"><b>New money in</b></div><div class="wf-note">Reading the Ethereum bridge…</div></div>';
  if (b.err) return '<div class="tb-box"><div class="tb-head"><b>New money in</b></div><div class="wf-note warn">Couldn’t read the bridge. <button data-wh="tb-side-refresh" class="underline">Try again</button></div></div>';
  const max = Math.max(1, ...b.days.map((d) => Math.max(d.in, d.out)));
  return `<div class="tb-box"><div class="tb-head"><b>New money in</b><span class="${b.net >= 0 ? 'up' : 'down'} tb-net">${b.net >= 0 ? '+' : '−'}${wfUsd(Math.abs(b.net))} net · 24h</span></div>
    <div class="tb-sub" style="margin:4px 0 8px">Bridged in from Ethereum <b class="up">${wfUsd(b.last.in)}</b> · bridged back out <b class="down">${wfUsd(b.last.out)}</b></div>
    <div class="tb-bridge">${b.days.map((d) => `<div title="${new Date(d.date * 1000).toLocaleDateString('en-GB')}: in ${wfUsd(d.in)}, out ${wfUsd(d.out)}"><i class="in" style="height:${((48 * d.in) / max).toFixed(0)}px"></i><i class="out" style="height:${((48 * d.out) / max).toFixed(0)}px"></i><span>${new Date(d.date * 1000).toLocaleDateString('en-GB', { weekday: 'narrow' })}</span></div>`).join('')}</div>
    ${b.byToken.length ? `<div class="tb-sub">${b.byToken.slice(0, 6).map((r) => `${r.sym} <span class="up">+${wfUsd(r.in)}</span>/<span class="down">−${wfUsd(r.out)}</span>`).join(' · ')}</div>` : ''}
    ${b.big.length ? `<div class="tb-sub" style="margin-top:4px">Biggest arrivals: ${b.big.map((e) => `${wfUsd(e.usd)} ${e.sym} → ${tbAddr(e.who)}`).join(' · ')}</div>` : ''}
    <div class="wf-note">Stablecoins, WETH and eHEX arriving through PulseChain's official bridge from Ethereum (minted here) and leaving (burned to go back), last 7 days (UTC). New money arriving is a mood gauge for the whole chain, not a signal.${b.partial ? ' Some pages didn’t load, so totals may be low.' : ''}${b.priced ? '' : ' Some prices were unavailable.'}</div></div>`;
}
// The board as a short post (fits X's 280): amounts and tokens only, never a wallet. rows: [{ usd, sym }], biggest first.
function tbPost(rows, tab, when, site) {
  const top = (rows || []).filter((x) => x.usd > 0).slice(0, 3); if (!top.length) return '';
  const head = tab === 'flow' ? 'Where money flowed on PulseChain' : `Biggest PulseChain ${tab === 'sell' ? 'sells' : 'buys'}`;
  return `${head}, ${when}:\n\n${top.map((x, i) => `${i + 1}. ${tab === 'flow' ? `${String(x.sym).slice(0, 16)} +${wfUsd(x.usd)}` : `${wfUsd(x.usd)} of ${String(x.sym).slice(0, 16)}`}`).join('\n')}\n\nPublic on-chain data. Not advice.\n${site}`;
}
// The same rows as a square picture for a post. Amounts and tokens only, never a wallet.
function tbPicture(rows, tab, when, short) {
  const flow = tab === 'flow', list = flow ? [...rows.filter((x) => x.usd > 0).slice(0, 3), ...rows.filter((x) => x.usd < 0).slice(-3)] : rows.slice(0, 5);
  const c = document.createElement('canvas'), g = c.getContext('2d'), F = CARD_F, up = '#1fe08f', down = '#ff4d5e'; c.width = c.height = 1080;
  const put = (t, x, y, size, col, bold, w, right) => { g.font = `${bold ? 'bold ' : ''}${size}px ${F}`; g.fillStyle = col; g.textAlign = right ? 'right' : 'left'; g.textBaseline = 'alphabetic'; g.fillText(t, x, y, w); };
  cardBase(g, 1080, 1080); cardLogo(g, 60, 88); put('WHALE WATCH', 1020, 88, 28, '#a9aeb9', true, 400, true);
  put(flow ? 'Where the money moved' : tab === 'sell' ? 'Biggest sells on PulseChain' : 'Biggest buys on PulseChain', 60, 184, 62, '#ffffff', true, 960);
  put(when.charAt(0).toUpperCase() + when.slice(1), 60, 238, 32, '#a9aeb9', false, 960);
  const h = flow ? 104 : 124, max = Math.max(1, ...list.map((x) => Math.abs(x.usd)));
  list.forEach((x, i) => {
    const y = 282 + i * h, col = (flow ? x.usd > 0 : tab !== 'sell') ? up : down, usd = `${flow ? (x.usd > 0 ? '+' : '−') : ''}${wfUsd(Math.abs(x.usd))}`;
    g.fillStyle = '#17181d'; g.fillRect(60, y, 960, h - 14);
    g.fillStyle = col; g.globalAlpha = 0.2; g.fillRect(60, y, Math.max(20, 960 * Math.abs(x.usd) / max), h - 14); g.globalAlpha = 1;
    const m = y + (h - 14) / 2 + 16;
    if (!flow) put(String(i + 1), 90, m, 40, '#a9aeb9', true, 80);
    put(String(x.sym).slice(0, 16), flow ? 90 : 190, m, 48, '#ffffff', true, 430); put(usd, 990, m, 50, col, true, 330, true);
  });
  put(flow ? 'Buys minus sells per token: every trade in PulseX’s bigger pools.' : 'Wallets that look like bots are left out.', 60, 952, 27, '#a9aeb9', false, 960);
  put(short ? 'Some exchanges didn’t answer, so trades may be missing. Not financial advice.' : 'Public on-chain data. What happened, not what comes next. Not financial advice.', 60, 990, 27, '#a9aeb9', false, 960);
  put(`See it free at ${psSite()}`, 60, 1042, 36, '#19e6ff', true, 960);
  return c;
}
async function tbSharePost(rows, tab, when, short) {
  const text = tbPost(rows, tab, when, `${psSite()}/whales/#whales${tab === 'buy' ? '' : '-' + tab}`); if (!rows.length || tbSharePost.busy) return;
  tbSharePost.busy = true;
  try {
    await cardFonts(); const blob = await new Promise((r) => tbPicture(rows, tab, when, short).toBlob(r, 'image/png')); if (!blob) throw Error('no picture');
    const name = `garage369-whales-${tab}.png`;
    if (window.File && navigator.canShare && navigator.share) {
      const files = [new File([blob], name, { type: 'image/png' })], data = (text ? [{ files, text }, { files }] : [{ files }]).find((d) => navigator.canShare(d));
      if (data) { try { await navigator.share(data); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    }
    let copied = false; if (text) try { await navigator.clipboard.writeText(text); copied = true; } catch (_) {}
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    showToast(copied ? 'Picture saved and the words copied: paste them into your post' : 'Picture saved');
  } catch (_) { showToast('The picture could not be made. A screenshot works too.'); } finally { tbSharePost.busy = false; }
}
function tbShare() {
  const r = tb.top[`${tb.day}|${tb.tab}`], when = tb.day === 0 ? 'last 24 hours' : tb.day === 1 ? 'yesterday (UTC)' : new Date(tbWindow(tb.day)[0] * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  if (r) tbSharePost(tb.tab === 'flow' ? r.rows.map((x) => ({ sym: x.sym, usd: x.net })) : r.real, tb.tab, when, !!r.missing?.length);
}
function tbHtml(main) {
  if (main && (tb.tab === 'streak' || tb.tab === 'gp')) tb.tab = 'buy';
  const isWeek = tb.tab === 'streak' || tb.tab === 'gp', key = `${tb.day}|${tb.tab}`, r = tb.top[key];
  if (!isWeek && !r && !tb.loading && !tb.err) setTimeout(() => tbRefresh(false), 0);
  if (isWeek && !tb.week && !tb.weekLoading && !tb.weekErr) setTimeout(() => tbRefresh(false), 0);
  if (!main && (r || tb.tab !== 'buy')) { tbLoadSide(); if (whales.auto && whales.autoDay !== new Date().toISOString().slice(0, 10)) setTimeout(tbAutoFollow, 0); }
  const watched = new Set(whales.list.map((w) => w.addr));
  const days = Array.from({ length: TB_DAYS }, (_, i) => [i, i === 0 ? 'last 24 hours' : i === 1 ? 'yesterday' : new Date(tbWindow(i)[0] * 1000).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })]);
  const sel = isWeek ? '<span class="tb-sub">last 7 days</span>' : `<select data-tb="day" class="bg-black/60 border border-white/10 rounded-md px-1.5 py-1 text-[11px] text-white font-bold">${days.map(([v, t]) => `<option value="${v}" ${v === tb.day ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const tabs = [['buy', 'Top buys'], ['sell', 'Top sells'], ['flow', 'Money flow'], ['streak', 'Streaks'], ['gp', 'Grand Prix']].slice(0, main ? 3 : 5);
  const body = isWeek ? tbWeekHtml(watched)
    : tb.loading ? `<div class="wf-note">${tb.tab === 'flow' ? 'Reading what PulseX’s pools gained and lost… This takes about 20 seconds.' : 'Reading every trade on PulseX and the busiest other DEX pools, then checking the wallets… This can take up to a minute.'}</div>`
    : tb.err ? `<div class="wf-note warn">${tb.err} <button data-wh="tb-refresh" class="underline">Try again</button></div>`
    : !r ? '' : tb.tab === 'flow' ? tbFlowHtml(r) : tbTopHtml(r, tb.tab, watched);
  return `<div class="tb-box">
    <div class="tb-head"><b>${ico('whale')} Whale board</b><label>${sel}</label></div>
    <div class="tb-tabs">${tabs.map(([k, t]) => `<button data-wh="tb-tab" data-addr="${k}" class="${tb.tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    ${body}
    ${r && !isWeek && !tb.loading && !tb.err ? '<button data-wh="tb-share" class="wf-more">Share as a picture</button>' : ''}
    <div class="wf-note">Public on-chain data; wallets are anonymous. Not advice.</div>
  </div>${main ? '' : `
  ${tbHoldHtml(watched)}
  ${tbBridgeHtml()}`}`;
}

// In words, for buys that may not have been sold yet. Under 5 buys says nothing about a wallet. (pure)
const tbVerdict = (s) => (s.n < 5 ? 'Too few buys to judge' : s.ret > 0.02 && s.up / s.n >= 0.5 ? 'Mostly up' : s.ret < -0.02 && s.up / s.n < 0.5 ? 'Mostly down' : 'Mixed');
// "Would copying it have worked?" is answered by the Backtest Machine's own page (js/08n): it opens with this wallet filled in, and nothing of the last one.
function tbCopyTest(addr) {
  if (cwlSt.addr !== addr) { cwlSt.job++; Object.assign(cwlSt, { addr, R: null, r: null, msg: '', err: '', busy: false }); }
  openBacktestMachine('wait'); tmtOpen({ cw: cwlSt });
}
// Scorecard sheet: open from any wallet row.
async function tbOpenScore(addr) {
  document.getElementById('tb-sheet')?.remove();
  const sheet = document.createElement('div'); sheet.id = 'tb-sheet'; sheet.className = 'rv-sheet';
  sheet.innerHTML = `<div class="tb-score"><div class="tb-head"><b>Whale scorecard</b><button type="button" data-x class="how-x" aria-label="Close">✕</button></div>
    <div class="tb-sub">${tbAddr(addr)}</div><div class="tb-sbody"><div class="wf-note">Reading this wallet's last 30 days of trades…</div></div></div>`;
  document.body.append(sheet);
  const esc = (e) => { if (e.key === 'Escape') close(); }, close = () => { sheet.remove(); document.removeEventListener('keydown', esc); };
  document.addEventListener('keydown', esc);
  sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.closest('[data-x]')) close(); });
  const body = sheet.querySelector('.tb-sbody');
  let r = null;
  try { r = await tbScore(addr); } catch (_) {}
  if (!sheet.isConnected) return;
  if (!r) { body.innerHTML = '<div class="wf-note warn">Couldn’t load this wallet’s trades. Try again in a minute.</div>'; return; }
  const s = r.score;
  if (!s) { body.innerHTML = `<div class="wf-note">No priced buys through PulseX in the last 30 days (${r.trades} trades seen). Nothing to score yet.</div>`; return; }
  const verdict = tbVerdict(s);
  body.innerHTML = `<div class="tb-sbig"><b class="${s.ret >= 0 ? 'up' : 'down'}">${tbPct(s.ret)}</b><span>${verdict}</span></div>
    <div class="tb-sub"><b>${s.up} of ${s.n}</b> buy${s.n === 1 ? ' is' : 's are'} up at today's prices · ${wfUsd(s.spent)} spent on them in 30 days</div>
    <div class="tb-sub">Best: ${s.best.sym} ${tbPct(s.best.ret)} · Worst: ${s.worst.sym} ${tbPct(s.worst.ret)}</div>
    <div class="tb-slist">${s.rows.slice(0, 12).map((b) => `<div><span>${new Date(b.t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span><b>${b.sym}</b><span>${wfUsd(b.usd)}</span><b class="${b.ret >= 0 ? 'up' : 'down'}">${tbPct(b.ret)}</b></div>`).join('')}</div>
    <div class="wf-note">The wallet's biggest buys of the last 30 days, up to 25 that went through PulseX, paid with PLS or stablecoins: what it paid then (read from the blockchain) against the price now.${r.unread ? ` ${r.unread} more couldn't be read just now.` : ''} It doesn't know whether they've sold since, and ignores fees.${r.cut ? ` This wallet trades so much that only its trades since ${new Date(r.cut * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} could be read.` : ''} Past results only; no guide to the future and not advice.</div>
    <button type="button" class="wf-more tb-ct">Test copying this wallet<small>Pretend money, real past prices, costs included</small></button>
    ${whales.list.some((w) => w.addr === addr) ? '' : `<button type="button" class="rv-main tb-sw">+ Watch this wallet</button>`}`;
  body.querySelector('.tb-ct')?.addEventListener('click', () => { close(); tbCopyTest(addr); });
  body.querySelector('.tb-sw')?.addEventListener('click', () => { watchWallet(addr, 'Scored whale'); close(); });
}


if (typeof module !== 'undefined') module.exports = { tbAutoPicks, tbAutoMerge, tbPost, tbVerdict, tbScoreBuys, tbWeekPick, tbWeekExact };
