// ACCESS: for people who use a screen reader or a keyboard. Nothing here changes what anyone sees.
// - which button of a row is chosen is said as well as coloured (accMarks) - short messages are read out once (accSay, called by showToast)
// - the price chart has a sentence (accChartText) - every page has its own main heading (accPage)
const ACC_PICKS = '.tf-btn, .chart-type-btn, .swap-filter-btn, .strategy-btn, .wallet-tab, #mode-ai-chart-btn, #mode-dex-chart-btn, #unit-pair-btn, #unit-usd-btn, #mode-manual-btn, #mode-auto-btn';
const accLit = (b) => b.classList.contains('on') || b.classList.contains('bg-pulseCyan') || b.classList.contains('bg-white/15');
function accMarks(root = document) {
  const put = (b) => { const v = String(accLit(b)); b.dataset.acc = '1'; if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v); };
  root.querySelectorAll(ACC_PICKS).forEach(put);
  const rows = new Set(); root.querySelectorAll('button.on, button[data-acc]').forEach((b) => rows.add(b.parentElement));
  for (const row of rows) if (![...row.children].some((b) => b.hasAttribute('aria-pressed') && !b.dataset.acc)) for (const b of row.children) if (b.tagName === 'BUTTON' && (b.dataset.acc || !(b.hasAttribute('aria-pressed') || b.hasAttribute('aria-selected') || b.hasAttribute('aria-current') || b.closest('nav')))) put(b);
}
// One line that is always on the page: a message put in a box that was hidden a moment ago is often not read out.
function accSay(text) {
  let el = $('acc-say'); if (!el) { el = document.createElement('p'); el.id = 'acc-say'; el.className = 'acc-only'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  const host = [...document.querySelectorAll('dialog[open]')].pop() || document.body; if (el.parentElement !== host) host.appendChild(el);   // outside an open dialog nothing is read
  el.textContent = ''; setTimeout(() => { el.textContent = text; }, 60);
}
// What the candles on screen show, in one sentence. bars: the candles in view, oldest first. (pure)
function accChartText(sym, tf, bars, price, when) {
  if (!bars.length) return `${sym} price chart, still loading`;
  const a = bars[0], z = bars[bars.length - 1], ch = a.open > 0 ? (z.close / a.open - 1) * 100 : 0;
  const hi = bars.reduce((m, b) => Math.max(m, b.high), -Infinity), lo = bars.reduce((m, b) => Math.min(m, b.low), Infinity);
  return `${sym} price chart, ${bars.length} ${tf} candles, ${when(a.time)} to ${when(z.time)}. ${Math.abs(ch) < 0.05 ? 'About the same' : `${ch > 0 ? 'Up' : 'Down'} ${Math.abs(ch).toFixed(1)}%`}: from ${price(a.open)} to ${price(z.close)}. Lowest ${price(lo)}, highest ${price(hi)}.`;
}
function accChart() {
  const c = $('main-native-chart-canvas'); if (!c || document.hidden || document.body.dataset.mtab !== 'trade') return;
  const all = activeRenderedBars || [], bars = all.slice(Math.max(0, Math.floor(chartView.startIdx)), Math.min(all.length, Math.ceil(chartView.endIdx) + 1));
  const when = (t) => new Date(t * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', ...(state.timeframe === '1D' ? {} : { hour: '2-digit', minute: '2-digit' }), timeZone: 'UTC' });
  const text = accChartText(getTokenMeta(state.selectedAddress).symbol, { '15m': '15-minute', '1h': '1-hour', '4h': '4-hour', '1D': 'daily' }[state.timeframe] || state.timeframe, bars, cdPrice, when);
  c.setAttribute('role', 'img'); if (c.getAttribute('aria-label') !== text) c.setAttribute('aria-label', text);
}
// On Trade the pair is the main heading. The other pages have none to see, so they get one to hear.
function accPage(t) {
  const h = $('page-name'); if (!h) return;
  h.textContent = { markets: 'Tokens', signals: 'Signals', wallet: 'Wallet' }[t] || ''; h.hidden = t === 'trade';
}
// Someone who asked their phone for less motion gets a jump, not a slide down the page. Everywhere the app scrolls goes through these three.
function accCalm() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), still = (o) => (o && typeof o === 'object' && o.behavior === 'smooth' && calm.matches ? { ...o, behavior: 'auto' } : o);
  for (const [on, name] of [[Element.prototype, 'scrollIntoView'], [Element.prototype, 'scrollTo'], [window, 'scrollTo']]) { const was = on[name]; on[name] = function (...a) { return was.apply(this, a.length === 1 ? [still(a[0])] : a); }; }
}
function bindAccess() {
  accCalm();
  const soon = () => { try { accMarks(); accChart(); } catch (_) {} };
  for (const ev of ['click', 'change']) document.addEventListener(ev, () => { setTimeout(soon, 120); setTimeout(soon, 900); }, true);
  setTimeout(soon, 1500); setInterval(() => { if (!document.hidden) soon(); }, 20000);
}
if (typeof module !== 'undefined') module.exports = { accChartText };
