// =========================================================================
// 14. UI: the "More" menu (a sheet that slides up on phones, a drop-down on desktop). Its items are stand-ins
//     for the header buttons that are tucked away, so every original button keeps working exactly as before.
// =========================================================================
const MENU_ITEMS = [
  { id: 'open-backtest-modal-btn', icon: 'backtest' }, { id: 'league-btn', icon: 'league' }, { id: 'hdr-wallet-btn', icon: 'wallet' },
  { id: 'sonar-toggle-btn', icon: 'bell' }, { id: 'view-btn', icon: 'eye' }, { id: 'open-log-modal-btn', icon: 'log' },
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
function bindUi() {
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
    for (const [m, x] of [['trade-log-modal', 'close-log-modal-btn'], ['backtest-modal', 'close-backtest-modal-btn'], ['wallet-modal', 'close-wallet-modal-btn']]) {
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
  for (const id of ['backtest-modal', 'wallet-modal', 'trade-log-modal']) { const el = $(id); if (el) watch(el); }
  document.querySelectorAll('.ps-modal').forEach(watch);
  // popups made later (League, alerts, Backtest Machine, …) are added to the page when first opened
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains('ps-modal')) { watch(n); if (!n.classList.contains('hidden')) play(n); } })
    .observe(document.body, { childList: true });
}
