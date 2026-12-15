// =========================================================================
// 7j. WHALES — live big-money flow, a whale finder, and wallets you choose to watch
//     (all public on-chain data; wallets are anonymous unless you name them yourself)
// =========================================================================
const whaleFlow = { by: {}, running: false, at: 0 };
const isCoreToken = (a) => state.tokens.some(x => x.address.toLowerCase() === a) && isTradeTarget(a);
async function bigSwapsFor(tLow, sinceSec, minUsd, first, withFrom) {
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
const whales = (() => { try { const j = JSON.parse(localStorage.getItem(WHALE_KEY) || '{}'); return { list: Array.isArray(j.list) ? j.list : [], feed: Array.isArray(j.feed) ? j.feed : [], found: [], finding: false, foundAt: 0, err: '' }; } catch (_) { return { list: [], feed: [], found: [], finding: false, foundAt: 0, err: '' }; } })();
function saveWhales() { try { localStorage.setItem(WHALE_KEY, JSON.stringify({ list: whales.list, feed: whales.feed.slice(0, 120) })); } catch (_) {} }
const shortAddr = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
function watchWallet(addr, label) {
  addr = String(addr || '').trim().toLowerCase();
  if (!isAddr(addr)) { showToast('That isn’t a wallet address (0x… 42 characters)'); return; }
  if (whales.list.some(w => w.addr === addr)) { showToast('Already watching that wallet'); return; }
  if (whales.list.length >= 12) { showToast('You can watch up to 12 wallets — remove one first'); return; }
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
          if (!first && !quietFirst && t.usd >= 250) alerts.push([`🐋 ${w.label} ${mv.side === 'buy' ? 'bought' : 'sold'} ${mv.sym}`, `${formatCompactUsd(t.usd)} · ${formatCompactUnits(mv.amt)} ${mv.sym} · ${t.legs > 3 ? 'via aggregator' : 'swap'}`]);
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
    }).sort((a, b) => (a.botLike - b.botLike) || b.vol - a.vol).slice(0, 15);
    whales.found = rows; whales.foundAt = Date.now();
    if (!rows.length) whales.err = 'No big swaps found in the last 7 days (or the PulseX data service is busy — try again).';
  } catch (e) { whales.err = 'Couldn’t reach the PulseX data service — try again in a minute.'; }
  finally { whales.finding = false; renderWhales(); }
}

let whaleBound = false;
function renderWhales() {
  const el = $('whale-card');
  if (!el) return;
  if (!whaleBound) {
    whaleBound = true;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-wh]'); if (!b) return;
      const act = b.getAttribute('data-wh'), a = b.getAttribute('data-addr');
      if (act === 'find') findWhales();
      else if (act === 'watch') { const f = whales.found.find(x => x.addr === a); watchWallet(a, f ? `Whale #${whales.found.indexOf(f) + 1}` : ''); }
      else if (act === 'unwatch') unwatchWallet(a);
      else if (act === 'add') { watchWallet($('whale-addr-input')?.value, $('whale-label-input')?.value); }
      else if (act === 'refresh') { pollWatched(false); refreshWhaleFlow(true); }
    });
  }
  const flows = state.tokens.map(x => x.address.toLowerCase()).filter(isCoreToken).map(t => ({ sym: getTokenMeta(t).symbol, f: whaleFlow.by[t] })).filter(x => x.f);
  const flowHtml = flows.length ? `<div class="flex flex-wrap gap-1 mt-2">${flows.map(x => { const net = x.f.buyUsd - x.f.sellUsd; return `<span class="ps-stat">${x.sym} <b style="color:${net >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${net >= 0 ? '+' : '−'}${formatCompactUsd(Math.abs(net))}</b><span class="text-slate-500"> ${x.f.nBuy}↑${x.f.nSell}↓</span></span>`; }).join('')}</div>` : `<div class="text-[10.5px] text-slate-500 mt-2">${whaleFlow.running ? 'Reading big swaps…' : 'Loading…'}</div>`;
  const ago = (t) => { const s2 = Date.now() / 1000 - t; return s2 < 3600 ? `${Math.max(1, Math.round(s2 / 60))}m` : s2 < 86400 ? `${Math.round(s2 / 3600)}h` : `${Math.round(s2 / 86400)}d`; };
  const watched = whales.list.length ? whales.list.map(w => {
    const last = whales.feed.find(f => f.addr === w.addr);
    return `<div class="flex items-center justify-between gap-2 py-1.5 border-b border-white/[0.05] text-[11px]">
      <div class="min-w-0"><b class="text-white">${w.label.replace(/</g, '')}</b> <a href="https://scan.pulsechain.com/address/${w.addr}" target="_blank" rel="noopener noreferrer" class="text-pulseCyan font-mono text-[10px]">${shortAddr(w.addr)}↗</a>
        <div class="text-[10px] text-slate-400 truncate">${last ? `${last.side === 'buy' ? '<span class="text-thrustGreen">bought</span>' : '<span class="text-dangerRed">sold</span>'} ${last.sym} · ${formatCompactUsd(last.usd)} · ${ago(last.time)} ago` : 'no core-token swaps in the last 24h'}</div></div>
      <button data-wh="unwatch" data-addr="${w.addr}" class="text-slate-500 text-[12px] px-1.5">✕</button></div>`;
  }).join('') : '<div class="text-[11px] text-slate-500 py-1">Not watching any wallets yet — use the whale finder below, or add one you trust.</div>';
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
    <div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('whale')} Whale Watch</h2><button data-wh="refresh" class="text-[10px] text-slate-400 underline decoration-dotted">refresh</button></div>
    <div class="mt-1.5 text-[10.5px] text-slate-400">Big-money flow, last 24h (net buys − sells, big swaps only):</div>
    ${flowHtml}
    <div class="mt-3 text-[10px] font-mono uppercase tracking-wider text-slate-500">Wallets you watch (${whales.list.length}/12)</div>
    ${watched}
    ${feed ? `<div class="mt-2 text-[10px] font-mono uppercase tracking-wider text-slate-500">Latest moves</div>${feed}` : ''}
    <div class="mt-3 p-2.5 rounded-xl bg-black/40 border border-white/[0.08]">
      <div class="flex items-center justify-between gap-2"><b class="text-[11px] text-white">${ico('search')} Whale finder</b><button data-wh="find" class="ps-cta" style="width:auto;margin-top:0;padding:7px 12px;font-size:11px">${whales.finding ? 'Searching…' : whales.found.length ? 'Search again' : 'Find top whales (7d)'}</button></div>
      <p class="text-[10px] text-slate-400 mt-1 leading-snug">Ranks the wallets that moved the most money through core-token pools in the last 7 days, from public on-chain swaps. Wallets are anonymous. “Bot-like” = buys and sells about equally (arbitrage), not worth copying.</p>
      ${whales.err ? `<div class="text-[10.5px] text-solarAmber mt-1">${whales.err}</div>` : ''}
      ${found}
    </div>
    <div class="mt-2 flex gap-1.5">
      <input id="whale-addr-input" class="flex-1 min-w-0 bg-black/50 border border-white/10 rounded-lg px-2 py-1.5 text-[11px] font-mono text-white placeholder-slate-500" placeholder="0x… wallet to watch" />
      <input id="whale-label-input" class="w-24 bg-black/50 border border-white/10 rounded-lg px-2 py-1.5 text-[11px] text-white placeholder-slate-500" placeholder="name" />
      <button data-wh="add" class="px-2.5 rounded-lg bg-white/[0.08] border border-white/10 text-slate-100 text-[11px] font-bold">Add</button>
    </div>`);
}
