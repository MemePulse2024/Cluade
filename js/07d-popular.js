// =========================================================================
// 7d. THE TOKENS LIST'S OTHER TABS: Busiest, Risers and Fallers across PulseChain (28 Dec, PUL-152; began as "Popular", 20 Dec).
//     From GeckoTerminal's 100 busiest PulseChain pools, one row per token: price, 24h change in the units the app is showing,
//     and plain warnings (thin pools, copies, risky code). Tap a row for its chart, or Test to backtest it straight away.
//     Busy or rising is not the same as good: the list says so.
// =========================================================================
// left out: wrapped PLS, the stablecoins bridged from Ethereum and bridged WETH (they're busy but aren't picks)
const POP_SKIP = new Set(['0xa1077a294dde1b09bb078844df40758a5d0f9a27', '0xefd766ccb38eaf1dfd701853bfce31359239f305', '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', '0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f', '0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c']);
const popular = { list: [], at: 0, loading: false, failed: false, tab: 'mine', pools: 0, full: false };
const MV_MIN_LIQ = 10000, MV_MIN_VOL = 2000, MV_PAGES = 5, MV_ROWS = 12;

// Pure (tested): GeckoTerminal pools → one entry per token, busiest first. now = ms.
// names: { address: { symbol, name } } when the source sent them, else the pool's own title is used.
function popularFromPools(pools, now = Date.now(), max = 60, names = {}) {
  const by = new Map();
  const side = (p, k) => String(p.relationships?.[k]?.data?.id || '').replace(/^pulsechain_/, '').toLowerCase(), seen = new Set();
  // both sides of a pool traded: HEX/PLSX counts for PLSX as well as for HEX
  for (const [p, base] of (pools || []).flatMap((p) => [[p, true], [p, false]])) {
    const a = p.attributes || {}, addr = side(p, base ? 'base_token' : 'quote_token'), key = `${p.id || ''}${base}`;
    if (!/^0x[0-9a-f]{40}$/.test(addr) || POP_SKIP.has(addr) || (p.id && seen.has(key))) continue; seen.add(key);
    // a pool against an unknown token says nothing about size or activity: both numbers can be made up (js/02c)
    if (!LIQ_KNOWN.has(side(p, base ? 'quote_token' : 'base_token'))) continue;
    const vol = Number(a.volume_usd?.h24) || 0, liq = Number(a.reserve_in_usd) || 0, made = Date.parse(a.pool_created_at || '') || 0;
    const sym = String(String(a.name || '').split('/')[base ? 0 : 1] || '').trim().split(/\s+/)[0];
    const o = by.get(addr) || { addr, sym, vol: 0, liq: 0, made: Infinity, ch: null, best: 0, px: 0, pxLiq: 0 };
    o.vol += vol; o.liq += liq; if (made) o.made = Math.min(o.made, made);
    const px = Number(a[base ? 'base_token_price_usd' : 'quote_token_price_usd']) || 0;
    if (px > 0 && liq > o.pxLiq) { o.pxLiq = liq; o.px = px; }
    if (base && liq > o.best) { o.best = liq; o.ch = Number(a.price_change_percentage?.h24); o.sym = sym || o.sym; }
    if (!o.sym) o.sym = sym;
    by.set(addr, o);
  }
  return [...by.values()].filter((o) => o.vol >= 1000).sort((a, b) => b.vol - a.vol).slice(0, max).map((o) => {
    const n = names[o.addr] || {}, tidy = (v) => (typeof cleanLabel === 'function' && v ? cleanLabel(v, 14).trim().replace(/^\?$/, '') : ''), own = tidy(n.symbol) || tidy(n.name);   // a symbol can be just an emoji
    return { addr: o.addr, sym: (typeof forkLabel === 'function' ? forkLabel(o.addr, '') : '') || own || o.sym.replace(/[^\w$.-]/g, '').slice(0, 12) || 'Token', name: n.name || '',
      vol: o.vol, liq: o.liq, px: o.px, made: o.made, ch: Number.isFinite(o.ch) ? o.ch : null, warn: o.liq < 20000 ? 'thin pools' : now - o.made < 7 * 864e5 ? 'new this week' : '' };
  });
}
// Pure (tested): the rows of one tab. pct(token) = its 24h change in the units on screen, or null.
function moverRows(list, tab, pct, max = MV_ROWS) {
  const all = list.map((t) => ({ ...t, pct: pct(t) }));
  if (tab === 'busy') return all.slice(0, max);
  const up = tab === 'up';
  return all.filter((t) => t.pct != null && t.liq >= MV_MIN_LIQ && t.vol >= MV_MIN_VOL && (up ? t.pct >= 0.05 : t.pct <= -0.05)).sort((a, b) => (up ? b.pct - a.pct : a.pct - b.pct)).slice(0, max);
}
async function loadPopular(prio = 4) {
  if (popular.loading || Date.now() - popular.at < (popular.full ? 10 : 1) * 60e3) return renderPopular();   // cut short: try again a minute later
  popular.loading = true; popular.failed = false; renderPopular();
  try {
    const had = popular.full, pools = [], names = {}; let full = false;                          // a token's trading is spread over several pools
    for (let n = 1; n <= MV_PAGES; n++) {
      const r = await geckoFetch(`https://api.geckoterminal.com/api/v2/networks/pulsechain/pools?page=${n}&sort=h24_volume_usd_desc&include=base_token,quote_token`, { prio, tries: 2 });
      if (!r || !r.ok) break;
      const j = await r.json(); pools.push(...(j.data || []));
      for (const t of j.included || []) if (t.attributes?.address) names[String(t.attributes.address).toLowerCase()] = { symbol: String(t.attributes.symbol || ''), name: String(t.attributes.name || '') };
      full = n === MV_PAGES || (j.data || []).length < 20;
      if (!had || full) { popular.list = popularFromPools(pools, Date.now(), 60, names); popular.pools = pools.length; popular.full = full; popular.at = Date.now(); renderPopular(); }   // something to read after the first answer; a full list is only replaced by a full one
    }
    if (!pools.length) popular.failed = true;
  } catch (_) { popular.failed = !popular.list.length; }
  popular.loading = false; renderPopular();
}
// A token already in the list uses the app's own price and change, so the two tabs never disagree.
const moverOwn = (addr) => state.tokens.find((x) => x.address.toLowerCase() === addr);
function moverPct(t) {
  const usd = state.usdPick;
  if (moverOwn(t.addr)) { const d = displayChange24h(t.addr, state.tradeCurrency, usd); if (d) return d.pct; }
  if (usd || t.ch == null) return t.ch;
  const q = getMarketData(state.tradeCurrency.toLowerCase()), p = quoteFresh(q) ? pairChange24h(t.ch, q.change24h) : null;
  return p == null ? t.ch : p;
}
function moverRowHtml(t) {
  const own = moverOwn(t.addr), usd = state.usdPick, sym = cleanLabel(own ? own.symbol : t.sym, 14);
  const px = (own && getLivePriceUsd(t.addr)) || t.px, q = usd ? 1 : getQuoteUsdPrice(state.tradeCurrency), shown = px > 0 && q > 0 ? formatPrice(px / q) : '--';
  const info = { address: t.addr, symbol: sym, name: t.name, liq: t.liq, born: t.made };
  info.twin = biggerTwin(info, popular.list.map((x) => ({ address: x.addr, symbol: x.sym, name: x.name, liq: x.liq })));
  const thin = t.liq >= MV_MIN_LIQ && t.liq < 20000 ? `<span class="ts-flag warn">Thin: ${formatCompactUsd(t.liq)} in its pools</span>` : '';
  return `<div class="mv-row"><button type="button" data-pop="${t.addr}" class="mv-open"><span class="wl-row">${tokenLogoHtml(t.addr, 32, sym)}
      <span><b>${sym}</b><small>${formatCompactUsd(t.vol)} traded</small></span>
      <span class="tabular"><b>${shown}</b><small class="${t.pct == null ? '' : t.pct >= 0 ? 'up' : 'dn'}">${t.pct == null ? '--' : `${t.pct >= 0 ? '+' : ''}${Math.abs(t.pct) >= 1000 ? Math.round(t.pct).toLocaleString('en-GB') : t.pct.toFixed(2)}%`}</small></span></span>
      <span class="ts-flags">${thin}${searchFlagsHtml(info, true)}</span></button>
    <button type="button" data-mv-test="${t.addr}" class="mv-test" aria-label="Backtest ${sym}">${ico('backtest')}<small>Test</small></button></div>`;
}
function renderPopular() {
  const el = $('movers-list'), tabs = $('token-tabs'); if (!el || !tabs) return;
  const tab = popular.tab, mine = tab === 'mine';
  tabs.querySelectorAll('[data-mv-tab]').forEach((b) => { const on = b.dataset.mvTab === tab; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $('watchlist-container')?.classList.toggle('hidden', !mine); el.classList.toggle('hidden', mine);
  if (mine) return;
  if (!popular.list.length) {
    setHTML(el, popular.failed ? '<p class="mv-note">The PulseChain list didn\'t load. <button type="button" data-mv-retry class="lg-link">Try again</button></p>'
      : `<p class="mv-note" role="status">Reading PulseChain's busiest pools…</p>${'<span class="skel mv-skel"></span>'.repeat(5)}`);
    return;
  }
  const rows = moverRows(popular.list, tab, moverPct), unit = state.usdPick ? 'dollars' : getQuoteDisplaySymbol(state.tradeCurrency);
  setHTML(el, `<div class="wl-head"><span>Token</span><span>Price in ${unit} · 24h</span></div>
    ${rows.map(moverRowHtml).join('') || `<p class="mv-note">Nothing in PulseChain's busiest pools is ${tab === 'up' ? 'up' : 'down'} against ${unit} today.</p>`}
    <p class="mv-note">From PulseChain's ${popular.pools} busiest pools${popular.loading && !popular.full ? ' so far: reading more…' : `, read ${liveAgo(popular.at)}`}.${tab === 'busy' ? '' : ` Tokens with under $10K in their pools are left out.`} Busy or rising isn't the same as safe.</p>`);
  moverChecks(rows);
}
// The same quick look at the code that search results get, a few at a time, for the rows on screen.
async function moverChecks(rows) {
  if (popular.checking) return;
  const todo = rows.map((r) => r.addr).filter((a) => !quickChecks[a] && !Object.values(REAL_TOKENS).some((x) => x.toLowerCase() === a));
  if (!todo.length) return;
  popular.checking = true;
  try { while (todo.length) await Promise.all(todo.splice(0, 3).map(quickCodeCheck)); } finally { popular.checking = false; }
  renderPopular();
}
function moverTab(tab) {
  popular.tab = tab; renderPopular();
  if (tab !== 'mine') loadPopular(0.4);                      // someone is waiting for it
}
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pop],[data-mv-tab],[data-mv-test],[data-mv-retry]'); if (!b) return;
    if (b.dataset.mvTab) return moverTab(b.dataset.mvTab);
    if (b.dataset.mvTest) return openBacktestFor(b.dataset.mvTest);
    if (b.hasAttribute('data-mv-retry')) return loadPopular(0.4);
    e.preventDefault(); tokenOpen(b.getAttribute('data-pop')); $('chart-card')?.scrollIntoView({ block: 'start' });   // its chart first, like every other token; adds it to the list if needed
  });
  window.addEventListener('load', () => {
    // read ahead only where the list can be seen, and after the first prices, so it never slows the start
    const seen = () => !document.hidden && !!$('token-tabs')?.offsetParent;
    setTimeout(() => { if (seen()) loadPopular(); }, 4000);
    setInterval(() => { if (seen() && popular.tab !== 'mine') loadPopular(); }, 60e3);
  });
}
if (typeof module !== 'undefined') module.exports = { popularFromPools, moverRows };
