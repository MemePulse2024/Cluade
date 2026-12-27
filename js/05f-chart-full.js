// The main chart over the whole screen: "⛶ Full screen" under the chart. The card itself is stretched with CSS (body.chart-fs), so prices,
// timeframes, lines and drawings are the same live ones, and it works on iPhones, which don't let a page take the screen.
// Android can: there the browser's own bars go too, and its Back button brings the page back.
const cfs = { on: false, y: 0 };
function chartFull(on) {
  if (on === cfs.on || typeof document === 'undefined') return cfs.on;
  const root = document.documentElement, b = $('fs-btn');
  if (on) cfs.y = window.scrollY;
  cfs.on = on; document.body.classList.toggle('chart-fs', on); root.classList.toggle('chart-fs-page', on);
  $('chart-alert-chip')?.classList.add('hidden');
  if (on) {
    if (matchMedia('(pointer: coarse)').matches) root.requestFullscreen?.({ navigationUI: 'hide' })?.catch?.(() => {});
    $('fs-close')?.focus({ preventScroll: true });
  } else {
    if (document.fullscreenElement === root) document.exitFullscreen?.()?.catch?.(() => {});
    window.scrollTo(0, cfs.y); b?.focus({ preventScroll: true });
  }
  renderNativeCanvasChart();
  return on;
}
// Is something open on top of the chart (the alerts window, a menu…)? Then Esc belongs to that.
const cfsCovered = () => { const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return !!el && !$('chart-card')?.contains(el); };
function bindChartFull() {
  $('fs-btn')?.addEventListener('click', () => chartFull(true));
  $('fs-close')?.addEventListener('click', () => chartFull(false));
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) chartFull(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cfs.on && !cfsCovered()) chartFull(false); }, true);
  window.addEventListener('hashchange', () => chartFull(false));      // a tapped notification or a link leads somewhere else on the page
}
if (typeof document !== 'undefined') bindChartFull();
