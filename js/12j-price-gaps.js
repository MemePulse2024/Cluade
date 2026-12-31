// PRICE GAPS, the small part: a fold on the Trade page and a button in More whale tools. Everything else (js/lazy-price-gaps.js:
// the pool list, the sums, the words) is fetched the first time somebody opens it, so nobody else pays for it.
const pgHook = { load: null, mode: 'one' };
const pgScript = () => pgHook.load || (pgHook.load = new Promise((ok, no) => {
  const s = document.createElement('script'), v = document.querySelector('script[src*="js/app.js?v="]')?.getAttribute('src').split('?')[1];
  s.src = 'js/lazy-price-gaps.js' + (v ? '?' + v : ''); s.onload = ok; s.onerror = () => { pgHook.load = null; s.remove(); no(new Error('not loaded')); };
  document.head.append(s);
}));
async function pgOpen(mode = pgHook.mode) {
  const box = $('price-gaps'), out = $('pg-out'); if (!box) return;
  pgHook.mode = mode; if (!box.open) { box.open = true; return; }            // opening it calls this again
  if (typeof pgShow === 'undefined') out.innerHTML = '<p>Loading…</p>';
  try { await pgScript(); } catch (_) { out.innerHTML = '<p>This part couldn\'t be loaded. <button type="button" data-pg="again">Try again</button></p>'; return; }
  if (box.open) pgShow(pgHook.mode);
}
const pgWhaleBtn = () => '<button type="button" data-pg="top" class="wf-more">Biggest price gaps right now ›</button>';
if (typeof document !== 'undefined' && document.addEventListener) {
  const box = $('price-gaps');
  if (box) {
    box.addEventListener('toggle', () => { if (box.open) pgOpen(); });
    box.resetReport = () => { pgHook.mode = 'one'; if (box.open) pgOpen('one'); };         // another token on the chart
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pg]'); if (!b) return;
    if (b.dataset.pg === 'again') pgOpen();
    if (b.dataset.pg === 'top') { setMobileTab('trade'); pgOpen('all'); const go = () => box?.scrollIntoView({ block: 'start' }); setTimeout(go, 60); setTimeout(() => { if (box?.getBoundingClientRect().top > innerHeight * 0.25) go(); }, 1500); }   // the trade list above may still be filling
  });
}
