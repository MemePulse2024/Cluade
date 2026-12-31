// =========================================================================
// 28. VISITOR COUNT: how many people come, and whether they come back. Totals only, no person.
//     This device keeps one small note (the day of the first visit, the day of the last one, what was already counted today) and works
//     out for itself what to add: "one visit", "one person back after 3 days". Only those words are sent, each at most once a day.
//     Never sent: a device ID, a wallet, a token, a page address, a time. The list of allowed words is in the database too
//     (supabase/migrations/20261231200000_visit_counts.sql). The owner reads the totals at #numbers (js/lazy-numbers.js).
//     Not counted: anyone who switched it off, browsers that ask not to be tracked, test browsers and robots, copies of the site
//     at any other address, a tab nobody looked at for 5 seconds, and browsers where the note can't be kept.
// =========================================================================
const VC_KEY = 'pulsesignal_visits', VC_MS = 864e5, VC_LOOK = 5, VC_STAY = 30;
const vcDay = (ms) => Math.floor(ms / VC_MS);                 // days since 1970, UTC: the database's day too
const vcWeek = (d) => Math.floor((d + 3) / 7);                // weeks run Monday to Sunday, so New Year never splits one

// What this visit adds (pure: tested). note: { f: first day (0 = used the site before we counted), l: last day, s: counted today,
// n: 1 = seen for the first time but not counted yet }. Returns the new note, and the words to send (none if today is counted).
function vcVisit(note, today, before) {
  const ok = note && Number.isInteger(note.l) && note.l > 0, told = note?.t ? { t: 1 } : {};
  if (!ok) { const known = before && !note?.n; return { note: { f: known ? 0 : today, l: today, s: [], ...told }, keys: ['visit', known ? 'known' : 'new'] }; }
  const s = Array.isArray(note.s) ? note.s : [], f = Number.isInteger(note.f) && note.f > 0 ? note.f : 0;
  if (today === note.l) return { note: { f, l: today, s, ...told }, keys: [] };
  if (today < note.l) return { note: { f: Math.min(f, today), l: today, s, ...told }, keys: [] };   // the clock was put back: that day is counted already
  const w = vcWeek(today) - vcWeek(f), first = f && vcWeek(today) > vcWeek(note.l);                  // first visit of a new week
  return { note: { f, l: today, s: [], ...told }, keys: ['visit', 'gap' + Math.min(31, today - note.l), ...(first && [1, 2, 4].includes(w) ? ['wk' + w] : [])] };
}
// Where someone came from, in one of eight words. Only the word is ever sent: not the address, not which link.
function vcFrom(ref, hash) {
  let host = ''; try { const u = new URL(ref); host = u.host.toLowerCase(); } catch (_) {}
  if (/^https:\/\/(www\.)?garage369\.win\/(stake|weekly|backtest|token|about)\b/.test(ref)) return 'guide';              // our reading pages; a shared link passing through one leaves no trace of it
  if (/^#(act|chart)=/.test(hash)) return 'alert';                                                  // the links in our own alerts
  if (/^#(t|bt|plan|weekly|stake|bounce)=|^#(vs|duel)-|^#(copy|whales|risers|fallers|busiest|challenge|year-run|wallet-dna)\b/.test(hash)) return 'shared';
  if (/(^|\.)(t\.co|x\.com|twitter\.com)$|^com\.twitter\./.test(host)) return 'x';
  if (/(^|\.)(t\.me|telegram\.(org|me))$|^org\.telegram|^org\.thunderdog/.test(host)) return 'telegram';
  if (/(^|\.)(google|bing|duckduckgo|yahoo|ecosia|startpage|yandex|baidu|qwant|kagi)\.[a-z.]{2,6}$|^search\.brave\.com$|googlequicksearchbox/.test(host)) return 'search';
  return !host || /(^|\.)garage369\.win$/.test(host) ? 'direct' : 'other';
}
// Whether this browser may be counted at all: 'yes', or why not.
function vcMay(nav, loc, note) {
  if (note && note.off) return 'off';
  if ([nav.doNotTrack, typeof window !== 'undefined' && window.doNotTrack].some((v) => v === '1' || v === 'yes') || nav.globalPrivacyControl === true) return 'asked';
  if (nav.webdriver || !/^(www\.)?garage369\.win$/.test(loc.hostname) || /^#numbers\b/.test(loc.hash)) return 'no';   // only the real site: not localhost, a file or somebody's copy
  if (/(^|[^u])bot\b|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|phantomjs|python|curl/i.test(nav.userAgent || '')) return 'no';
  return 'yes';
}

const vc = { from: '', before: false, marks: new Set(), looked: 0, timer: 0, sent: 0, saw: false, on: false };
const vcRead = () => { try { return JSON.parse(localStorage.getItem(VC_KEY) || 'null'); } catch (_) { return null; } };
// Kept or not? If it can't be kept, nothing is counted: the same person would be new every time.
const vcKeep = (note) => { try { const v = JSON.stringify(note); localStorage.setItem(VC_KEY, v); return localStorage.getItem(VC_KEY) === v; } catch (_) { return false; } };
// One small request that can finish after the page is closed. Marked as counted before it goes, so it is never sent twice or tried again.
function vcPost(keys) {
  try {
    fetch(`${LEAGUE_URL}/rest/v1/rpc/visit?apikey=${LEAGUE_KEY}`, { method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer', priority: 'low',
      body: new URLSearchParams({ p_what: `{${keys.join(',')}}` }) }).catch(() => {});
  } catch (_) {}
}
function vcSend() {
  const old = vcRead(); if (vcMay(navigator, location, old) !== 'yes') return;
  const r = vcVisit(old, vcDay(Date.now()), vc.before), keys = r.keys;
  if (keys.length) {
    keys.push(matchMedia('(pointer: coarse)').matches ? 'phone' : 'computer', 'from_' + vc.from);
    if (keys[1] === 'new') keys.push('new_' + vc.from);
    vc.from = 'direct';                                     // a tab still open tomorrow wasn't sent by today's link
  }
  for (const k of vc.marks) if (!r.note.s.includes(k)) { r.note.s.push(k); keys.push(k); }
  vc.marks.clear();
  if (keys.length && vcKeep(r.note)) vcPost(keys);
}
// Something was used today: 'backtest', 'trade', 'wallet', 'alert', 'league', 'share', or 'token' (one that isn't on everybody's list).
function vcMark(what, addr) {
  if (!vc.on || (what === 'token' && tokenIsMain(String(addr).toLowerCase()))) return;
  vc.marks.add('use_' + what);
}
// Counting starts once people have been told: newcomers by the notice they read first, everyone else by one line, once.
function vcTell() {
  const note = vcRead(); if (note?.t) return true;
  if (!vc.saw) {
    if ($('since-bar') || $('duel-bar')) return false;             // one line at a time
    const el = document.createElement('div'); el.id = 'vc-note'; el.setAttribute('role', 'status');
    el.innerHTML = `<p>New: we count visits as daily totals, never who you are. <button data-how="privacy">More</button></p><div><button data-vc="off">Don't count mine</button><button data-vc="ok">OK</button></div>`;
    document.body.append(el);
  }
  return vcKeep({ ...(note || (vc.before ? {} : { n: 1 })), t: 1 });
}
function vcTick() {
  if (document.hidden) return;
  if (document.querySelector('#welcome-modal:not(.hidden) .vc-say')) vc.saw = true;
  vc.looked++;
  if (vc.looked >= VC_LOOK && !vc.sent) { if (vcMay(navigator, location, vcRead()) !== 'yes') return clearInterval(vc.timer); if (vcTell()) { vc.sent = vcDay(Date.now()); vcSend(); } }
  if (vc.looked >= VC_STAY && vc.sent) { clearInterval(vc.timer); vc.marks.add('stay'); vcSend(); }
}
function vcWatch() { clearInterval(vc.timer); vc.looked = 0; vc.sent = 0; vc.timer = setInterval(vcTick, 1000); }

// The switch, in How it works under "Your privacy and safety"
function vcSwitchHtml() {
  const why = vcMay(navigator, { hostname: 'garage369.win', hash: '' }, vcRead());
  return why === 'asked' ? '<p>Your browser asks sites not to track you, so your visits aren\'t counted.</p>'
    : `<label class="vc-sw"><input type="checkbox" data-vc="switch" ${why === 'off' ? 'checked' : ''}> <span>Don't count my visits</span></label>`;
}
function vcOff(off) {
  vc.marks.clear(); vc.on = !off;
  const kept = vcKeep(off ? { off: 1 } : { t: 1, l: vcDay(Date.now()), f: 0, s: [] });      // switching off wipes the note; switching on starts afresh tomorrow
  document.querySelectorAll('[data-vc="switch"]').forEach((b) => { b.checked = off && kept; });
  document.querySelectorAll('.vc-say').forEach((p) => { p.innerHTML = vcSayHtml(); });
  $('vc-note')?.remove(); showToast(!kept ? 'This browser can\'t remember that, so your visits aren\'t counted anyway' : off ? 'Your visits won\'t be counted' : 'Your visits will be counted from tomorrow');
  return kept;
}
// The line in the first notice
function vcSayHtml() { return vcRead()?.off ? 'Your visits won\'t be counted.' : 'We count visits as daily totals, never who you are. <button type="button" data-vc="off">Don\'t count mine</button>'; }

if (typeof document !== 'undefined' && document.addEventListener) {
  try {
    vc.before = Object.keys(localStorage).some((k) => k.startsWith('pulsesignal_') && k !== VC_KEY);   // read now, before the page has saved anything
    vc.saw = !!window.vcSaid; vc.from = vcFrom(document.referrer, location.hash);
    vc.on = vcMay(navigator, location, vcRead()) === 'yes';
  } catch (_) {}
  if (vc.on) {
    if (!vc.before && !vcRead()) vcKeep({ n: 1 });            // so someone who leaves within 5 seconds is still new next time
    if (document.readyState === 'complete') vcWatch(); else { const go = () => vc.timer || vcWatch(); window.addEventListener('load', go); setTimeout(go, 8000); }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (vc.sent && vc.marks.size) vcSend(); } else if (vc.sent && vc.sent !== vcDay(Date.now())) vcWatch();   // an app opened again on another day
    });
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('button, a, [data-vc]'); if (!b) return;
    const v = b.dataset.vc; if (v === 'off') return void vcOff(true); if (v === 'ok') return void $('vc-note')?.remove(); if (v === 'switch') return void vcOff(b.checked);
    if (b.closest('#vc-note')) return void $('vc-note').remove();
    if (/^\W*(share\b|copy (the )?link)/i.test(b.getAttribute('aria-label') || b.textContent.trim().slice(0, 40))) vcMark('share');
  }, true);
  // the owner's page: fetched only when it is asked for
  bindGuideLink(() => {
    if (location.hash !== '#numbers') return;
    if (typeof openNumbers === 'function') return openNumbers();
    const s = document.createElement('script'); s.src = `js/lazy-numbers.js?d=${vcDay(Date.now())}`; s.onload = () => openNumbers(); s.onerror = () => { s.remove(); showToast('That page couldn\'t be loaded. Check your connection'); };
    document.head.append(s);
  });
}
if (typeof module !== 'undefined') module.exports = { vcDay, vcWeek, vcVisit, vcFrom, vcMay };
