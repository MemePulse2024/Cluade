// =========================================================================
// 14. UI: the "More" menu (a sheet that slides up on phones, a drop-down on desktop). Its items are stand-ins
//     for the header buttons that are tucked away, so every original button keeps working exactly as before.
// =========================================================================
const MENU_ITEMS = [
  { id: 'open-backtest-modal-btn', icon: 'backtest' }, { id: 'league-btn', icon: 'league' }, { id: 'hdr-wallet-btn', icon: 'wallet' },
  { id: 'sonar-toggle-btn', icon: 'bell' }, { id: 'view-btn', icon: 'eye' }, { id: 'text-btn', icon: 'text' }, { id: 'open-log-modal-btn', icon: 'log' },
  { id: 'how-btn', icon: 'book' }, { id: 'guide-btn', icon: 'help' }, { id: 'install-btn', icon: 'install' }, { id: 'support-btn', icon: 'heart' },
];
const isPhoneLayout = () => matchMedia('(max-width: 1023px)').matches;

function menuLabel(btn) {
  return btn.textContent.replace(/\s+/g, ' ').replace(/^[^\w(]+/u, '').trim();      // drop the original emoji
}
function renderMenu() {
  const el = $('ps-menu'); if (!el) return;
  const phone = isPhoneLayout();
  const items = MENU_ITEMS.map(it => ({ ...it, btn: $(it.id) }))
    .filter(it => it.btn && !it.btn.classList.contains('hidden') && (phone || it.btn.classList.contains('hdr-d')));
  el.querySelector('.psm-list').innerHTML = items.map(it =>
    `<button role="menuitem" data-menu-for="${it.id}" class="psm-item"><span class="psm-ico" aria-hidden="true">${ico(it.icon)}</span><span>${menuLabel(it.btn).replace(/[<>&]/g, '')}</span></button>`).join('');
}
function openMenu() {
  let el = $('ps-menu');
  if (!el) {
    el = document.createElement('div'); el.id = 'ps-menu'; el.className = 'hidden';
    el.innerHTML = '<div class="psm-panel" role="menu" aria-label="More"><div class="psm-grip" aria-hidden="true"></div><div class="psm-list"></div></div>';
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      const it = e.target.closest('[data-menu-for]');
      if (it) { const id = it.dataset.menuFor; closeMenu(); setTimeout(() => $(id)?.click(), 0); return; }
      if (e.target === el) closeMenu();
    });
  }
  renderMenu();
  const phone = isPhoneLayout();
  el.classList.toggle('psm-sheet', phone); el.classList.toggle('psm-drop', !phone);
  if (!phone) {
    const r = $('menu-btn').getBoundingClientRect(), panel = el.querySelector('.psm-panel');
    panel.style.top = `${r.bottom + 8}px`; panel.style.right = `${Math.max(8, innerWidth - r.right)}px`;
  } else el.querySelector('.psm-panel').style.cssText = '';
  el.classList.remove('hidden');
  $('menu-btn')?.setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => el.classList.add('open'));
  el.querySelector('.psm-item')?.focus({ preventScroll: true });
}
function closeMenu() {
  const el = $('ps-menu'); if (!el || el.classList.contains('hidden')) return;
  el.classList.remove('open'); $('menu-btn')?.setAttribute('aria-expanded', 'false');
  setTimeout(() => el.classList.add('hidden'), 180);
}
// Rows you can swipe sideways: fade the edge that has more behind it (css [data-edge]), so a cut-off button looks like "more", not like a mistake.
const EDGE_ROWS = '.trade-chart-tools, #tok-switch, #wallet-tabs, .al-toks';
function edgeHint(el) {
  const left = el.scrollLeft > 4, right = el.scrollWidth - el.clientWidth - el.scrollLeft > 4, v = (left ? 'l' : '') + (right ? 'r' : '');
  if (el.dataset.edge !== v) el.dataset.edge = v;
}
const edgeHints = () => { if (!document.hidden && isPhoneLayout()) document.querySelectorAll(EDGE_ROWS).forEach((el) => { if (el.clientWidth) edgeHint(el); }); };
function bindUi() {
  document.addEventListener('scroll', (e) => { if (e.target.matches?.(EDGE_ROWS)) edgeHint(e.target); }, { capture: true, passive: true });
  document.addEventListener('click', (e) => { const b = e.target.closest('#wallet-tabs button, .trade-chart-tools > div > button'); if (!b || !isPhoneLayout()) return; const row = b.closest(EDGE_ROWS), r = row.getBoundingClientRect(), x = b.getBoundingClientRect(); if (x.left < r.left + 36 || x.right > r.right - 36) row.scrollBy({ left: x.left + x.width / 2 - r.left - r.width / 2, behavior: 'smooth' }); });   // a half-hidden button comes into full view
  edgeHints(); setInterval(edgeHints, 1500);   // the rows fill in as prices arrive
  $('menu-btn')?.addEventListener('click', () => ($('ps-menu') && !$('ps-menu').classList.contains('hidden') ? closeMenu() : openMenu()));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
    const el = $('ps-menu');
    if (el && !el.classList.contains('hidden') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const its = [...el.querySelectorAll('.psm-item')], i = its.indexOf(document.activeElement);
      its[(i + (e.key === 'ArrowDown' ? 1 : -1) + its.length) % its.length]?.focus(); e.preventDefault();
    }
  });
  addEventListener('resize', () => closeMenu(), { passive: true });
  // Esc closes the older full-screen windows too (through their own ✕ buttons, so they tidy up as usual)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    for (const [m, x] of [['trade-log-modal', 'close-log-modal-btn'], ['backtest-modal', 'close-backtest-modal-btn']]) {
      const el = $(m); if (el && !el.classList.contains('hidden')) { ($(x) || { click: () => el.classList.add('hidden') }).click(); return; }
    }
  });
}

// ---------- gentle motion: popups glide in when they open (nothing for people who ask for reduced motion) ----------
function bindMotion() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const play = (el) => { el.classList.remove('m-open'); void el.offsetWidth; el.classList.add('m-open'); clearTimeout(el.__mo); el.__mo = setTimeout(() => el.classList.remove('m-open'), 420); };
  const watch = (el) => {
    if (el.__mw) return; el.__mw = true;
    let hidden = el.classList.contains('hidden');
    new MutationObserver(() => { const h = el.classList.contains('hidden'); if (hidden && !h) play(el); hidden = h; }).observe(el, { attributes: true, attributeFilter: ['class'] });
  };
  for (const id of ['backtest-modal', 'trade-log-modal']) { const el = $(id); if (el) watch(el); }
  document.querySelectorAll('.ps-modal').forEach(watch);
  // popups made later (League, alerts, Backtest Machine, …) are added to the page when first opened
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains('ps-modal')) { watch(n); if (!n.classList.contains('hidden')) play(n); } })
    .observe(document.body, { childList: true });
}

// ---------- this token's tested signals, in one line above the chart (PUL-41) ----------
// Trend Shield (up or down, and where it stands right now) and the Trend Score, from the same data as the Signals tab.
// Tap it for the Signals tab. Hidden for tokens the signals don't cover.
// Unverified tokens can reuse the ticker of a tracked asset.
function officialTokenScore(low) {
  const token = DEFAULT_TOKENS.find(t => t.address.toLowerCase() === low);
  if (!token || typeof tsc === 'undefined') return null;
  const score = tsc.days?.[lastCompletedDay()]?.[token.symbol]?.score;
  return Number.isFinite(score) && score >= 0 && score <= 1 ? score : null;
}
function renderTokSignal() {
  const el = $('tok-signal'); if (!el) return;
  const low = String(state.selectedAddress || '').toLowerCase();
  const r = typeof shield !== 'undefined' ? shield.res[low] : null, lv = typeof liveNow !== 'undefined' && signalFresh(liveNow.rows[low]) ? liveNow.rows[low] : null;
  const on = r && r.ready && !r.loading ? r.on : lv && lv.shield_official != null ? lv.shield_official : null;
  const score = officialTokenScore(low);
  if (on == null && score == null) { el.classList.add('hidden'); return; }
  const gap = lv && lv.line_usd > 0 && lv.close_usd > 0 ? (lv.close_usd / lv.line_usd - 1) * 100 : null;
  const flip = lv && lv.shield_live != null && on != null && lv.shield_live !== on;
  const html = `${on == null ? '' : `<span class="chip ${on ? 'up' : 'down'}">${on ? '▲ Uptrend' : '▼ Downtrend'}</span>`}${gap != null ? `<span class="now">${flip ? `could turn ${lv.shield_live ? 'up' : 'down'} at today's close` : `now ${gap >= 0 ? '+' : ''}${gap.toFixed(0)}% from its line`}</span>` : ''}${score != null ? `<span class="chip ts" title="Trend Score: out of 2,640 trend-following settings tested on this token, the share holding it at the last daily close. Not a chance of a rise.">${Math.round(score * 100)}% held at daily close</span>` : ''}<span class="go">Signals ›</span>`;
  if (el.__h !== html) { el.__h = html; el.innerHTML = html; }
  el.classList.remove('hidden');
  if (!el.dataset.b) { el.dataset.b = '1'; el.addEventListener('click', () => setMobileTab('signals')); }
}
if (typeof window !== 'undefined') { setInterval(() => { if (document.hidden) return; try { renderTokSignal(); } catch (_) {} }, 4000); setInterval(() => { const el = $('tok-switch'); if (!document.hidden && el && el.clientWidth && el.dataset.at !== String(state.selectedAddress || '').toLowerCase()) try { renderTokSwitch(); } catch (_) {} }, 400); }

// ---------- the token picker above the chart: one tap to trade another token (phones; desktop has the list) ----------
function renderTokSwitch() {
  const el = $('tok-switch'); if (!el) return;
  const sel = String(state.selectedAddress || '').toLowerCase();
  const html = state.tokens.map((t) => {
    const low = t.address.toLowerCase(), dc = displayChange24h(low, state.tradeCurrency, state.usdPick), chg = dc ? dc.pct : 0;
    const unit = dc && dc.basis === 'USD' && !state.usdPick ? ' $' : '', tip = dc ? `24h change ${dc.basis === 'USD' ? 'in US dollars' : `against ${dc.basis}`}` : '';
    return `<button type="button" role="tab" aria-selected="${low === sel}" data-ts-addr="${t.address}" class="tsw ${low === sel ? 'on' : ''}">${tokenLogoHtml(low, 18, t.symbol)}<b>${t.symbol}</b>${dc ? `<i class="${chg >= 0 ? 'up' : 'dn'}" title="${tip}">${chg >= 0 ? '+' : ''}${chg.toFixed(1)}%${unit}</i>` : ''}</button>`;
  }).join('') + '<button type="button" data-ts-more class="tsw more" title="Search or add any PulseChain token">＋ More</button>';
  const same = el.__h === html; if (!same) { el.__h = html; el.innerHTML = html; }
  // bring the chosen token into view, once per choice (a price refresh must not pull the row back while someone is scrolling it)
  // just before the screen is drawn: measuring here, between two rounds of drawing, made the browser lay the whole page out twice
  if (el.dataset.at !== sel) requestAnimationFrame(() => {
    const on = el.querySelector('.tsw.on');
    if (on && el.clientWidth && el.dataset.at !== on.dataset.tsAddr.toLowerCase()) { el.dataset.at = on.dataset.tsAddr.toLowerCase(); el.scrollLeft += on.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - on.offsetWidth) / 2; }
  });
  if (same) return;
  if (!el.dataset.b) {
    el.dataset.b = '1';
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ts-addr]');
      if (b) { selectCoin(b.getAttribute('data-ts-addr')); return; }
      if (e.target.closest('[data-ts-more]')) { setMobileTab('markets'); setTimeout(() => $('custom-token-input')?.focus(), 150); }
    });
  }
}
