// THE WEBSITE'S THREE SCRIPT FILES. On the website the scripts are joined in parts (tools/site-bundle.js): js/app.js, which the first screen needs;
// js/app2.js, the Backtest Machine; js/app3.js, the other windows that open on a tap (League, Year run, share pictures, reports). They follow one
// after the other while the page starts. Until a part is in, a tap that needs it is kept and done the moment it arrives. In every other build all the
// code is there from the start, and nothing here waits. Which code goes where: tools/site-split.js.
const part2 = { src: [], v: '', got: 0, busy: null, todo: [], tap: null, held: [], fails: 0, note: 0 };
const part2In = (n = part2.src.length) => part2.got >= n;
// Do this once all the code is in: at once when it already is.
function whenAll(fn) { if (part2In()) fn(); else part2.todo.push(fn); }
function part2Next() {
  const k = part2.got;
  return part2.busy ||= new Promise((ok, no) => {
    const s = document.createElement('script'), bad = () => no(new Error('A part of the site did not load')); s.src = part2.src[k];
    s.onload = () => (part2.got > k ? ok() : bad()); s.onerror = bad;                                          // part2Ready() is each file's own last line
    document.head.appendChild(s);
  }).then(() => { part2.busy = null; }, (e) => { part2.busy = null; if (++part2.fails < 8) setTimeout(() => part2Load().catch(() => {}), 3000 * part2.fails); throw e; });
}
async function part2Load(n = part2.src.length) { while (!part2In(n)) await part2Next(); }
// The last tap that waits for part n. A newer one replaces it, so two windows never open at once.
function part2Tap(fn, n) {
  part2.tap = { fn, n }; clearTimeout(part2.note);
  part2.note = setTimeout(() => { if (part2.tap) showToast('Opening…'); }, 500);
  part2Load(n).catch(() => { if (part2.tap) { part2.tap = null; clearTimeout(part2.note); showToast('That part did not load. Check your connection and tap again.'); } });
}
// The stand-ins tools/site-split.js writes for functions in a later part: a tap waits; a request gets the real answer, later.
// A button may have been given the stand-in itself and keeps it: once its part is in, it acts at once.
function part2Do(name, args, n) { const f = () => window[name](...args); return part2In(n) ? f() : part2Tap(f, n); }
function part2Ask(name, args, n) { return part2Load(n).then(() => window[name](...args)); }
// A link that opens a window: the page itself asks for every file, in order, before it starts (the line after js/app.js in index.html).
function part2Early() {
  part2.busy = new Promise((ok) => { addEventListener('load', ok); }).then(() => { part2.busy = null; });     // if one of them failed, part2Load asks again from here
  return part2.src.map((s) => `<script src="${s}"><\/script>`).join('');
}
// First line of each later file. The website was published again in between, or a file is missing: they don't belong together, so load the page afresh (once).
function part2Same(v, k) {
  if (v === part2.v && k === part2.got) return;
  let again = false; try { again = sessionStorage.getItem('ps_part2') !== v; sessionStorage.setItem('ps_part2', v); } catch (_) {}
  if (again) location.reload();
  throw new Error('This page is older than the site: close it and open it again');
}
// Last line of each later file.
function part2Ready() {
  const run = (f) => { try { f(); } catch (e) { showFatal('later part', e); } }, t = part2.tap;
  part2.got++;
  if (part2In()) { document.removeEventListener('click', part2Catch, true); part2.todo.splice(0).forEach(run); }
  if (t && part2In(t.n)) { part2.tap = null; clearTimeout(part2.note); run(t.fn); }
}
// Buttons that only a later part listens to: the tap is held back and made again once that part listens.
function part2Catch(e) {
  const el = e.target, k = part2.held.findIndex((sel, i) => !part2In(i + 1) && el.closest?.(sel)); if (k < 0) return;
  const b = el.closest(part2.held[k]);
  e.preventDefault(); e.stopImmediatePropagation();
  part2Tap(() => { (el.isConnected ? el : b.isConnected ? b : null)?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }, k + 1);
}
function part2Start(src, v, held) {
  Object.assign(part2, { src, v, held });
  const l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = src[0]; document.head.appendChild(l);       // on its way while the page is still starting; it runs later
  document.addEventListener('click', part2Catch, true);
  const now = () => { part2Load().catch(() => {}); };
  for (const k of ['pointerdown', 'touchstart', 'keydown', 'wheel']) addEventListener(k, now, { once: true, passive: true, capture: true });
  addEventListener('online', now);
  addEventListener('load', () => setTimeout(now, 4000));                                   // whatever happens to the page's own start
}
