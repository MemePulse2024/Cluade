// =========================================================================
// 9c. PRICE ALERTS: "tell me if PLSX goes above / below $X". Saved on this device; checked every 10 seconds
//     against the live US-dollar price while Garage369 is open (sound, vibration and a phone notification).
// =========================================================================
const PA_KEY = 'pulsesignal_price_alerts', PA_MAX = 30;
const pa = { list: [], dir: 'below', t: '' };   // t: the token picked in the Alerts window (blank = the one on the chart)
function paStored(list) {
  // The active limit is independent of the ten recent notifications.
  const active = list.filter(a => !a.firedAt);
  const history = list.filter(a => a.firedAt).sort((a,b) => a.firedAt - b.firedAt).slice(-10);
  return active.concat(history);
}
function paLoad() {
  try {
    const raw = localStorage.getItem(PA_KEY), j = JSON.parse(raw || '[]'); pa.raw = raw;
    pa.list = Array.isArray(j) ? paStored(j.filter(a => a && a.t && a.usd > 0 &&
      Number.isFinite(+a.usd) && ['above','below'].includes(a.dir) && /^[a-z0-9_-]+$/i.test(a.id || ''))) : [];
  } catch (_) { pa.list = []; }
}
// Garage369 open twice: each tab has its own copy of the list, and the one that saved last wiped what the other had added (here and on the server).
function paReload() { let raw = null; try { raw = localStorage.getItem(PA_KEY); } catch (_) {} if (raw && raw !== pa.raw) paLoad(); }
function paSave() {
  pa.list = paStored(pa.list);
  let saved = true;
  try { const raw = JSON.stringify(pa.list); localStorage.setItem(PA_KEY, raw); pa.raw = raw; } catch (_) { saved = false; }
  if (typeof srvSync === 'function') srvSync();
  if (!saved) showToast('Could not save alerts on this device. Check browser storage.');
  return saved;
}
function paRearm(id) {
  paReload();
  const a = pa.list.find(x => x.id === id && x.firedAt);
  if (!a) return;
  if (pa.list.filter(x => !x.firedAt).length >= PA_MAX) return showToast('Remove an active alert first.');
  const now = paFresh(a.t);
  if (now > 0 && (a.dir === 'above' ? now >= a.usd : now <= a.usd))
    return showToast('Already past that price. Set a new line.');
  // A late server receipt for the old alert must not cancel this new one.
  a.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  delete a.firedAt; delete a.firedPx; a.at = Date.now();
  paSave(); paRenderButton(); paRender();
}
const PLS_ALERT = '0xa1077a294dde1b09bb078844df40758a5d0f9a27';
const paFmt = (v) => '$' + formatPrice(v);
const paFresh = (t) => { const m = getMarketData(t); return quoteFresh(m) ? Number(m.priceUsd) : 0; };

// Pure check, tested in test/price-alerts.test.js: which alerts should fire at these prices?
function paDue(list, priceOf) {
  return list.filter(a => !a.firedAt).filter(a => { const px = priceOf(a.t); return px > 0 && (a.dir === 'above' ? px >= a.usd : px <= a.usd); });
}
// Who rings this one? The server, once it has it. This page when nothing is linked, when the messages can't get through, when the alert never reached
// the server, or when the price has been past the line for 11 minutes and the server, which looks every 5, still hasn't said so. (since: past its line since)
const PA_LATE = 11 * 60e3, paPast = new Map();
function paMine(a, since, now = Date.now()) {
  if (typeof srvOn !== 'function') return true;
  if (!srvOn()) return !(srvHas() && !srv.status && !srv.down);            // not answered yet, just after opening: it may well be the server's
  if (!srvPrefs().price) return false;                                     // switched off by the person
  if (!srvReaches() || (srv.syncFailed && srv.lastAlerts && !srv.lastAlerts.includes(`"${a.id}"`))) return true;
  return now - since > PA_LATE;
}
// An alert needs two fresh prices in a row at its line (js/14: alertTwice), so one odd price rings nothing.
function paCheck(now = Date.now()) {
  paReload(); if (!pa.list.length) return;
  const past = new Set(paDue(pa.list, paFresh)), due = [];
  for (const id of paPast.keys()) { const a = pa.list.find(x => x.id === id); if (!a || (!past.has(a) && paFresh(a.t) > 0)) paPast.delete(id); }
  for (const a of past) {
    const stamp = Number(getMarketData(a.t)?.updatedAt) || 0, was = paPast.get(a.id);
    if (!was) paPast.set(a.id, { since: now, stamp }); else if (was.stamp !== stamp) was.twice = true;
    if (paPast.get(a.id).twice && paMine(a, paPast.get(a.id).since, now)) due.push(a);
  }
  for (const a of due) {
    const px = paFresh(a.t), liq = Number(getMarketData(a.t)?.liquidityUsd); a.firedAt = now; a.firedPx = px; paPast.delete(a.id);
    if (typeof srvOn === 'function' && srvReaches() && !srv.syncFailed) srv.late = now;
    alertUser(`${a.sym} is ${a.dir === 'above' ? 'above' : 'below'} ${paFmt(a.usd)}`, `Now ${paFmt(px)}. Your price alert from ${new Date(a.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.${liq > 0 && liq < 2000 ? ` Careful: only about $${Math.round(liq).toLocaleString('en-GB')} is in its pools, so one small trade can move this price.` : ''}`, a.dir === 'above' ? 'ok' : 'warn', false, '#chart=' + a.t);
  }
  if (due.length) { paSave(); paRenderButton(); paRender(); }
}

// The site shows most prices in PLS and alerts are in dollars, so "0.70" for PLSX would sit 200,000 times above the price and never ring.
// null = fine; else { usd } = what that many PLS is in dollars now, when that is a likely price; { usd: 0 } = just far too high. (pure)
function paPlsGuess(usd, px, plsUsd, isPls) {
  if (!(usd > 0) || !(px > 0) || usd < px * 100) return null;
  const g = isPls ? 0 : usd * plsUsd; return { usd: g > px / 20 && g < px * 20 ? Number(g.toPrecision(4)) : 0 };
}
function paAsk(t, dir, usd) {
  const px = paFresh(t), g = paPlsGuess(usd, px, paFresh(PLS_ALERT), t === PLS_ALERT), sym = getTokenMeta(t).symbol; pa.guess = null;
  if (!g) return paAdd(t, dir, usd);
  pa.guess = { t, usd: g.usd, text: g.usd ? `Did you mean ${usd} PLS? Alerts are in dollars, and ${sym} is ${paFmt(px)} now. ${usd} PLS is ${paFmt(g.usd)} today.` : `That is more than 100 times ${sym}'s price now (${paFmt(px)}), so it wouldn't ring. Check the number: alerts are in dollars.` };
  paRender();
}
function paAdd(t, dir, usd) {
  if (!Number.isFinite(usd) || !(usd > 0)) return showToast('Enter a price above $0');
  paReload(); const px = paFresh(t);
  if (px > 0 && ((dir === 'above' && usd <= px) || (dir === 'below' && usd >= px))) return showToast(`${getTokenMeta(t).symbol} is already ${dir === 'above' ? 'above' : 'below'} that (now ${paFmt(px)})`);
  if (pa.list.some(a => !a.firedAt && a.t === t && a.dir === dir && a.usd === usd)) return showToast('You already have that alert');
  if (pa.list.filter(a => !a.firedAt).length >= PA_MAX) return showToast(`That's the limit of ${PA_MAX} alerts: remove one first`);
  pa.list.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t, sym: getTokenMeta(t).symbol, dir, usd, at: Date.now() });
  if ($('pa-usd')) $('pa-usd').value = '';
  const saved = paSave(); paRenderButton(); paRender();
  if (saved && !paNext(t)) showToast(`Alert set: ${getTokenMeta(t).symbol} ${dir} ${paFmt(usd)}${typeof srvOn === 'function' && !srvOn() ? '. It rings while Garage369 is open' : ''}`);
}
// An alert that only rings while the page is open is no use to most people. So right after adding one, the question is where to send it: in the
// window if it's open (no message on top of it), else the window opens at that question, once per device.
const PA_ASKED = 'pulsesignal_alert_asked';
function paNext(t) {
  if (typeof srvAlertsHtml !== 'function' || srvOn() || !srvAlertsHtml()) return false;
  const open = $('pa-sheet')?.classList.contains('hidden') === false; let asked = '1'; try { asked = localStorage.getItem(PA_ASKED); localStorage.setItem(PA_ASKED, '1'); } catch (_) {}
  if (open) $('pa-sheet').querySelector('.al-where').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); else if (!asked) openPriceAlerts('where', t); else return false;
  return true;
}

function paRenderButton() {
  const b = $('price-alert-btn'); if (!b) return;
  const n = pa.list.filter(a => !a.firedAt).length;
  b.innerHTML = n ? `${ico('bell')} Alerts (${n})` : `${ico('bell')} Set price alert`;
}
// The Alerts window, in three steps: where alerts go, what to tell you about, your price alerts.
function paRender() {
  const el = $('pa-sheet'); if (!el || el.classList.contains('hidden')) return;
  const toks = state.tokens || [];   // PLS too: alerts are in dollars
  if (!pa.t || !toks.some(x => x.address.toLowerCase() === pa.t)) pa.t = state.selectedAddress.toLowerCase();
  const t = pa.t, sym = getTokenMeta(t).symbol, px = paFresh(t);
  const quick = [-20, -10, -5, 5, 10, 20].filter(q => (pa.dir === 'above') === (q > 0));
  const active = pa.list.filter(a => !a.firedAt), fired = pa.list.filter(a => a.firedAt).slice(-10).reverse();
  const esc = (x) => String(x).replace(/[<>&"]/g, '');
  const row = (a) => {
    const now = paFresh(a.t), gap = now > 0 ? (a.usd / now - 1) * 100 : null;
    return `<div class="pa-row"><span>${tokenLogoHtml(a.t, 16, a.sym)} <b>${esc(a.sym)}</b> ${a.dir === 'above' ? '▲ above' : '▼ below'} <b>${paFmt(a.usd)}</b>${a.firedAt ? ` <span class="ok">· rang ${new Date(a.firedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>` : gap > 9900 ? ` <span class="bad">· far above the price now (${paFmt(now)}), so it won't ring. Was that a price in PLS?</span>` : gap != null ? ` <span class="lg-dim">· now ${paFmt(now)} (${gap >= 0 ? '+' : ''}${gap.toFixed(1)}% away)</span>` : a.firedAt ? '' : ' <span class="lg-dim">· no price right now: it can ring once there is one</span>'}</span>
      <span class="pa-acts">${a.firedAt ? `<button data-pa-rearm="${a.id}" class="lg-link">Set again</button>` : ''}<button data-pa-del="${a.id}" class="pa-x" aria-label="Remove">✕</button></span></div>`;
  };
  const server = typeof srvAlertsHtml === 'function', trouble = server ? srvTrouble() : '';
  const on = server && typeof srvOn === 'function' && srvOn();
  const notif = !server && typeof notifySupported === 'function' && notifySupported() && Notification.permission !== 'granted';
  const input = $('pa-usd'), same = input?.dataset.token === t;
  const draft = same ? input.value : '', focused = same && document.activeElement === input;
  const top = el.querySelector('.al-card')?.scrollTop || 0;
  const left = el.querySelector('.al-toks')?.scrollLeft || 0;
  // the price alert comes first: it's what most people open this for (it used to sit almost two phone screens down)
  const where = (n) => `<section class="al-step al-where"><h3><i>${n}</i> Where should ${on || !server ? 'alerts' : 'we send them'}${on || !server ? ' go' : ''}?</h3>
      ${server ? srvAlertsHtml({ prefs: false }) : ''}
      <label class="srv-chk al-sound"><input type="checkbox" data-pa-sound ${state.sonarEnabled ? 'checked' : ''}> <span>Play a sound in the app when something happens</span></label>
      ${notif ? '<p class="lg-dim"><button data-pa-notif class="lg-link">Turn on phone notifications</button> so alerts show even when you\'re in another app.</p>' : ''}
    </section>`;
  const what = (n) => `<section class="al-step al-what"><h3><i>${n}</i> What else should we tell you about?</h3>
      ${on ? srvPrefsHtml() : server ? srvWishHtml() : '<p class="lg-dim">Price alerts ring while Garage369 is open.</p>'}
    </section>`;
  el.innerHTML = `<div class="wm-card how-card al-card">
    <div class="how-head"><h2>${ico('bell')} Alerts</h2><button data-pa-close class="how-x" aria-label="Close">✕</button></div>
    <p class="how-intro">Get told when something you care about happens, even with Garage369 closed.</p>
    <section class="al-step"><h3><i>1</i> Price alerts</h3>
      <div class="al-toks no-scrollbar"><button data-pa-any class="${pa.find ? 'on' : ''}" aria-expanded="${!!pa.find}">Any token</button>${toks.map(x => { const a = x.address.toLowerCase(); return `<button data-pa-tok="${a}" class="${a === t ? 'on' : ''}">${tokenLogoHtml(a, 16, x.symbol)}${esc(x.symbol)}</button>`; }).join('')}</div>
      <div id="pa-find"></div>
      <div class="pa-box">
        <div class="lg-row">${tokenLogoHtml(t, 22, sym)}<b>${esc(sym)}</b><span data-pa-price>${px > 0 ? `now ${paFmt(px)}` : 'price loading…'}</span></div>
        <div class="pa-dir"><button data-pa-dir="below" class="${pa.dir === 'below' ? 'on' : ''}">▼ Falls below</button><button data-pa-dir="above" class="${pa.dir === 'above' ? 'on' : ''}">▲ Rises above</button></div>
        <div class="lg-buy"><label>$<input id="pa-usd" aria-label="Alert price in US dollars" type="number" inputmode="decimal" step="any" min="0" placeholder="price"></label>
          <div class="lg-q">${quick.map(q => `<button data-pa-q="${q}">${q > 0 ? '+' : ''}${q}%</button>`).join('')}</div>
          <button data-pa-add class="lg-go buy" ${px > 0 ? '' : 'disabled'}>Add alert</button></div>
        ${pa.guess && pa.guess.t === t ? `<div class="pa-ask" role="alert"><p>${esc(pa.guess.text)}</p>${pa.guess.usd ? `<button data-pa-guess class="wm-sec">Use ${paFmt(pa.guess.usd)}</button>` : ''}</div>` : ''}
      </div>
      ${active.length ? `<h4 class="pa-h">Waiting (${active.length})</h4>${active.map(row).join('')}` : '<p class="lg-dim">No price alerts set yet. You can also tap the chart at any price to set one there.</p>'}
      ${active.length && trouble ? `<p class="pa-ask" role="status">${trouble}</p>` : on && active.length && !srvPrefs().price ? '<p class="pa-ask" role="status">“My price alerts” is switched off below, so these won\'t ring.</p>' : on && active.length ? `<p class="ok">✓ ${active.length === 1 ? 'It reaches' : 'They reach'} you on ${[srv.status.push && 'your phone', srv.status.telegram && 'Telegram'].filter(Boolean).join(' and ')}, even with Garage369 closed.</p>` : ''}
      ${fired.length ? `<h4 class="pa-h">Already rang</h4>${fired.map(row).join('')}` : ''}
    </section>
    ${on || !server ? what(2) + where(3) : where(2) + what(3)}
    <p class="how-foot">${on ? (trouble ? '' : 'Garage369\'s server checks your alerts every 5 minutes.') : 'Until a phone or Telegram is linked, alerts are only checked while Garage369 is open.'} Each price alert rings once. Prices are in US dollars. Alerts tell you what happened or what your own plan says; they're not financial advice.</p></div>`;
  if (pa.find) $('pa-find').replaceWith(pa.find);              // the search box itself is kept, so a refresh never wipes what's being typed
  const next = $('pa-usd');
  next.dataset.token = t;
  next.value = draft;
  if (focused) next.focus({preventScroll:true});
  el.querySelector('.al-card').scrollTop = top;
  el.querySelector('.al-toks').scrollLeft = left;
}
// Any PulseChain token: the same search, with the same warnings, as the Tokens page. The one picked joins your list.
function paFind() {
  if (pa.find) { pa.find = null; return paRender(); }
  const el = document.createElement('div'); el.className = 'pa-find';
  el.innerHTML = '<input class="rp-tokq" type="search" autocomplete="off" maxlength="60" placeholder="Search a name, or paste 0x…" aria-label="Find any PulseChain token for a price alert"><div></div>';
  const [q, box] = el.children; let timer = 0;
  const pick = async (a) => {
    a = a.toLowerCase(); box.textContent = 'Adding it…';
    const ok = await tokenListAdd(a).catch(() => false); if (pa.find !== el) return;
    if (!ok) { box.textContent = ''; return; }
    pa.t = a; pa.find = null; paRender();
    await syncDexScreenerPrices().catch(() => {}); paRender();
  };
  q.addEventListener('input', () => {
    clearTimeout(timer); const v = q.value.trim();
    if (/^0x[0-9a-f]{40}$/i.test(v)) return pick(v);
    if (v.length < 2 || /^0x/i.test(v)) { box.textContent = ''; return; }
    timer = setTimeout(() => runTokenSearch(v, box), 350);
  });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const b = box.querySelector('[data-pick]'); if (b) pick(b.dataset.pick); } });
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (b) pick(b.dataset.pick); });
  pa.find = el; paRender(); q.focus({ preventScroll: true });
}
function openPriceAlerts(to, tok) {   // opens at the price box; to: 'where' = linking a phone or Telegram (asked for elsewhere, like the whale report)
  srvBot();                            // the Telegram button needs the bot's name: asked for here, not at every visit
  let el = $('pa-sheet');
  if (!el) {
    el = document.createElement('div'); el.id = 'pa-sheet'; el.className = 'ps-modal';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Alerts');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-pa-close]')) return closePriceAlerts();
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      const t = pa.t || state.selectedAddress.toLowerCase(), px = paFresh(t);
      if (b.hasAttribute('data-pa-any')) return paFind();
      if (b.dataset.paTok) { pa.t = b.dataset.paTok; pa.find = null; return paRender(); }
      if (b.dataset.paDir) { pa.dir = b.dataset.paDir; return paRender(); }
      if (b.dataset.paQ) { if (px > 0) $('pa-usd').value = String(+(px * (1 + Number(b.dataset.paQ) / 100)).toPrecision(4)); return; }
      if (b.hasAttribute('data-pa-add')) return paAsk(t, pa.dir, Number($('pa-usd')?.value));
      if (b.hasAttribute('data-pa-guess')) { const usd = pa.guess?.usd; pa.guess = null; paAdd(t, pa.dir, usd); return paRender(); }
      if (b.dataset.paDel) { paReload(); pa.list = pa.list.filter(a => a.id !== b.dataset.paDel); paSave(); paRenderButton(); return paRender(); }
      if (b.dataset.paRearm) return paRearm(b.dataset.paRearm);
      if (b.hasAttribute('data-pa-notif') && typeof enablePhoneAlerts === 'function') return enablePhoneAlerts().then(paRender);
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'pa-usd') el.querySelector('[data-pa-add]')?.click(); });
    el.addEventListener('change', (e) => { if (e.target.hasAttribute && e.target.hasAttribute('data-pa-sound')) { state.sonarEnabled = !!e.target.checked; saveState(); if (state.sonarEnabled) playSonarPing(); } });
  }
  el.replaceChildren();
  pa.guess = null; pa.find = null; pa.t = tok || state.selectedAddress.toLowerCase();   // start on the token asked for, or the one on the chart
  el.classList.remove('hidden'); document.body.classList.add('welcome-open');
  paRender();
  el.scrollTop = 0;
  if (to === 'where') el.querySelector(srvOn() ? '.al-what' : '.al-where')?.scrollIntoView({ block: 'start' });
  const chips = el.querySelector('.al-toks'), on = chips?.querySelector('.on'); if (on && on.offsetLeft - chips.offsetLeft + on.offsetWidth > chips.clientWidth) chips.scrollLeft = on.offsetLeft - chips.offsetLeft - 60;   // the token in question is on screen, however long the list
}
function closePriceAlerts() {
  $('pa-sheet')?.classList.add('hidden');
  if (!document.querySelector('.ps-modal:not(.hidden), #welcome-modal:not(.hidden)')) document.body.classList.remove('welcome-open');
}
function bindPriceAlerts() {
  paLoad(); paRenderButton();
  $('price-alert-btn')?.addEventListener('click', () => openPriceAlerts(true));
  $('sonar-toggle-btn')?.addEventListener('click', () => openPriceAlerts());   // the header's Alerts
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('pa-sheet') && !$('pa-sheet').classList.contains('hidden')) closePriceAlerts(); });
  setInterval(() => {
    paCheck();
    if (!document.hidden && $('pa-usd') && $('pa-sheet')?.classList.contains('hidden') === false) {
      const fresh = paFresh(pa.t);
      const add = $('pa-sheet').querySelector('[data-pa-add]');
      if (add) add.disabled = !(fresh > 0);
      const label = $('pa-sheet').querySelector('[data-pa-price]');
      if (label) label.textContent = fresh > 0 ? 'now ' + paFmt(fresh) : 'Waiting for a fresh price';
    }
  }, 10000);
  setTimeout(() => paCheck(), 4000);
  window.addEventListener('storage', (e) => { if (e.key === PA_KEY) { paReload(); paRenderButton(); paRender(); } });   // changed in another tab
}
if (typeof module !== 'undefined') module.exports = { paDue, paPlsGuess };
