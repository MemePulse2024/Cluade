// WINDOWS: what every pop-up window shares. The phone's Back button closes the open window instead of leaving the site,
// the Tab key stays inside it, and closing it puts the keyboard back on the button that opened it. Each window still opens and closes itself;
// this only watches which one is on top.
const WIN_SEL = '.ps-modal:not(.hidden), #how-modal:not(.hidden), #trade-log-modal:not(.hidden), #backtest-modal:not(.hidden), .rv-sheet, dialog[open]:not(.rv-sheet), #ps-menu.open:not(.hidden), #welcome-modal:not(.hidden), w3m-modal.open';   // the last one is WalletConnect's own sheet (js/24b)
const win = { mine: false, base: '', el: null, from: null, tap: null, jump: null };
const winDraws = (el) => !!(el && el.isConnected && el.getClientRects().length);
const winShown = (el) => (el.id !== 'welcome-modal' || (typeof welcomeAccepted === 'function' && welcomeAccepted())) && !!(el.offsetWidth || el.offsetHeight);   // the first notice itself can't be closed with Back
// The same button after a list was drawn again (prices do that every few seconds): found by its id or its data- marks.
function winTwin(el) {
  if (!el || winDraws(el)) return el;
  const marks = [...el.attributes].filter((a) => a.name.startsWith('data-') && a.value.length < 90).map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
  return el.id ? document.getElementById(el.id) : marks ? [...document.querySelectorAll(el.tagName + marks)].find(winDraws) : null;
}
function winTop() {
  const all = [...document.querySelectorAll(WIN_SEL)].filter(winShown), z = (el) => (el.tagName === 'DIALOG' ? 1e9 : Number(getComputedStyle(el).zIndex) || 0);
  return all.reduce((a, el) => (!a || z(el) >= z(a) ? el : a), null) || (typeof cfs !== 'undefined' && cfs.on ? document.body : null);   // or the chart, full screen
}
function winSync() {
  const el = winTop();
  if (el && !win.mine) { win.base = location.href; if (document.body.dataset.mtab === 'trade') history.replaceState({ ...(history.state || {}), home: 1 }, ''); history.pushState({ win: 1 }, ''); win.mine = true; }
  else if (!el && win.mine) { const n = win.part ? 2 : 1; win.mine = win.part = false; if (history.state && history.state.win) { win.own = true; history.go(-n); } }     // closed with its own button: take our steps back out again
  if (el) {   // a part opened inside it gets a step of its own, made while the tap still counts: phones skip steps no tap made
    const part = !!winPart(el);
    if (part && !win.part) { history.pushState({ win: 1, part: 1 }, ''); win.part = true; }
    else if (!part && win.part) { win.part = false; if (history.state && history.state.part) { win.own = true; history.back(); } }
  }
  if (el === win.el) return;
  if (el && el !== document.body) {
    const own = el.tagName === 'W3M-MODAL';                                 // it looks after its own keyboard
    if (!win.el) win.from = winDraws(win.tap) && !el.contains(win.tap) ? win.tap : document.activeElement;   // most windows have moved the keyboard inside by now
    if (!own && !el.hasAttribute('role') && el.tagName !== 'DIALOG') { el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); }
    if (!own && !el.contains(document.activeElement)) { el.tabIndex = -1; el.focus({ preventScroll: true }); }
  } else if (!el && win.from) { const at = document.activeElement; if (!at || at === document.body || !winDraws(at) || (win.el && win.el.contains(at))) winTwin(win.from)?.focus({ preventScroll: true }); win.from = null; }
  win.el = el;
}
// Back from Tokens, Alerts or Wallet goes to Trade first, not off the site. One step is kept while another page than Trade is open.
function winPage(from, to) {
  if (!win.bound) return;
  // a window that closed by going to another page (Menu, Wallet): its step becomes the page's step, so Back never does nothing
  if (from === 'trade' && to !== 'trade' && !win.page && win.mine && !win.part && !winTop() && history.state && history.state.win) { history.replaceState({ page: 1 }, ''); win.mine = false; win.page = true; return; }
  if (from === 'trade' && to !== 'trade' && !win.page) { history.replaceState({ ...(history.state || {}), home: 1 }, ''); history.pushState({ page: 1 }, ''); win.page = true; }   // home: the mark Back comes back to
  // back on Trade: take the step out again, a moment later and only if nothing else (a link, another page) came straight after
  else if (to === 'trade' && win.page) setTimeout(() => { if (!win.page || document.body.dataset.mtab !== 'trade' || win.mine) return; win.page = false; if (history.state && history.state.page) history.back(); }, 80);
}
// "See it" jumps far down the Trade page: Back returns to where you were reading, instead of leaving the site.
function winJump() {
  if (!win.bound || win.mine || win.page || win.jump != null) return;
  win.jump = scrollY; history.replaceState({ ...(history.state || {}), home: 1 }, ''); history.pushState({ jump: 1 }, '');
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
    if (win.jump != null && !win.page && h.home && !h.jump) { const y = win.jump; win.jump = null; if (document.body.dataset.mtab === 'trade') { window.scrollTo(0, y); $('tok-warn')?.focus({ preventScroll: true }); } return; }
    if (win.page && (h.home || h.page)) { if (h.home) win.page = false; setMobileTab('trade'); }   // h.page: back from a link opened on another page
    return;
  }
  win.mine = false;
  if (location.href !== win.base) return void setTimeout(winSync, 80);        // not Back: a link moved the page on
  const el = winTop(), full = !!document.querySelector('.rp-fson');
  toastHide();
  const over = el && el !== document.body && [...document.querySelectorAll(WIN_SEL)].filter(winShown).length > 1 && el.querySelector('[aria-label="Close"], [data-x]');
  if (el && el.dismiss) el.dismiss();
  else if (el && el.tagName === 'W3M-MODAL') { try { wc.kit.close(); } catch (_) {} }
  else if (el && el.tagName === 'DIALOG') el.close();                         // Year Run, Wallet DNA
  else if (over) over.click();                                                // a window on top of another (Alerts over a finished test): Escape would shut both
  else if (el) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    if (!full && el !== document.body && el.isConnected && winTop() === el) (el.querySelector('[aria-label="Close"], [data-x]') || { click: () => el.classList.add('hidden') }).click();
  }
  setTimeout(winSync, 80);
}
function winTab(e) {
  if (e.key !== 'Tab') return;
  const top = winTop(), el = top && top !== document.body ? top : document.querySelector('#welcome-modal:not(.hidden)'); if (!el) return;
  const all = [...el.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex="0"]')].filter((x) => !x.disabled && x.tabIndex >= 0 && (x.checkVisibility ? x.checkVisibility({ checkVisibilityCSS: true }) : x.offsetParent !== null)); if (!all.length) return;
  const at = document.activeElement, first = all[0], last = all[all.length - 1];
  if (!el.contains(at) || (e.shiftKey ? at === first || at === el : at === last)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
}
function bindWindows() {
  win.mine = !!(history.state && history.state.win); win.part = !!(history.state && history.state.part);                          // reloaded with a window open: that window is gone now
  win.base = location.href; win.page = !!(history.state && history.state.page); win.jump = history.state && history.state.jump ? 0 : null; win.bound = true;
  addEventListener('popstate', winBack);
  document.addEventListener('click', (e) => { const b = !win.el && e.target.closest?.('button, a, summary, input, select, [tabindex]'); if (b && winDraws(b)) win.tap = b; }, true);
  document.addEventListener('keydown', winTab);
  for (const ev of ['click', 'keyup']) document.addEventListener(ev, () => setTimeout(winSync, 60), true);
  setInterval(winSync, 1000); winSync();
}
