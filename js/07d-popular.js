// =========================================================================
// 7d. POPULAR ON PULSECHAIN (owner, 20 Dec): the tokens with the most trading in the last 24 hours, from GeckoTerminal's
//     busiest PulseChain pools, as quick picks under the token search. Each shows its 24h move and a plain warning when
//     its pools are thin or brand new. Tapping one opens it with its full Token check (same as a #t= link).
//     Busy is not the same as good: the card says so.
// =========================================================================
// left out: wrapped PLS, the stablecoins bridged from Ethereum and bridged WETH (they're busy but aren't picks)
const POP_SKIP = new Set(['0xa1077a294dde1b09bb078844df40758a5d0f9a27', '0xefd766ccb38eaf1dfd701853bfce31359239f305', '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07', '0x0cb6f5a34ad42ec934882a05265a7d5f59b51a2f', '0x02dcdd04e3f455d838cd1249292c58f3b79e3c3c']);
const popular = { list: [], at: 0, loading: false };

// Pure (tested): GeckoTerminal pools → one entry per token, busiest first. now = ms.
function popularFromPools(pools, now = Date.now(), max = 8) {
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
    const o = by.get(addr) || { addr, sym, vol: 0, liq: 0, made: Infinity, ch: null, best: 0 };
    o.vol += vol; o.liq += liq; if (made) o.made = Math.min(o.made, made);
    if (base && liq > o.best) { o.best = liq; o.ch = Number(a.price_change_percentage?.h24); o.sym = sym || o.sym; }
    if (!o.sym) o.sym = sym;
    by.set(addr, o);
  }
  return [...by.values()].filter((o) => o.vol >= 1000).sort((a, b) => b.vol - a.vol).slice(0, max).map((o) => ({
    addr: o.addr, sym: (typeof forkLabel === 'function' ? forkLabel(o.addr, o.sym) : o.sym).replace(/[^\w$.-]/g, '').slice(0, 12) || 'Token', vol: o.vol, liq: o.liq,
    ch: Number.isFinite(o.ch) ? o.ch : null,
    warn: o.liq < 20000 ? 'thin pools' : now - o.made < 7 * 864e5 ? 'new this week' : '',
  }));
}
async function loadPopular() {
  if (popular.loading || Date.now() - popular.at < 10 * 60e3) return renderPopular();
  popular.loading = true;
  try {
    const pages = [];                                       // the 60 busiest pools: a token's trading is spread over several
    for (const n of [1, 2, 3]) {
      const r = await geckoFetch(`https://api.geckoterminal.com/api/v2/networks/pulsechain/pools?page=${n}&sort=h24_volume_usd_desc`, { prio: 4, tries: 2 });
      if (r && r.ok) pages.push(...((await r.json()).data || [])); else if (n === 1) break;
    }
    if (pages.length) { popular.list = popularFromPools(pages); popular.at = Date.now(); }
  } catch (_) {}
  popular.loading = false; renderPopular();
}
function renderPopular() {
  const el = $('popular-tokens'); if (!el) return;
  if (!popular.list.length) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  // a token the app already knows keeps the app's own name (pools call bridged eHEX "HEX" too)
  const named = popular.list.map((t) => { const k = state.tokens.find((x) => x.address.toLowerCase() === t.addr); return k ? { ...t, sym: cleanLabel(k.symbol, 12) } : t; });
  setHTML(el, `<div class="pop-head">Busiest today <small>· busy isn't the same as safe</small></div>
    <div class="pop-row">${named.map((t) => `<button type="button" data-pop="${t.addr}" class="pop-chip" title="${t.sym}: ${formatCompactUsd(t.vol)} traded in 24h in PulseChain's 60 busiest pools · tap for its chart and Token check">
      <b>${t.sym}</b>${t.ch != null ? `<i class="${t.ch >= 0 ? 'up' : 'dn'}">${t.ch >= 0 ? '+' : ''}${t.ch.toFixed(0)}%</i>` : ''}<span>${formatCompactUsd(t.vol)}${t.warn ? ` · <em>⚠ ${t.warn}</em>` : ''}</span></button>`).join('')}</div>`);
}
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pop]'); if (!b) return;
    e.preventDefault(); tokenOpen(b.getAttribute('data-pop')); $('chart-card')?.scrollIntoView({ block: 'start' });   // its chart first, like every other token; adds it to the list if needed
  });
  window.addEventListener('load', () => {
    const form = $('add-token-form'); if (!form || $('popular-tokens')) return;
    const box = document.createElement('div'); box.id = 'popular-tokens'; box.className = 'hidden pop-box';
    ($('token-search-results') || form).insertAdjacentElement('afterend', box);
    setTimeout(loadPopular, 4000);                                     // after the first prices, so it never slows the start
    setInterval(() => { if (!document.hidden) loadPopular(); }, 10 * 60e3);
  });
}
if (typeof module !== 'undefined') module.exports = { popularFromPools };
