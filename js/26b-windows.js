// WINDOWS: what every pop-up window shares. The phone's Back button closes the open window instead of leaving the site,
// and the Tab key stays inside it. Each window still opens and closes itself; this only watches which one is on top.
const WIN_SEL = '.ps-modal:not(.hidden), #how-modal:not(.hidden), #trade-log-modal:not(.hidden), #backtest-modal:not(.hidden), .rv-sheet, #ps-menu:not(.hidden)';
const win = { mine: false, base: '', el: null, from: null };
const winShown = (el) => el.id !== 'welcome-modal' && !!(el.offsetWidth || el.offsetHeight);
function winTop() {
  const all = [...document.querySelectorAll(WIN_SEL)].filter(winShown), z = (el) => (el.tagName === 'DIALOG' ? 1e9 : Number(getComputedStyle(el).zIndex) || 0);
  return all.reduce((a, el) => (!a || z(el) >= z(a) ? el : a), null) || (typeof cfs !== 'undefined' && cfs.on ? document.body : null);   // or the chart, full screen
}
function winSync() {
  const el = winTop();
  if (el && !win.mine) { win.base = location.href; history.pushState({ win: 1 }, ''); win.mine = true; }
  else if (!el && win.mine) { const n = win.part ? 2 : 1; win.mine = win.part = false; if (history.state && history.state.win) { win.own = true; history.go(-n); } }     // closed with its own button: take our steps back out again
  if (el) {   // a part opened inside it gets a step of its own, made while the tap still counts: phones skip steps no tap made
    const part = !!winPart(el);
    if (part && !win.part) { history.pushState({ win: 1, part: 1 }, ''); win.part = true; }
    else if (!part && win.part) { win.part = false; if (history.state && history.state.part) { win.own = true; history.back(); } }
  }
  if (el === win.el) return;
  if (el && el !== document.body) {
    if (!win.el) win.from = document.activeElement;
    if (!el.hasAttribute('role') && el.tagName !== 'DIALOG') { el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); }
    if (!el.contains(document.activeElement)) { el.tabIndex = -1; el.focus({ preventScroll: true }); }
  } else if (!el && win.from) { if (win.from.isConnected && (document.activeElement === document.body || !document.activeElement)) win.from.focus({ preventScroll: true }); win.from = null; }
  win.el = el;
}
// Back from Tokens, Alerts or Wallet goes to Trade first, not off the site. One step is kept while another page than Trade is open.
function winPage(from, to) {
  if (!win.bound) return;
  if (from === 'trade' && to !== 'trade' && !win.page) { history.replaceState({ ...(history.state || {}), home: 1 }, ''); history.pushState({ page: 1 }, ''); win.page = true; }   // home: the mark Back comes back to
  // back on Trade: take the step out again, a moment later and only if nothing else (a link, another page) came straight after
  else if (to === 'trade' && win.page) setTimeout(() => { if (!win.page || document.body.dataset.mtab !== 'trade' || win.mine) return; win.page = false; if (history.state && history.state.page) history.back(); }, 80);
}
// Inside the Backtest window: what Back closes before the window itself, like its own Close button. Full screen, Test my trade, Compare…
function winPart(el) {
  if (!el || el.id !== 'rp-modal') return null; if (el.classList.contains('rp-fson')) return () => rpFull(false);
  const b = ['tmt', 'fd', 'bc', 'cmp'].map((k) => el.querySelector(`[data-rpa="${k}-close"]`)).find((x) => x && x.offsetParent);
  return b ? () => b.click() : rp.cmp ? () => { rp.cmp = null; rpRenderCompare(); } : null;   // Compare still counting has no Close button yet
}
// A link followed inside the site also arrives here, without the mark: that is not Back.
function winBack() {
  if (win.own) { win.own = false; return; }                                   // our own step back, not the visitor's
  if (win.part && !(history.state && history.state.part)) {
    win.part = false; toastHide(); const shut = winPart(winTop());
    if (history.state && history.state.win) { if (shut) shut(); return void setTimeout(winSync, 80); }
  }
  if (!win.mine) {
    const h = history.state || {};
    if (win.page && (h.home || h.page)) { if (h.home) win.page = false; setMobileTab('trade'); }   // h.page: back from a link opened on another page
    return;
  }
  win.mine = false;
  if (location.href !== win.base) return void setTimeout(winSync, 80);        // not Back: a link moved the page on
  const el = winTop(), full = !!document.querySelector('.rp-fson');
  toastHide();
  const over = el && el !== document.body && [...document.querySelectorAll(WIN_SEL)].filter(winShown).length > 1 && el.querySelector('[aria-label="Close"], [data-x]');
  if (el && el.dismiss) el.dismiss();
  else if (over) over.click();                                                // a window on top of another (Alerts over a finished test): Escape would shut both
  else if (el) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    if (!full && el !== document.body && el.isConnected && winTop() === el) (el.querySelector('[aria-label="Close"], [data-x]') || { click: () => el.classList.add('hidden') }).click();
  }
  setTimeout(winSync, 80);
}
function winTab(e) {
  const el = e.key === 'Tab' && winTop(); if (!el || el === document.body) return;
  const all = [...el.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex="0"]')].filter((x) => !x.disabled && x.offsetParent !== null); if (!all.length) return;
  const at = document.activeElement, first = all[0], last = all[all.length - 1];
  if (!el.contains(at) || (e.shiftKey ? at === first || at === el : at === last)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
}
function bindWindows() {
  win.mine = !!(history.state && history.state.win); win.part = !!(history.state && history.state.part);                          // reloaded with a window open: that window is gone now
  win.base = location.href; win.page = !!(history.state && history.state.page); win.bound = true;
  addEventListener('popstate', winBack);
  document.addEventListener('keydown', winTab);
  for (const ev of ['click', 'keyup']) document.addEventListener(ev, () => setTimeout(winSync, 60), true);
  setInterval(winSync, 1000); winSync();
}
