// =========================================================================
// 9e. ONE-TAP TRADES: an alert ("TP1 hit", "Stop hit", "Entry reached") opens this page, which shows what the
//     plan says to do and opens the swap on PulseX / Piteas inside the person's own wallet, ready to check and
//     confirm. Garage369 never trades real money and never asks to sign: the wallet does that, with the person.
//     Then "I've done it" updates My Trades. Links look like #act=part|all|buy|view&id=…&k=…&t=…&q=…&s=…
// =========================================================================
const OT_WHY = { tp1: 'TP1 reached', tp2: 'TP2 reached 🎯', stop: 'Stop reached', be: 'Back at your entry', time: 'Max hold time reached', entry: 'Entry price reached', near: 'Near your stop', trend: 'Setup weakening', danger: 'Safety alarm' };
const otEsc = (s) => String(s ?? '').replace(/[<>&"]/g, '');
const otAddr = (a) => (/^0x[0-9a-f]{40}$/i.test(a || '') ? String(a).toLowerCase() : '');
let ot = null;

// Piteas takes an address or a symbol (docs.piteas.io/widget-api). PLS itself goes by its symbol: the address would ask you to pay with wrapped PLS.
const piteasCode = (a) => (!a || a.toLowerCase() === PLS_NATIVE.toLowerCase() ? 'PLS' : a);
// Swap links (pure, tested): sell = token → quote, buy = quote → token. PLS (native) is PulseX's default "from"
// coin, so it's left out of the link rather than sending wrapped PLS.
function otSwapLinks(side, token, quote) {
  const isPls = (a) => !a || a === PLS_NATIVE.toLowerCase();
  const from = side === 'sell' ? token : quote, to = side === 'sell' ? quote : token;
  const qs = (f, t) => [isPls(f) ? '' : `inputCurrency=${f}`, isPls(t) ? '' : `outputCurrency=${t}`].filter(Boolean).join('&');
  return {
    pulsex: `https://app.pulsex.com/swap${qs(from, to) ? '?' + qs(from, to) : ''}`,
    piteas: `https://app.piteas.io/#/swap?inputCurrency=${piteasCode(from)}&outputCurrency=${piteasCode(to)}`,   // same form as the chart's Piteas link
    plsOut: side === 'sell' && isPls(quote),
  };
}

function openOneTap(o) {
  ot = { ...o };
  ot.pos = state.positions.find(p => p.id === o.id) || null;
  ot.plan = o.act === 'buy' ? (state.lineWatch.find(w => (typeof srvPlanId === 'function' && srvPlanId(w) === o.id)) || null) : null;
  ot.t = otAddr(o.t) || (ot.pos && ot.pos.address) || (ot.plan && ot.plan.tLow) || '';
  ot.q = otAddr(o.q) || (ot.pos && (ot.pos.inUsd ? '' : ot.pos.quoteAddress)) || (ot.plan && ot.plan.qLow) || '';
  if (!ot.t) return showToast('That trade link is incomplete');
  ot.done = false;
  let el = $('ot-sheet');
  if (!el) {
    el = document.createElement('div'); el.id = 'ot-sheet'; el.className = 'ps-modal';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Trade now');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-ot-close]')) return closeOneTap();
      const b = e.target.closest('[data-ot]'); if (!b) return;
      const a = b.getAttribute('data-ot');
      if (a === 'done') otDone();
      else if (a === 'chart') { closeOneTap(); selectCoin(ot.t); }
      else if (a === 'copy') { navigator.clipboard?.writeText(b.getAttribute('data-url')).then(() => showToast('Link copied: paste it in your wallet app\'s browser'), () => showToast(b.getAttribute('data-url'))); }
    });
  }
  el.classList.remove('hidden'); document.body.classList.add('welcome-open');
  otRender();
}
function closeOneTap() {
  $('ot-sheet')?.classList.add('hidden');
  if (!document.querySelector('.ps-modal:not(.hidden), #welcome-modal:not(.hidden)')) document.body.classList.remove('welcome-open');
}
function otDone() {
  const p = ot.pos;
  if (ot.act === 'part' && p) { if (!soldHalf(p.id)) return; }
  else if (ot.act === 'all' && p) { if (!closePosition(p.id, OT_WHY[ot.k] || 'Sold')) return; }
  else if (ot.act === 'buy') {
    const w = ot.plan;
    if (w) {
      const entry = posPrice({ address: w.tLow, quoteAddress: w.qLow });
      if (!entry) return showToast('Waiting for a fresh price. Nothing logged.');
      const k = entry / w.entry;
      state.activePosition = { address: w.tLow, quoteAddress: w.qLow, inUsd: false, entryPrice: entry, stopLoss: w.sl * k, origStop: w.sl * k, tp1: w.tp1 * k, tp2: w.tp2 * k, tf: w.tf, grade: w.grade, source: 'ai', lockedAt: Date.now(), hi: entry };
      state.lineWatch = state.lineWatch.filter(x => x !== w);
      saveState(); renderPositions(); drawChartPriceLines();
      showToast(`Tracking ${getTokenMeta(w.tLow).symbol}: alerts at your stop and take-profits`);
    }
  }
  ot.done = true; otRender();
}
function otRender() {
  const el = $('ot-sheet'); if (!el || !ot) return;
  const sym = getTokenMeta(ot.t).symbol || otEsc(String(ot.s || '').split('/')[0]) || 'token';
  const qsym = ot.q ? getQuoteDisplaySymbol(ot.q) : (String(ot.s || '').split('/')[1] || 'USD');
  const side = ot.act === 'buy' ? 'buy' : 'sell';
  const p = ot.pos, frac = Math.round(((p && p.tp1Frac) || 0.5) * 100);
  const what = { part: `${otEsc(sym)} · planned partial sale (${frac}%)`, all: `${otEsc(sym)} · full exit`, buy: `${otEsc(sym)} · planned entry in ${otEsc(qsym)}`, view: `Your ${otEsc(sym)} trade` }[ot.act] || `Your ${otEsc(sym)} trade`;
  const after = { part: 'Recording this moves the tracked stop to entry. Losses are still possible.', all: 'Recording this closes the tracked trade.', buy: 'This is a price alert. No order has been placed.', view: 'These are the levels in your plan.' }[ot.act] || '';
  const L = otSwapLinks(side, ot.t, ot.q || (p && p.quoteAddress) || '');
  const px = p ? posPrice(p) : (ot.q ? getPairSpotPrice(ot.t, ot.q) : getLivePriceUsd(ot.t));
  const lv = p ? { e: p.entryPrice, s: p.stopLoss, t1: p.tp1, t2: p.tp2 } : ot.plan ? { e: ot.plan.entry, s: ot.plan.sl, t1: ot.plan.tp1, t2: ot.plan.tp2 } : null;
  const sf = typeof safetyOf === 'function' ? safetyOf(ot.t) : null;
  const warn = sf && sf.level === 'DANGER' && side === 'buy' ? `<p class="ot-warn">⚠ Safety alarm on ${otEsc(sym)}: ${otEsc(sf.reasons[0])}. This token has a safety warning.</p>` : '';
  const away = typeof mainElsewhere === 'function' ? mainElsewhere(ot.t) : '', first = away ? L.piteas : L.pulsex;   // PulseX may have almost none of it
  const mobile = typeof isMobileDevice === 'function' && isMobileDevice();
  const inWallet = !!window.ethereum || (typeof connect !== 'undefined' && connect.providers.length > 0);   // already inside a wallet's browser
  const wallets = mobile && !inWallet && typeof WALLET_APPS !== 'undefined'
    ? `<p class="lg-dim">Open it inside your wallet app (where you can confirm the swap):</p>
       <div class="ot-wallets">${WALLET_APPS.map(w => `<a class="cs-wallet" href="${w.link(first)}" rel="noopener">${w.name} <span class="cs-go">↗</span></a>`).join('')}
       <button data-ot="copy" data-url="${first}" class="cs-wallet">Internet Money / other: 📋 copy link</button></div>` : '';
  const hasRecord = ot.act === 'buy' ? !!ot.plan : !!p;
  const doneLabel = { part: `✓ I sold ${frac === 50 ? 'half' : frac + '%'}`, all: '✓ I sold it', buy: '✓ I bought it: track it' }[ot.act];
  el.innerHTML = `<div class="wm-card how-card">
    <div class="how-head"><h2>${ico('bolt')} ${otEsc(OT_WHY[ot.k] || 'Trade now')}</h2><button data-ot-close class="how-x" aria-label="Close">✕</button></div>
    ${ot.done ? `<p class="ot-big">✅ Done. My Trades is up to date.</p><div class="ot-row"><button data-ot="chart" class="wm-sec">Open the chart</button><button data-ot-close class="wm-pri">Close</button></div>` : `
    <p class="ot-big">${tokenLogoHtml(ot.t, 28)} ${what}</p>
    <p class="how-intro">${after}${px > 0 ? ` Price now: <b>${ot.q ? formatPrice(px) + ' ' + otEsc(qsym) : '$' + formatPrice(px)}</b>.` : ''}</p>
    ${lv ? `<div class="ot-lv"><span>Entry <b>${formatPrice(lv.e)}</b></span><span>Stop <b>${formatPrice(lv.s)}</b></span><span>TP1 <b>${formatPrice(lv.t1)}</b></span><span>TP2 <b>${formatPrice(lv.t2)}</b></span></div>` : ''}
    ${warn}
    ${ot.act !== 'view' ? `<h3 class="pa-h">1 · Swap in your wallet</h3>
    ${away ? `<p class="ot-warn">${otEsc(sym)} mostly trades on ${otEsc(away)}. PulseX's own pools hold little of it, so you could get far less there. Piteas looks across several exchanges.</p>` : ''}
    <div class="ot-row">${(away ? [['Open Piteas', L.piteas], ['PulseX', L.pulsex]] : [['Open PulseX', L.pulsex], ['Piteas', L.piteas]]).map(([n, u], i) => `<a class="${i ? 'wm-sec' : 'wm-pri'} ot-a" href="${u}" target="_blank" rel="noopener">${n} ↗</a>`).join('')}</div>
    ${L.plsOut ? '<p class="lg-dim">Pick <b>PLS</b> as the coin to receive.</p>' : ''}
    ${wallets}
    <p class="lg-dim">Check the amount and the price impact in your wallet before you confirm. If the price has moved a lot, it's fine to wait.</p>
    <h3 class="pa-h">2 · Done? Update My Trades</h3>
    ${hasRecord ? `<button data-ot="done" class="wm-pri ot-done">${doneLabel}</button>` : `<p class="lg-dim">This trade is tracked on another device: mark it done there.</p>`}` : `<div class="ot-row"><button data-ot="chart" class="wm-pri">Open the chart</button></div>`}`}
    <p class="how-foot">Garage369 never trades for you and never touches your money: the swap happens in your own wallet, only when you confirm it. Information, not financial advice.</p></div>`;
}
// Opened from an alert link (#act=…), or from a trade card's ⚡ button.
function otFromHash() {
  const h = location.hash; if (!h.startsWith('#act=')) return false;
  const q = new URLSearchParams(h.slice(1));
  history.replaceState(null, '', location.pathname + location.search);
  const act = q.get('act');
  if (!['part', 'all', 'buy', 'view'].includes(act)) return false;
  openOneTap({ act, id: q.get('id') || '', k: q.get('k') || '', t: q.get('t'), q: q.get('q'), s: q.get('s') });
  return true;
}
function bindOneTap() {
  bindGuideLink(otFromHash, 1200);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('ot-sheet') && !$('ot-sheet').classList.contains('hidden')) closeOneTap(); });
}
if (typeof module !== 'undefined') module.exports = { otSwapLinks };
