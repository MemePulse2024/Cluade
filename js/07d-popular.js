// =========================================================================
// 7d. THE TOKENS LIST'S OTHER TABS: Busiest, Risers and Fallers across PulseChain (28 Dec, PUL-152; began as "Popular", 20 Dec).
//     Which tokens: PulseX's own records, a starter list and GeckoTerminal. Figures: each token's pools, from DexScreener. One row per
//     token: price, 24h change in the units the app is showing, and plain warnings (thin pools, copies, risky code). Tap a row for its chart, or Test to backtest it straight away.
//     Busy or rising is not the same as good: the list says so.
// =========================================================================
// left out: wrapped PLS, the stablecoins bridged from Ethereum and bridged WETH (they're busy but aren't picks)
const POP_SKIP = new Set(['0xa1077a294dde1b09bb078844df40758a5d0f9a27', '0xefd766ccb38eaf1dfd701853bfce31359239f305', '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', '0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f', '0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c']);
const popular = { list: [], at: 0, loading: false, failed: false, tab: 'mine', full: false };
const MV_MIN_LIQ = 10000, MV_MIN_VOL = 2000, MV_MIN_TRADES = 20, MV_ROWS = 12, MV_MAX = 60, MV_KEY = 'pulsesignal_movers', MV_KEEP = 3 * 36e5, MV_OLD = 15 * 60e3;
// Where to start looking: the tokens in PulseChain's 100 busiest pools on 28 Dec 2026 (without 0x). Only a head start: PulseX's own records and
// GeckoTerminal add whatever is busy today, and a token that has gone quiet drops off by itself. Refresh: node tools/busy-tokens.js
const MV_SEED = `c10a4ed9b4042222d69ff0b374eddd47ed90fc1f 2b591e99afe9f32eaa6214f7b7629768c40eeb39 6b175474e89094c44da98b954eedeac495271d0f 95b303987a60c71504d99aa1b13b4da07b0790ab
  f6f8db0aba00007681f8faf16a0fda1c9b030b11 f49f8d574663b04b9510876e82c15eb10e8ee078 0567ca0de35606e9c260cc2358404b11de21db44 57fde0a71132198bbec939b98976993d8d89d225
  2fa878ab3f87cc1c9737fc071108f904c0b0c95d 2260fac5e5542a773aa44fbcfedf7c193bc2c599 6b38f347a60610c3114f36b9127865582093ef24 b17d901469b9208b17d916112988a3fed19b5ca1
  d6c31ba0754c4383a41c0e9df042c62b5e918f6d a4db26f930b8dae7c3f8ba6546484cdd3dc51be0 3905f9aa638efde3c7629a4bc8214432a54c127e 1ac4691e8b308a7e01c1ed9611d198590bf3e18f
  9035f789f189dbd522e0457da1298e9a87463801 f6703dbff070f231eed966d33b1b6d7ef5207d26 664e58570e5835b99d281f12dd14d350315d7e2a cc78a0acdf847a2c1714d2a925bb4477df5d48a6
  770cfa2fb975e7bcaedde234d92c3858c517adca 94534eeee131840b1c0f61847c572228bdfdde93 7b39712ef45f7dced2bbdf11f3d5046ba61da719 0deed1486bc52aa0d3e6f8849cec5add6598a162
  7545f001d3cc09c9ef215d132e88f8e387ed946f 16951ce6d1d1d67e9239192e3eae4d250576d90c 4570ec29744701ec3d09fd54fa7538c7a27df30c 9b5a65e37f338add1263530ddac8cec56204bb3a
  e33a5ae21f93acec5cfc0b7b0fdbb65a0f0be5cc 042b48a98b37042d58bc8defeeb7ca4ec76e6106 131bf51e864024df1982f2cd7b1c786e1a005152 6ba0876e30cce2a9afc4b82d8bd8a8349df4ca96`.split(/\s+/).map((x) => '0x' + x);

// Pure (tested): one token from its DexScreener pools, or null when nothing countable trades. A pool against an unknown token says
// nothing about size or activity: both numbers can be made up (js/02c). Price, change and money in the pools: the same sums as the Token check.
function moverFrom(addr, pairs, now = Date.now()) {
  const seen = new Set(), ps = (pairs || []).filter((p) => {
    const b = liqAddr(p.baseToken), q = liqAddr(p.quoteToken), id = String(p.pairAddress || '').toLowerCase();
    if (p.chainId !== 'pulsechain' || seen.has(id) || !((b === addr && LIQ_KNOWN.has(q)) || (q === addr && LIQ_KNOWN.has(b)))) return false;
    seen.add(id); return true;
  });
  if (!ps.length) return null;
  const px = poolPrice(addr, ps), me = liqAddr(ps[0].baseToken) === addr ? ps[0].baseToken : ps[0].quoteToken, tidy = (v) => cleanLabel(v || '', 14).trim().replace(/^\?$/, '');
  const vol = ps.reduce((n, p) => n + (Number(p.volume?.h24) || 0), 0), made = Math.min(...ps.map((p) => Number(p.pairCreatedAt) || Infinity)), n = ps.reduce((s, p) => s + (Number(p.txns?.h24?.buys) || 0) + (Number(p.txns?.h24?.sells) || 0), 0);
  if (!(px.usd > 0)) return null;
  return { addr, sym: forkLabel(addr, '') || tidy(me.symbol) || tidy(me.name) || `${addr.slice(0, 6)}…`, name: String(me.name || ''), px: px.usd, ch: px.ch24, vol, n, liq: sumLiq(ps), made: Number.isFinite(made) ? made : now };   // a symbol can be just an emoji
}
// Tokens busy on PulseX yesterday and today, from its own records. Each source may fail on its own: the others still count.
async function moverNames() {
  const day = Math.floor(Date.now() / 864e5) * 86400 - 86400, known = JSON.stringify([...LIQ_KNOWN]), vol = new Map(), add = (a, v) => { if (/^0x[0-9a-f]{40}$/.test(a) && !POP_SKIP.has(a)) vol.set(a, (vol.get(a) || 0) + (Number(v) || 0)); };
  const f = 'dailyVolumeUSD token0 { id } token1 { id }', of = (k, n) => `${n}: pairDayDatas(first: 60, orderBy: dailyVolumeUSD, orderDirection: desc, where: { date_gte: ${day}, ${k}_in: ${known} }) { ${f} }`;
  await Promise.all([...SG_DEFAULT_URLS.map(async (url) => { const d = (await sgQuery(url, `{ ${of('token0', 'a')} ${of('token1', 'b')} }`, null, 8000, false, 1))?.data; for (const x of [...(d?.a || []), ...(d?.b || [])]) for (const t of [x.token0, x.token1]) add(t.id, x.dailyVolumeUSD); }),
    (async () => { const r = await geckoFetch('https://api.geckoterminal.com/api/v2/networks/pulsechain/pools?page=1&sort=h24_volume_usd_desc', { prio: 3, tries: 1, fastFail: true, timeout: 5000 });   // the other exchanges' newcomers, when it answers
      for (const p of (r && r.ok ? (await r.json()).data : null) || []) { const t = ['base_token', 'quote_token'].map((k) => String(p.relationships?.[k]?.data?.id || '').replace('pulsechain_', '').toLowerCase()); if (t.some((x) => LIQ_KNOWN.has(x))) t.forEach((x) => add(x, 1e9)); } })(),
  ].map((x) => Promise.race([x, new Promise((ok) => setTimeout(ok, 9000))]).catch(() => {})));
  return [...vol].filter(([, v]) => v >= 1000).sort((a, b) => b[1] - a[1]).map(([a]) => a);
}
// Each token's pools, from DexScreener, eight tokens at a time. Returns how many tokens could not be read.
// It lists at most 30 pools a token, so the answers are put together: a pool of a big token also turns up under the other side.
async function moverRead(addrs, pools, read) {
  const todo = addrs.slice(); let bad = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { for (let a; (a = todo.shift());) {
    try {
      const r = await fetchWithTimeout(`https://api.dexscreener.com/token-pairs/v1/pulsechain/${a}`, {}, 8000), j = r.ok ? await r.json() : null; if (!Array.isArray(j)) throw Error(String(r.status));
      for (const p of j) if (p?.pairAddress) pools.set(String(p.pairAddress).toLowerCase(), p);
      read.add(a);
    } catch (_) { bad++; }
  } }));
  return bad;
}
// Pure (tested): the list, busiest first, for the tokens that were read; and the busy ones seen in those pools that weren't.
function moversFrom(pools, read, now = Date.now()) {
  const by = new Map(), put = (a, p) => { if (by.has(a)) by.get(a).push(p); else by.set(a, [p]); };
  for (const p of pools) { put(liqAddr(p.baseToken), p); put(liqAddr(p.quoteToken), p); }
  const all = [...by].filter(([a]) => /^0x[0-9a-f]{40}$/.test(a) && !POP_SKIP.has(a)).map(([a, ps]) => moverFrom(a, ps, now)).filter((t) => t && t.vol >= 1000).sort((x, y) => y.vol - x.vol);
  return { list: all.filter((t) => read.has(t.addr)), more: all.filter((t) => !read.has(t.addr)).map((t) => t.addr) };
}
async function loadPopular() {
  if (popular.loading || Date.now() - popular.at < (popular.full ? 10 : 1) * 60e3) return renderPopular();   // cut short: try again a minute later
  popular.loading = true; popular.failed = false; renderPopular();
  const pools = new Map(), read = new Set(), keep = (bad) => {
    const { list } = moversFrom(pools.values(), read);
    if (list.length < 5 || (bad && popular.full && Date.now() - popular.at < MV_KEEP)) return;                   // a good list is only replaced by another good one
    popular.list = list; popular.at = Date.now(); popular.full = !bad; renderPopular();
  };
  try {
    const names = moverNames(); let bad = await moverRead([...MV_SEED, ...POP_SKIP], pools, read);
    if (!popular.list.length) keep(true);                    // something to read while the rest comes in
    const found = await names, more = [...new Set([...moversFrom(pools.values(), read).more, ...found])].filter((a) => !read.has(a) && !MV_SEED.includes(a)).slice(0, MV_MAX - MV_SEED.length);
    bad += await moverRead(more, pools, read); keep(bad > 3 || !found.length);
    if (popular.full) try { localStorage.setItem(MV_KEY, JSON.stringify({ at: popular.at, list: popular.list })); } catch (_) {}
  } catch (_) {}
  popular.failed = !popular.list.length; popular.loading = false; renderPopular();
}
// Risers and Fallers only: too little money, trading or trades to mean much (one buy can lift such a price by half). n is missing in a list kept from before. (pure)
const moverSolid = (t) => t.liq >= MV_MIN_LIQ && t.vol >= MV_MIN_VOL && (t.n == null || t.n >= MV_MIN_TRADES), moverWay = (tab, pct) => pct != null && (tab === 'up' ? pct >= 0.05 : pct <= -0.05);
const moverLeft = (list, tab, pct) => (tab === 'busy' ? 0 : list.filter((t) => !moverSolid(t) && moverWay(tab, pct(t))).length);
// The coin prices are measured in moves too, and that turns the list round: on a day PLS rises 7%, a dollar coin is a "faller". (pure)
const moverAgainst = (sym, ch) => (Number.isFinite(ch) && Math.abs(ch) >= 1 ? `Measured against ${sym}, which is ${ch > 0 ? 'up' : 'down'} ${Math.abs(ch).toFixed(1)}% in dollars over the same 24 hours. A token that kept its dollar price shows as ${ch > 0 ? 'down' : 'up'} here.` : '');
// Pure (tested): the rows of one tab. pct(token) = its 24h change in the units on screen, or null.
function moverRows(list, tab, pct, max = MV_ROWS) {
  const all = list.map((t) => ({ ...t, pct: pct(t) }));
  if (tab === 'busy') return all.slice(0, max);
  const up = tab === 'up';
  return all.filter((t) => moverWay(tab, t.pct) && moverSolid(t)).sort((a, b) => (up ? b.pct - a.pct : a.pct - b.pct)).slice(0, max);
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
// What traded in 24 hours, the same way: for a token in your list, the Trade page's own figure (js/03 pickDexStats). The two count different pools
// (31 Dec 2026: HEX $841K here, $715K there; eHEX $283K and $397K). DexScreener lists at most 30 pools a token and mostly skips those that name it
// second: this list finds many of them under the other token (HEX/eHEX), the Trade page asks for the missing PLS ones. And the Trade page counts every PulseX
// pool, this list only those against well-known coins, so made-up volume can't push a token up. Neither is every trade there was. A token
// that isn't in your list yet keeps this list's figure until it is opened (0 to 5% apart on the five checked).
const moverVol = (t) => { const v = moverOwn(t.addr) ? Number(state.orderflowByAddr[t.addr]?.totalVol) : 0; return v > 0 ? (typeof avlTotal === 'function' ? avlTotal(t.addr, v) : v) : t.vol; };
// Too new for even the shortest test (hourly candles): said in the row instead of after a tap. Goes by its oldest pool, so only a sure thing is marked.
const moverYoung = (t, now = Date.now()) => t.made > 0 && !rpYoungPlan({ strat: 'tscore', params: {}, tf: '1D' }, (now - t.made) / 864e5);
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
    <button type="button" data-mv-track="${t.addr}" class="mv-test mv-track" aria-label="${own ? `Alert: set a price alert on ${sym}` : `Add ${sym} to My tokens and set an alert`}">${ico('bell')}<small>${own ? 'Alert' : 'Add'}</small></button>
    ${moverYoung(t) ? `<span class="mv-test off"><small>Too new to test</small></span>` : `<button type="button" data-mv-test="${t.addr}" class="mv-test" aria-label="Test ${sym} on past prices">${ico('backtest')}<small>Test</small></button>`}</div>`;
}
function renderPopular() {
  const el = $('movers-list'), tabs = $('token-tabs'); if (!el || !tabs) return;
  const tab = popular.tab, mine = tab === 'mine';
  tabs.querySelectorAll('[data-mv-tab]').forEach((b) => { const on = b.dataset.mvTab === tab; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $('watchlist-container')?.classList.toggle('hidden', !mine); el.classList.toggle('hidden', mine);
  if (mine) return;
  if (!popular.list.length) {
    setHTML(el, popular.failed ? '<p class="mv-note">The PulseChain list didn\'t load. <button type="button" data-mv-retry class="lg-link">Try again</button></p>'
      : `<p class="mv-note" role="status">Reading PulseChain's busiest tokens…</p>${'<span class="skel mv-skel"></span>'.repeat(5)}`);
    return;
  }
  const list = popular.list.map((t) => ({ ...t, vol: moverVol(t) })).sort((a, b) => b.vol - a.vol), rows = moverRows(list, tab, moverPct), unit = state.usdPick ? 'dollars' : getQuoteDisplaySymbol(state.tradeCurrency);
  // without the other coin's own change, every change here is in dollars (moverPct): the heading says which
  const qm = state.usdPick ? null : getMarketData(state.tradeCurrency), qch = quoteFresh(qm) && Number.isFinite(qm.change24h) ? qm.change24h : null, old = Date.now() - popular.at > MV_OLD, left = moverLeft(list, tab, moverPct);
  setHTML(el, `<div class="wl-head"><span>Token</span><span>Price in ${unit} · 24h${!state.usdPick && qch === null ? ' in dollars' : ''}</span></div>
    ${old ? `<p class="mv-note mv-old" role="status">This list is from ${liveAgo(popular.at)}. ${popular.loading ? 'Reading a new one…' : 'A new one couldn’t be read; trying again every minute.'}</p>` : ''}
    ${tab === 'busy' || qch === null ? '' : `<p class="mv-note">${moverAgainst(unit, qch)}</p>`}
    ${rows.map(moverRowHtml).join('') || `<p class="mv-note">None of PulseChain's busiest tokens is ${tab === 'up' ? 'up' : 'down'} against ${unit} today.</p>`}
    <p class="mv-note">${popular.list.length} busy PulseChain tokens, from their pools on DexScreener${popular.loading && !popular.full ? '. Reading more…' : `. Read ${liveAgo(popular.at)}.${popular.full ? '' : ' Some tokens could not be read; trying again shortly.'}`}${tab === 'busy' ? '' : ` Left out${left ? ` (${left} now)` : ''}: under $10K in the pools, under $2K traded or fewer than ${MV_MIN_TRADES} trades. One buy can move those a lot.`} Traded: the last 24 hours, only against well-known coins, because two little-known ones can show any figure. Opening a token counts again, so it can change a little. Busy or rising isn't the same as safe.</p>`);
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
// Add: on your list, with its price alert open, in one tap. The alert is up to you: closing the window still leaves the token on My tokens.
async function moverTrack(low, b) {
  if (moverOwn(low)) return openPriceAlerts(true, low);
  if (b.disabled) return; b.disabled = true; b.lastElementChild.textContent = 'Adding';
  const ok = await tokenListAdd(low).catch(() => false);
  if (ok) await syncDexScreenerPrices().catch(() => {});
  b.disabled = false; b.lastElementChild.textContent = 'Add'; if (!ok) return;
  renderWatchlist(); renderPopular(); openPriceAlerts(true, low);
  showToast(`${getTokenMeta(low).symbol} is on My tokens now. Set an alert here, or just close this`);
}
// garage369.win/#risers (or #fallers, #busiest) opens the Tokens page on that tab: the link for a post.
function moverLinkOpen() {
  const m = String(location.hash).match(/^#(risers|fallers|busiest)$/); if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  setMobileTab('markets'); moverTab({ risers: 'up', fallers: 'down', busiest: 'busy' }[m[1]]);
  if (innerWidth >= 1024) $('token-tabs')?.scrollIntoView({ block: 'center' });
}
function moverTab(tab) {
  popular.tab = tab; renderPopular();
  if (tab !== 'mine') loadPopular();
}
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pop],[data-mv-tab],[data-mv-test],[data-mv-track],[data-mv-retry]'); if (!b) return;
    if (b.dataset.mvTab) return moverTab(b.dataset.mvTab);
    if (b.dataset.mvTest) return openBacktestFor(b.dataset.mvTest);
    if (b.dataset.mvTrack) return moverTrack(b.dataset.mvTrack, b);
    if (b.hasAttribute('data-mv-retry')) return loadPopular();
    e.preventDefault(); tokenOpen(b.getAttribute('data-pop')); if (innerWidth >= 1024) window.scrollTo({ top: 0 }); else $('chart-card')?.scrollIntoView({ block: 'start' });   // its chart first, like every other token; adds it to the list if needed
  });
  try { const j = JSON.parse(localStorage.getItem(MV_KEY) || 'null'); if (j && Date.now() - j.at < MV_KEEP && Array.isArray(j.list) && j.list.every((t) => /^0x[0-9a-f]{40}$/.test(t.addr) && t.px > 0)) { popular.list = j.list.map((t) => ({ ...t, sym: cleanLabel(t.sym, 14) })); popular.at = j.at; popular.full = true; } } catch (_) {}   // the last visit's list straight away, refreshed behind it
  bindGuideLink(moverLinkOpen, 60);
  window.addEventListener('load', () => {
    // read ahead only where the list can be seen, and after the first prices, so it never slows the start
    const seen = () => !document.hidden && !!$('token-tabs')?.offsetParent;
    setTimeout(() => { if (seen()) loadPopular(); }, 4000);
    const again = () => { if (seen() && popular.tab !== 'mine') loadPopular(); }; setInterval(again, 60e3); document.addEventListener('visibilitychange', again);   // a phone that slept an hour: straight away
  });
}
if (typeof module !== 'undefined') module.exports = { moverFrom, moversFrom, moverRows, moverLeft, moverAgainst, moverVol, POP_SKIP };
