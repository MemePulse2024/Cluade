// LARGER TEXT: the on/off switch in the phone menu. On = the page is laid out for a slightly narrower screen and the phone scales it up to
// fill the real one, through the viewport line in index.html. So everything grows together (text, buttons, charts), the phone itself keeps taps,
// fixed bars and full-height windows right, and pictures and videos people share stay the same size. Off = that line is never touched.
// 'ps_text' holds the scale on this device only; the small script at the top of index.html applies it before anything is drawn.
const BIGT_KEY = 'ps_text', BIGT_MIN = 1.15, BIGT_MAX = 1.2, BIGT_OFF = 'width=device-width, initial-scale=1.0';
// 15 to 20% larger: as much as leaves the page 320 wide, the narrowest phone it was made for. The shorter side counts, so turning the phone changes nothing.
function bigtScale(w, h) {
  const side = Math.min(w, h);
  return side > 0 ? Math.floor(Math.max(BIGT_MIN, Math.min(BIGT_MAX, side / 320)) * 1000) / 1000 : BIGT_MIN;
}
const bigtView = (z) => (z ? `initial-scale=${z}, minimum-scale=${z}` : BIGT_OFF);           // no width: the phone works it out, again when turned
const bigtOn = () => { try { return Number(localStorage.getItem(BIGT_KEY)) > 1; } catch (_) { return false; } };
const bigtWide = () => document.documentElement.clientWidth;
function bigtLabel() {
  const b = $('text-btn'), on = bigtOn(); if (!b) return;
  window.bigtZoom = on ? Number(localStorage.getItem(BIGT_KEY)) : 1;                     // the charts draw that much finer, or their figures look soft
  document.documentElement.classList.toggle('big-text', on);
  b.textContent = on ? 'Larger text: On' : 'Larger text: Off';
  b.classList.toggle('hidden', !on && !matchMedia('(pointer: coarse)').matches);           // computers have Ctrl and + for this, and ignore the viewport line
}
function bigtFail() {
  try { localStorage.removeItem(BIGT_KEY); } catch (_) {}
  document.querySelector('meta[name="viewport"]').content = BIGT_OFF; bigtLabel();
  showToast("This browser can't make the text larger here. Try its own zoom setting.");
}
function bigtToggle() {
  const on = !bigtOn(), z = on ? bigtScale(screen.width, screen.height) : 0, was = bigtWide();
  try { if (on) localStorage.setItem(BIGT_KEY, z); else localStorage.removeItem(BIGT_KEY); } catch (_) {}
  const line = document.querySelector('meta[name="viewport"]'); line.content = z ? bigtView(z) : `${BIGT_OFF}, minimum-scale=1, maximum-scale=1`; bigtLabel();
  setTimeout(() => {
    if (!on) line.content = BIGT_OFF;                                                      // held at 1 for a moment, or the page stays zoomed in; pinching works as before
    if (on ? bigtWide() < was : bigtWide() > was) return;
    if (on) try { sessionStorage.setItem('ps_text_try', was); } catch (_) {}               // a browser that didn't follow at once gets a fresh start
    location.reload();
  }, 700);
}
if (typeof document !== 'undefined' && document.getElementById('text-btn')) {
  bigtLabel(); $('text-btn').addEventListener('click', bigtToggle);
  try {
    const was = Number(sessionStorage.getItem('ps_text_try')); sessionStorage.removeItem('ps_text_try');
    if (was && bigtOn() && bigtWide() >= was) bigtFail();
  } catch (_) {}
}
if (typeof module !== 'undefined') module.exports = { bigtScale, bigtView, BIGT_OFF };
