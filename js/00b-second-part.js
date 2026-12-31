// THE WEBSITE'S TWO FILES. On the website the scripts are joined in two parts (tools/site-bundle.js): js/app.js, which the first screen needs, and
// js/app2.js, the windows that open on a tap (Backtest, League, share pictures, reports). The second is fetched as soon as the page has asked for its
// chart and prices. Until it is in, a tap that needs it is kept and done the moment it arrives. In every other build all the code is there from the start.
const part2 = { src: '', v: '', in: true, busy: null, todo: [], tap: null, fails: 0, note: 0, sel: '' };
// Do this once all the code is in: at once when it already is.
function whenAll(fn) { if (part2.in) fn(); else part2.todo.push(fn); }
function part2Load() {
  if (part2.in) return Promise.resolve();
  return part2.busy ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = part2.src;
    s.onload = () => (part2.in ? ok() : no(Error('The rest of the site did not load')));                       // part2Ready() is the file's own last line
    s.onerror = () => no(Error('The rest of the site did not load'));
    document.head.appendChild(s);
  }).catch((e) => { part2.busy = null; if (++part2.fails < 6) setTimeout(() => part2Load().catch(() => {}), 3000 * part2.fails); throw e; });
}
// The last tap that needs the second part. A newer one replaces it, so two windows never open at once.
function part2Tap(fn) {
  part2.tap = fn; clearTimeout(part2.note);
  part2.note = setTimeout(() => { if (part2.tap) showToast('Opening…'); }, 500);
  part2Load().catch(() => { if (part2.tap) { part2.tap = null; clearTimeout(part2.note); showToast('That part did not load. Check your connection and tap again.'); } });
}
// The stand-ins tools/site-bundle.js writes for functions in the second part: a tap waits; a request gets the real answer, later.
function part2Do(name, args) { part2Tap(() => window[name](...args)); }
function part2Ask(name, args) { return part2Load().then(() => window[name](...args)); }
// First line of js/app2.js. The website was published again in between: the two files don't belong together, so load the page afresh.
function part2Same(v) {
  if (v === part2.v) return;
  let again = false; try { again = sessionStorage.getItem('ps_part2') !== v; sessionStorage.setItem('ps_part2', v); } catch (_) {}
  if (again) location.reload();
  throw new Error('This page is older than the site: close it and open it again');
}
// Last line of js/app2.js
function part2Ready() {
  part2.in = true; clearTimeout(part2.note); document.removeEventListener('click', part2Catch, true);
  for (const f of part2.todo.splice(0)) { try { f(); } catch (e) { showFatal('second part', e); } }
  const t = part2.tap; part2.tap = null; if (t) { try { t(); } catch (e) { showFatal('second part', e); } }
}
// Buttons that only the second part listens to: the tap is held back and made again once it listens.
function part2Catch(e) {
  const b = e.target.closest?.(part2.sel); if (!b) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const el = e.target; part2Tap(() => { (el.isConnected ? el : b.isConnected ? b : null)?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); });
}
function part2Start(src, v, sel) {
  Object.assign(part2, { src, v, sel, in: false });
  document.addEventListener('click', part2Catch, true);
  const now = () => { part2Load().catch(() => {}); };
  for (const k of ['pointerdown', 'touchstart', 'keydown', 'wheel']) addEventListener(k, now, { once: true, passive: true, capture: true });
  addEventListener('online', now);
  addEventListener('load', () => setTimeout(now, 4000));                                   // prices slow or missing: don't wait for them
}
