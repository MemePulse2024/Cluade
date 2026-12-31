// =========================================================================
// 28. "YOU'RE THE 26TH VISITOR TODAY". The first time a browser comes each day it asks our database for the next number, shows it, and keeps it for
//     the day: coming back shows the same one and asks nothing. Every day starts again at 1 (midnight UTC). The real number, whatever it is.
//     The database keeps one total per day (supabase/migrations/20261231200000_visitor_today.sql). Nothing about the visitor is sent.
//     Not counted: test browsers, robots, copies of the site elsewhere, browsers that can't keep the number, and anyone who switched it off.
// =========================================================================
const VT_KEY = 'pulsesignal_visitor';
const vtNth = (n) => { const t = n % 100, e = t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'; return Number(n).toLocaleString('en-GB') + e; };
const vtDay = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);
const vtRead = () => { try { return JSON.parse(localStorage.getItem(VT_KEY) || 'null') || {}; } catch (_) { return {}; } };
const vtKeep = (o) => { try { const v = JSON.stringify(o); localStorage.setItem(VT_KEY, v); return localStorage.getItem(VT_KEY) === v; } catch (_) { return false; } };
const vtMay = (nav, host) => !nav.webdriver && /^(www\.)?garage369\.win$/.test(host) && !/(^|[^u])bot\b|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|phantomjs|python|curl/i.test(nav.userAgent || '');

function vtShow(n) { const el = $('visitor-no'); if (el) el.innerHTML = Number.isInteger(n) && n > 0 ? `You're the <b>${vtNth(n)}</b> visitor today` : ''; }
let vtBusy = false;
async function vtVisit() {
  const note = vtRead(), today = vtDay();
  if (note.off) return vtShow(0);
  if (note.d === today) return vtShow(note.n);
  vtShow(0);                                                            // yesterday's number doesn't stay on the screen
  if (vtBusy || document.hidden || !vtMay(navigator, location.hostname) || !vtKeep({ d: note.d, n: note.n })) return;
  vtBusy = true;
  try {
    const r = await fetch(`${LEAGUE_URL}/rest/v1/rpc/visitor_today?apikey=${LEAGUE_KEY}`, { method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer', priority: 'low', body: new URLSearchParams() });
    const j = r.ok ? await r.json() : null;
    if (j && Number.isInteger(j.n) && j.n > 0) { if (!vtRead().off) { vtKeep({ d: today, n: j.n }); vtShow(j.n); } }
  } catch (_) {}                                                        // no number then; it is asked again on the next visit
  vtBusy = false;
}
// The switch, in How it works under "Your privacy and safety"
const vtSwitchHtml = () => `<label class="vt-sw"><input type="checkbox" data-vt ${vtRead().off ? 'checked' : ''}> <span>Don't count me</span></label>`;

if (typeof document !== 'undefined' && document.addEventListener) {
  vtShow(vtRead().d === vtDay() && !vtRead().off ? vtRead().n : 0);      // been here today: the number is there at once
  const go = () => setTimeout(vtVisit, 1500);
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) vtVisit(); });      // an app opened again on another day
  document.addEventListener('change', (e) => {
    const b = e.target.closest?.('[data-vt]'); if (!b) return;
    const ok = vtKeep(b.checked ? { off: 1 } : {}); vtShow(0); if (!ok) b.checked = false; showToast(!ok ? 'This browser can\'t remember that, so you aren\'t counted anyway' : b.checked ? 'You won\'t be counted' : 'You\'ll be counted on your next visit');
  });
}
if (typeof module !== 'undefined') module.exports = { vtNth, vtDay, vtMay };
