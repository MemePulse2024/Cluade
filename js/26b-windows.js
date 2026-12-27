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
  else if (!el && win.mine) { win.mine = false; if (history.state && history.state.win) history.back(); }     // closed with its own button: take our step back out again
  if (el === win.el) return;
  if (el && el !== document.body) {
    if (!win.el) win.from = document.activeElement;
    if (!el.hasAttribute('role') && el.tagName !== 'DIALOG') { el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); }
    if (!el.contains(document.activeElement)) { el.tabIndex = -1; el.focus({ preventScroll: true }); }
  } else if (!el && win.from) { if (win.from.isConnected && (document.activeElement === document.body || !document.activeElement)) win.from.focus({ preventScroll: true }); win.from = null; }
  win.el = el;
}
function winBack() {
  if (!win.mine) return;
  win.mine = false;
  if (location.href !== win.base) return void setTimeout(winSync, 80);        // not Back: a link moved the page on
  const el = winTop(), full = !!document.querySelector('.rp-fson');
  if (el && el.dismiss) el.dismiss();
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
  win.mine = !!(history.state && history.state.win);                          // reloaded with a window open: that window is gone now
  win.base = location.href;
  addEventListener('popstate', winBack);
  document.addEventListener('keydown', winTab);
  for (const ev of ['click', 'keyup']) document.addEventListener(ev, () => setTimeout(winSync, 60), true);
  setInterval(winSync, 1000); winSync();
}
