// =========================================================================
// 9c. PRICE ALERTS: "tell me if PLSX goes above / below $X". Saved on this device; checked every 10 seconds
//     against the live US-dollar price while PulseSignal is open (sound, vibration and a phone notification).
// =========================================================================
const PA_KEY = 'pulsesignal_price_alerts', PA_MAX = 30;
const pa = { list: [], dir: 'below' };
function paLoad() { try { const j = JSON.parse(localStorage.getItem(PA_KEY) || '[]'); pa.list = Array.isArray(j) ? j.filter(a => a && a.t && a.usd > 0) : []; } catch (_) { pa.list = []; } }
function paSave() { try { localStorage.setItem(PA_KEY, JSON.stringify(pa.list.slice(-PA_MAX))); } catch (_) {} if (typeof srvSync === 'function') srvSync(); }
const paFmt = (v) => '$' + formatPrice(v);
const paFresh = (t) => { const m = getMarketData(t); return m && Date.now() - (m.updatedAt || 0) < 180000 ? Number(m.priceUsd) : 0; };

// Pure check, tested in test/price-alerts.test.js: which alerts should fire at these prices?
function paDue(list, priceOf) {
  return list.filter(a => !a.firedAt).filter(a => { const px = priceOf(a.t); return px > 0 && (a.dir === 'above' ? px >= a.usd : px <= a.usd); });
}
function paCheck() {
  if (!pa.list.length) return;
  if (typeof srvOn === 'function' && srvOn()) return;      // the server is watching these and will notify (phone / Telegram)
  const due = paDue(pa.list, paFresh);
  for (const a of due) {
    const px = paFresh(a.t); a.firedAt = Date.now(); a.firedPx = px;
    alertUser(`${a.sym} is ${a.dir === 'above' ? 'above' : 'below'} ${paFmt(a.usd)}`, `Now ${paFmt(px)}. Your price alert from ${new Date(a.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.`, a.dir === 'above' ? 'ok' : 'warn');
  }
  if (due.length) { paSave(); paRenderButton(); paRender(); }
}

function paAdd(t, dir, usd) {
  if (!(usd > 0)) return showToast('Enter a price above $0');
  const px = getLivePriceUsd(t);
  if (px > 0 && ((dir === 'above' && usd <= px) || (dir === 'below' && usd >= px))) return showToast(`${getTokenMeta(t).symbol} is already ${dir === 'above' ? 'above' : 'below'} that (now ${paFmt(px)})`);
  if (pa.list.filter(a => !a.firedAt).length >= PA_MAX) return showToast(`That's the limit of ${PA_MAX} alerts: remove one first`);
  pa.list.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t, sym: getTokenMeta(t).symbol, dir, usd, at: Date.now() });
  paSave(); paRenderButton(); paRender();
  showToast(`Alert set: ${getTokenMeta(t).symbol} ${dir} ${paFmt(usd)}`);
}

function paRenderButton() {
  const b = $('price-alert-btn'); if (!b) return;
  const n = pa.list.filter(a => !a.firedAt).length;
  b.innerHTML = n ? `${ico('bell')} Alerts (${n})` : `${ico('bell')} Set price alert`;
}
function paRender() {
  const el = $('pa-sheet'); if (!el || el.classList.contains('hidden')) return;
  const t = state.selectedAddress.toLowerCase(), sym = getTokenMeta(t).symbol, px = getLivePriceUsd(t);
  const quick = [-20, -10, -5, 5, 10, 20].filter(q => (pa.dir === 'above') === (q > 0));
  const active = pa.list.filter(a => !a.firedAt), fired = pa.list.filter(a => a.firedAt).slice(-10).reverse();
  const row = (a) => {
    const now = getLivePriceUsd(a.t), gap = now > 0 ? (a.usd / now - 1) * 100 : null;
    return `<div class="pa-row"><span>${tokenLogoHtml(a.t, 16, a.sym)} <b>${String(a.sym).replace(/[<>&"]/g, '')}</b> ${a.dir === 'above' ? '▲ above' : '▼ below'} <b>${paFmt(a.usd)}</b>${a.firedAt ? ` <span class="ok">· rang ${new Date(a.firedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>` : gap != null ? ` <span class="lg-dim">· now ${paFmt(now)} (${gap >= 0 ? '+' : ''}${gap.toFixed(1)}% away)</span>` : ''}</span>
      <span class="pa-acts">${a.firedAt ? `<button data-pa-rearm="${a.id}" class="lg-link">Set again</button>` : ''}<button data-pa-del="${a.id}" class="pa-x" aria-label="Remove">✕</button></span></div>`;
  };
  const notif = typeof srvAlertsHtml !== 'function' && typeof notifySupported === 'function' && notifySupported() && Notification.permission !== 'granted';
  el.innerHTML = `<div class="wm-card how-card">
    <div class="how-head"><h2>${ico('bell')} Price alerts</h2><button data-pa-close class="how-x" aria-label="Close">✕</button></div>
    <p class="how-intro">Get a sound, a vibration and a notification when a price crosses your line.</p>
    ${typeof srvAlertsHtml === 'function' ? srvAlertsHtml() : ''}
    <div class="pa-box">
      <div class="lg-row">${tokenLogoHtml(t, 22, sym)}<b>${String(sym).replace(/[<>&"]/g, '')}</b><span>${px > 0 ? `now ${paFmt(px)}` : 'price loading…'}</span><span class="lg-dim">(change token in the list to set alerts for others)</span></div>
      <div class="pa-dir"><button data-pa-dir="below" class="${pa.dir === 'below' ? 'on' : ''}">▼ Falls below</button><button data-pa-dir="above" class="${pa.dir === 'above' ? 'on' : ''}">▲ Rises above</button></div>
      <div class="lg-buy"><label>$<input id="pa-usd" type="number" inputmode="decimal" step="any" min="0" placeholder="price"></label>
        <div class="lg-q">${quick.map(q => `<button data-pa-q="${q}">${q > 0 ? '+' : ''}${q}%</button>`).join('')}</div>
        <button data-pa-add class="lg-go buy" ${px > 0 ? '' : 'disabled'}>Add alert</button></div>
    </div>
    ${active.length ? `<h3 class="pa-h">Waiting (${active.length})</h3>${active.map(row).join('')}` : '<p class="lg-dim">No alerts set yet.</p>'}
    ${fired.length ? `<h3 class="pa-h">Already rang</h3>${fired.map(row).join('')}` : ''}
    ${notif ? '<p class="lg-dim"><button data-pa-notif class="lg-link">Turn on phone notifications</button> so alerts show even when you\'re in another app.</p>' : ''}
    <p class="how-foot">Alerts are saved on this device. With "even when closed" on, PulseSignal's server checks them every 5 minutes; otherwise they're checked while PulseSignal is open. Prices are in US dollars. Not financial advice.</p></div>`;
}
function openPriceAlerts() {
  let el = $('pa-sheet');
  if (!el) {
    el = document.createElement('div'); el.id = 'pa-sheet'; el.className = 'ps-modal';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Price alerts');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-pa-close]')) return closePriceAlerts();
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      const t = state.selectedAddress.toLowerCase(), px = getLivePriceUsd(t);
      if (b.dataset.paDir) { pa.dir = b.dataset.paDir; return paRender(); }
      if (b.dataset.paQ) { if (px > 0) $('pa-usd').value = String(+(px * (1 + Number(b.dataset.paQ) / 100)).toPrecision(4)); return; }
      if (b.hasAttribute('data-pa-add')) return paAdd(t, pa.dir, Number($('pa-usd')?.value));
      if (b.dataset.paDel) { pa.list = pa.list.filter(a => a.id !== b.dataset.paDel); paSave(); paRenderButton(); return paRender(); }
      if (b.dataset.paRearm) { const a = pa.list.find(x => x.id === b.dataset.paRearm); if (a) { delete a.firedAt; delete a.firedPx; a.at = Date.now(); const now = getLivePriceUsd(a.t); if (now > 0 && (a.dir === 'above' ? now >= a.usd : now <= a.usd)) { pa.list = pa.list.filter(x => x !== a); showToast('It\'s already past that price: set a new line'); } paSave(); paRenderButton(); } return paRender(); }
      if (b.hasAttribute('data-pa-notif') && typeof enablePhoneAlerts === 'function') return enablePhoneAlerts().then(paRender);
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'pa-usd') el.querySelector('[data-pa-add]')?.click(); });
  }
  el.classList.remove('hidden'); document.body.classList.add('welcome-open');
  paRender();
}
function closePriceAlerts() {
  $('pa-sheet')?.classList.add('hidden');
  if (!document.querySelector('.ps-modal:not(.hidden), #welcome-modal:not(.hidden)')) document.body.classList.remove('welcome-open');
}
function bindPriceAlerts() {
  paLoad(); paRenderButton();
  $('price-alert-btn')?.addEventListener('click', openPriceAlerts);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('pa-sheet') && !$('pa-sheet').classList.contains('hidden')) closePriceAlerts(); });
  setInterval(paCheck, 10000);
  setTimeout(paCheck, 4000);
}
if (typeof module !== 'undefined') module.exports = { paDue };
