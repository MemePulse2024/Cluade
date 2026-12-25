// ⚔ League duels (fun & social, 19 Dec): challenge another Paper League player to a one-week race. Tap ⚔ on their row on
// the leaderboard; Garage369 makes a link to send them. Both of you (and anyone with the link) see the same duel.
// Nothing new on the server: the score comes from each player's public month curve (league_standings.curve, updated
// hourly). Duels live in this device's storage and in the link itself. Pretend money only, like the rest of the League.
const LG_DUEL_KEY = 'pulsesignal_duels', LG_DUEL_DAYS = 7;

// A player's pretend-account value at a moment, from their curve [[hourSec, $], …] (pure: tested). Before their first
// point they hadn't traded, so they still had the starting $10,000.
function duelValueAt(curve, t, start = 10000) {
  let v = null;
  for (const [ts, eq] of curve || []) { if (ts <= t) v = +eq; else break; }
  return v == null ? start : v;
}
// One duel's state (pure: tested): % change since the duel started for both players, time left, and the leader.
function duelState(d, curveA, curveB, nowSec) {
  const end = Math.min(d.start + LG_DUEL_DAYS * 86400, duelSeasonEnd(d.season)), at = Math.min(nowSec, end);
  const pct = (c) => { const a = duelValueAt(c, d.start), b = duelValueAt(c, at); return a > 0 ? (b / a - 1) * 100 : 0; };
  const a = pct(curveA), b = pct(curveB), over = nowSec >= end;
  return { a, b, over, end, left: Math.max(0, end - nowSec), lead: Math.abs(a - b) < 0.005 ? null : a > b ? 'a' : 'b' };
}
function duelSeasonEnd(season) { const [y, m] = String(season).split('-').map(Number); return Date.UTC(y, m, 1) / 1000; }
const duelLink = (d) => `https://${psSite()}/#duel-${d.a}-${d.b}-${d.start}`;
function duelParse(hash) {
  const m = String(hash || '').match(/^#duel-([0-9a-f-]{36})-([0-9a-f-]{36})-(\d{9,11})$/i);
  return m ? { a: m[1].toLowerCase(), b: m[2].toLowerCase(), start: +m[3], season: new Date(+m[3] * 1000).toISOString().slice(0, 7) } : null;
}

// A duel starts now; with under 3 days of the month left it starts on the 1st, when everyone is level again (pure: tested).
function duelStart(ms = Date.now()) {
  const n = new Date(ms), next = Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 1);
  const at = next - ms < 3 * 864e5 ? next : ms; return { start: Math.floor(at / 1000), season: new Date(at).toISOString().slice(0, 7) };
}

// ---------- challenge a friend who isn't in the League yet: #vs-<your player id>-<your name> ----------
// Opening it offers "Accept and join". Accepting makes an ordinary duel link, which the friend sends back. Nothing new on the server.
const LG_VS_KEY = 'pulsesignal_vs';
function vsParse(hash) { const m = String(hash || '').match(/^#vs-([0-9a-f-]{36})-([A-Za-z0-9_]{3,20})$/i); return m ? { id: m[1].toLowerCase(), name: m[2] } : null; }
const vsLink = (me) => `https://${psSite()}/#vs-${me.id}-${me.name}`;
const vsText = (me) => `⚔ I challenge you to a one-week trading duel on Garage369.\n\n$10,000 of pretend money each, real PulseChain prices. Free, no wallet, no sign-up.\n\nAccept: ${vsLink(me)}`;
function vsGet() { try { return vsParse(sessionStorage.getItem(LG_VS_KEY)) || league.vs || null; } catch (_) { return league.vs || null; } }
function vsSet(v) { league.vs = v; try { if (v) sessionStorage.setItem(LG_VS_KEY, `#vs-${v.id}-${v.name}`); else sessionStorage.removeItem(LG_VS_KEY); } catch (_) {} }
// the leaderboard's name wins over the one in the link
const vsName = (v) => (league.board || []).find((r) => r.player === v.id)?.name || v.name;
async function lgShareText(text, done) {
  try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); showToast(done); } return true; } catch (e) { if (e?.name !== 'AbortError') showToast("Couldn't share it from this browser"); return false; }
}
function vsFromHash() {
  const v = vsParse(location.hash); if (!v) return false;
  vsSet(v); history.replaceState(null, '', location.pathname + location.search);
  league.tab = 'trade'; openLeague(); return true;
}
function vsAccept() {
  const v = vsGet(), me = league.me; if (!v || !me || v.id === me.id) return;
  const d = { a: v.id, b: me.id, an: vsName(v), bn: me.name, tell: true, ...duelStart() };
  duelAdd(d); vsSet(null); league.tab = 'board';
  league.msg = { text: `Duel on! Tell ${d.an} you accepted, then make your first trade in the Trade tab.` }; renderLeague();
}
function vsHtml() {
  const v = vsGet(); if (!v || !PUBLIC_LAUNCH) return '';
  if (league.me && league.me.id === v.id) return '<div class="lg-vs"><p>This is your own challenge link. Send it to a friend: when they accept, they send you a link to watch the duel.</p><button data-lg-vs="no" class="lg-link">OK</button></div>';
  return `<div class="lg-vs"><p>⚔ <b>${lgEsc(vsName(v))}</b> challenged you to a one-week duel. Whose pretend account does better?</p>${league.me ? '<button data-lg-vs="yes" class="wm-pri">Accept the duel</button>' : ''}<button data-lg-vs="no" class="lg-link">No thanks</button></div>`;
}
const vsBtn = () => (PUBLIC_LAUNCH && league.me ? '<button data-lg-vs="send" class="lg-vs-btn">⚔ Challenge a friend</button>' : '');

function duelsLoad() { try { const j = JSON.parse(localStorage.getItem(LG_DUEL_KEY) || '[]'); return Array.isArray(j) ? j : []; } catch (_) { return []; } }
function duelsSave(list) { try { localStorage.setItem(LG_DUEL_KEY, JSON.stringify(list.slice(-12))); } catch (_) {} }
function duelAdd(d) {
  const list = duelsLoad().filter((x) => !(x.a === d.a && x.b === d.b && x.start === d.start));
  list.push(d); duelsSave(list);
}

async function lgStartDuel(opp) {
  if (!PUBLIC_LAUNCH) return;
  const me = league.me, row = (league.board || []).find((r) => r.player === opp);
  if (!me || !row) return;
  const d = { a: me.id, b: opp, an: me.name, bn: row.name, ...duelStart() };
  duelAdd(d);
  const text = `⚔ ${me.name} challenges ${row.name} to a one-week Paper League duel on Garage369 (pretend money, real PulseChain prices). Open to watch it live: ${duelLink(d)}`;
  try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); showToast('Duel link copied: send it to them'); } }
  catch (_) { showToast('Duel started. Share it from the duel card.'); }
  renderLeague();
}
async function lgShareDuel(i) {
  if (!PUBLIC_LAUNCH) return;
  const d = duelsLoad()[i]; if (!d) return;
  if (d.tell) { if (await lgShareText(`⚔ ${d.bn} accepted your Paper League duel on Garage369 (pretend money). Watch it here: ${duelLink(d)}`, 'Link copied: send it to them')) { delete d.tell; duelAdd(d); league.msg = league.trades.length ? null : { text: 'Now make your first trade in the Trade tab.' }; renderLeague(); } return; }
  const text = `⚔ Paper League duel on Garage369: ${d.an || 'Player'} vs ${d.bn || 'Player'} (pretend money). ${duelLink(d)}`;
  try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); showToast('Duel link copied'); } } catch (_) {}
}
function lgDeleteDuel(i) { const list = duelsLoad(); list.splice(i, 1); duelsSave(list); renderLeague(); }

// The duels box at the top of the leaderboard (this month's duels only).
function lgDuelsHtml() {
  const season = lgSeason(), rows = league.board || [], meId = league.me?.id, now = Date.now() / 1000;
  const list = duelsLoad().map((d, i) => ({ d, i })).filter(({ d }) => d.season >= season);
  if (!list.length) return PUBLIC_LAUNCH && meId ? `${vsBtn()}<p class="lg-dim lg-duel-tip">Or tap ⚔ next to any player to challenge them to a one-week duel.</p>` : '';
  const name = (id, fallback) => (id === meId ? 'You' : lgEsc((rows.find((r) => r.player === id)?.name) || fallback || 'Player'));
  const left = (s) => (s >= 86400 ? `${Math.ceil(s / 86400)} day${s >= 2 * 86400 ? 's' : ''} left` : s >= 3600 ? `${Math.ceil(s / 3600)} h left` : 'ending now');
  return `<div class="lg-duels"><div class="lg-duels-h">⚔ Duels</div>${list.map(({ d, i }) => {
    const ra = rows.find((r) => r.player === d.a), rb = rows.find((r) => r.player === d.b);
    const st = duelState(d, ra?.curve, rb?.curve, now), A = name(d.a, d.an), B = name(d.b, d.bn);
    const soon = now < d.start, day = new Date(d.start * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(soon ? { timeZone: 'UTC' } : {}) });
    const win = soon ? `Starts ${day}, everyone level` : st.lead == null ? (st.over ? 'A dead heat' : 'Neck and neck') : `${st.lead === 'a' ? A : B} ${st.over ? 'won 🏆' : (st.lead === 'a' ? A : B) === 'You' ? 'lead' : 'leads'}`;
    return `<div class="lg-duel${st.over ? ' over' : ''}">
      <div class="lg-duel-v"><span class="${st.lead === 'a' ? 'lead' : ''}">${A} <b class="${st.a >= 0 ? 'ok' : 'bad'}">${lgPct(st.a)}</b></span><i>vs</i><span class="${st.lead === 'b' ? 'lead' : ''}">${B} <b class="${st.b >= 0 ? 'ok' : 'bad'}">${lgPct(st.b)}</b></span></div>
      <div class="lg-duel-s">${win}${soon ? '' : ` · ${st.over ? 'finished' : left(st.left)} · since ${day}`}${!soon && (!ra || !rb) ? ' · waiting for both to trade' : ''}
        ${PUBLIC_LAUNCH ? `<button data-lg-duel-share="${i}" class="${d.tell ? 'wm-pri' : 'lg-link'}">${d.tell ? `📤 Tell ${A} you accepted` : 'Share'}</button>` : ''}<button data-lg-duel-del="${i}" class="lg-link" aria-label="Remove this duel">✕</button></div></div>`;
  }).join('')}<p class="lg-dim">Change in each pretend account since the duel started, updated every hour. A duel lasts a week, or until the month's season ends.</p>${vsBtn()}</div>`;
}

// Opening a duel link: remember it and show the leaderboard.
function duelFromHash() {
  const d = duelParse(location.hash); if (!d) return false;
  duelAdd(d);
  history.replaceState(null, '', location.pathname + location.search);
  league.tab = 'board';
  if (typeof openLeague === 'function') { openLeague(); }
  return true;
}
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#league-modal button'); if (!b) return;
    if (b.dataset.lgVs) { e.stopPropagation(); const k = b.dataset.lgVs; if (k === 'yes') vsAccept(); else if (k === 'no') { vsSet(null); renderLeague(); } else lgShareText(vsText(league.me), 'Challenge copied: send it to a friend'); }
    else if (b.dataset.lgDuel) { e.stopPropagation(); lgStartDuel(b.dataset.lgDuel); }
    else if (b.dataset.lgDuelShare != null) { e.stopPropagation(); lgShareDuel(+b.dataset.lgDuelShare); }
    else if (b.dataset.lgDuelDel != null) { e.stopPropagation(); lgDeleteDuel(+b.dataset.lgDuelDel); }
  }, true);
  bindGuideLink(duelFromHash, 800);
  bindGuideLink(vsFromHash, 800);
}
if (typeof module !== 'undefined') module.exports = { duelStart, vsParse, duelValueAt, duelState, duelParse };
