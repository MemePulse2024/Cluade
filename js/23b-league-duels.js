// ⚔ League duels (fun & social, 19 Dec): challenge another Paper League player to a one-week race. Tap ⚔ on their row on
// the leaderboard; Garage369 makes a link to send them. Both of you (and anyone with the link) see the same duel.
// Nothing new on the server: the score comes from each player's public month curve (league_standings.curve, updated
// hourly). Duels live in this device's storage and in the link itself. Pretend money only, like the rest of the League.
const LG_DUEL_KEY = 'pulsesignal_duels', LG_DUEL_DAYS = 7, LG_DUEL_KEEP = 14 * 86400;
// The server keeps one score every 6 hours and an hourly one only for the newest hour. Duels are measured on the 6-hour
// marks, so a finished result can never change when the hourly score is dropped.
const duelMark = (t) => Math.floor(t / 21600) * 21600;

// A player's pretend-account value at a moment, from their curve [[hourSec, $], …] (pure: tested). Before their first
// point they hadn't traded, so they still had the starting $10,000.
function duelValueAt(curve, t, start = 10000) {
  let v = null;
  for (const [ts, eq] of curve || []) { if (ts <= t) v = +eq; else break; }
  return v == null ? start : v;
}
// One duel's state (pure: tested): % change since the duel started for both players, time left, and the leader.
function duelState(d, curveA, curveB, nowSec) {
  const from = duelMark(d.start), end = duelEnd(d), at = Math.min(nowSec, end);
  const pct = (c) => { const a = duelValueAt(c, from), b = duelValueAt(c, at); return a > 0 ? (b / a - 1) * 100 : 0; };
  const a = pct(curveA), b = pct(curveB), over = nowSec >= end;
  return { a, b, over, end, left: Math.max(0, end - nowSec), lead: Math.abs(a - b) < 0.005 ? null : a > b ? 'a' : 'b' };
}
const duelEnd = (d) => Math.min(duelMark(d.start) + LG_DUEL_DAYS * 86400, duelSeasonEnd(d.season));
// Is the finishing score in? It needs a scoring run at least an hour after the end (pure: tested).
function duelSettled(d, rows, nowSec) {
  const need = duelEnd(d) + 3600, have = rows.filter(Boolean);
  return have.length ? have.every((r) => Date.parse(r.updated_at) / 1000 >= need) : nowSec >= need + 3600;
}
// Finished duels stay on the board for two weeks.
const duelShown = (d, nowSec) => nowSec < duelEnd(d) + LG_DUEL_KEEP;
// The scores for a duel's own month, whichever month the leaderboard is showing. Undefined = not loaded.
const duelRows = (d) => (d.season === (league.view || lgSeason()) && league.board?.length ? league.board : league.duelRows?.[d.season]);
async function duelFetch(view, season) {
  const need = {}, now = Date.now() / 1000, out = {};
  for (const d of duelsLoad()) if (duelShown(d, now) && d.season !== view && d.season <= season) (need[d.season] ||= new Set()).add(d.a).add(d.b);
  await Promise.all(Object.entries(need).map(async ([s, ids]) => {
    const got = await lgApi(`league_standings?select=player,name,curve,updated_at&season=eq.${s}&player=in.(${[...ids].join(',')})`).catch(() => league.duelRows?.[s]);
    if (got) out[s] = got;
  }));
  return out;
}
function duelSeasonEnd(season) { const [y, m] = String(season).split('-').map(Number); return Date.UTC(y, m, 1) / 1000; }
// Links go through /duel/ (duel/index.html), which only exists to give them their own preview picture when shared.
const duelLink = (d) => `https://${psSite()}/duel/#duel-${d.a}-${d.b}-${d.start}`;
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
const vsLink = (me) => `https://${psSite()}/duel/#vs-${me.id}-${me.name}`;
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
// Accepting is saved on the League server, so the challenger's app finds it by itself. If that can't be reached the duel
// still starts here, and the friend is asked to send the link back.
let vsBusy = false;
async function vsAccept() {
  const v = vsGet(), me = league.me; if (!v || !me || v.id === me.id || vsBusy) return;
  vsBusy = true; let got;
  try { got = await lgApi('rpc/accept_duel', { method: 'POST', body: { p_from: v.id } }).catch(() => null); } finally { vsBusy = false; }
  if (league.me?.id !== me.id) return;
  const saved = duelFromServer(got && { ...got, an: vsName(v), bn: me.name }), d = saved ? { ...saved, an: saved.a === me.id ? me.name : vsName(v), bn: saved.a === me.id ? vsName(v) : me.name } : { a: v.id, b: me.id, an: vsName(v), bn: me.name, tell: true, ...duelStart() };
  duelAdd(d); vsSet(null); league.tab = 'board';
  const first = league.trades?.length ? '' : ' Now make your first trade in the Trade tab.';
  league.msg = { text: saved ? `Duel on! ${vsName(v)} will see it in their League.${first}` : `Duel on! Tell ${d.an} you accepted, then make your first trade in the Trade tab.` }; renderLeague();
}
// One duel as the server sends it, checked (pure: tested).
function duelFromServer(x) {
  const id = /^[0-9a-f-]{36}$/i, start = Number(x?.start);
  if (!x || !id.test(x.a) || !id.test(x.b) || !(start > 1.7e9 && start < 1e10)) return null;
  return { a: x.a.toLowerCase(), b: x.b.toLowerCase(), an: String(x.an || '').slice(0, 20), bn: String(x.bn || '').slice(0, 20), start, season: new Date(start * 1000).toISOString().slice(0, 7) };
}
// Bring in duels saved on the server that this device doesn't have, except ones removed here.
async function duelSync() {
  const uid = league.session?.uid; if (!uid) return;
  const got = await lgApi('rpc/my_duels', { method: 'POST', body: {} }).catch(() => null);
  if (!Array.isArray(got) || uid !== league.session?.uid) return;
  const gone = duelsGone(), have = new Set(duelsLoad().map(duelKey));
  for (const d of got.map(duelFromServer)) if (d && !have.has(duelKey(d)) && !gone.includes(duelKey(d))) duelAdd(d.a === uid ? { ...d, fresh: true } : d);
}
const LG_GONE_KEY = 'pulsesignal_duels_gone', LG_SENT_KEY = 'pulsesignal_vs_sent';
function duelsGone() { try { const j = JSON.parse(localStorage.getItem(LG_GONE_KEY) || '[]'); return Array.isArray(j) ? j : []; } catch (_) { return []; } }
// A challenge link was shared: look out for an answer for the next three weeks.
function vsSent() { try { localStorage.setItem(LG_SENT_KEY, String(Date.now())); } catch (_) {} }
function vsWaiting() { try { return Date.now() - Number(localStorage.getItem(LG_SENT_KEY) || 0) < 21 * 864e5; } catch (_) { return false; } }
function duelsOld() { const l = duelsLoad(); if (l.some((d) => d.fresh)) duelsSave(l.map(({ fresh, ...d }) => d)); }
// Opened from the main screen, #challenge or garage369.win/duel: pick a name if you're new, then send your link.
function challengeFriend() { league.wantVs = true; league.view = ''; league.tab = 'trade'; openLeague(); }
function vsStartHtml() {
  const how = '<ol><li>They tap <b>Accept</b>. No wallet, no sign-up.</li><li>You both trade $10,000 of pretend money for a week, at real prices.</li><li>Garage369 shows who won.</li></ol>';
  if (!league.me) return `<div class="lg-vs"><h3>⚔ Challenge a friend</h3><p>Pick your name first, then send them your link.</p>${how}</div>`;
  return `<div class="lg-vs"><h3>⚔ Send your challenge</h3>${how}<div class="lg-vs-go"><button data-lg-vs="send" class="wm-pri">📤 Send to a friend</button><button data-lg-vs="x" class="wm-sec">Post it on X</button><button data-lg-vs="no" class="lg-link">Not now</button></div></div>`;
}
async function vsSend() {
  vsSent(); if (!await lgShareText(vsText(league.me), 'Challenge copied: send it to a friend')) return;
  if (!league.wantVs) return;
  league.wantVs = false; league.msg = { text: `Nice. When they accept, the duel shows up here by itself.${league.trades?.length ? '' : ' Get ahead: make your first trade.'}` }; renderLeague();
}
function vsHtml() {
  const v = vsGet(); if (!PUBLIC_LAUNCH) return ''; if (!v) return league.wantVs ? vsStartHtml() : '';
  if (league.me && league.me.id === v.id) return '<div class="lg-vs"><p>This is your own challenge link. Send it to a friend: when they accept, the duel shows up in your League by itself.</p><button data-lg-vs="no" class="lg-link">OK</button></div>';
  return `<div class="lg-vs"><p>⚔ <b>${lgEsc(vsName(v))}</b> challenged you to a one-week duel. Whose pretend account does better?</p>${league.me ? '<button data-lg-vs="yes" class="wm-pri">Accept the duel</button>' : ''}<button data-lg-vs="no" class="lg-link">No thanks</button></div>`;
}
const vsBtn = () => (PUBLIC_LAUNCH && league.me && !(league.wantVs && league.tab === 'trade') ? '<button data-lg-vs="send" class="lg-vs-btn">⚔ Challenge a friend</button>' : '');

function duelsLoad() { try { const j = JSON.parse(localStorage.getItem(LG_DUEL_KEY) || '[]'); return Array.isArray(j) ? j : []; } catch (_) { return []; } }
function duelsSave(list) { try { localStorage.setItem(LG_DUEL_KEY, JSON.stringify(list.slice(-40))); } catch (_) {} }
function duelAdd(d) {
  const list = duelsLoad().filter((x) => !(x.a === d.a && x.b === d.b && x.start === d.start));
  list.push(d); duelsSave(list);
}

async function lgStartDuel(opp, name) {
  if (!PUBLIC_LAUNCH) return;
  const me = league.me, row = (league.board || []).find((r) => r.player === opp) || (name && { name });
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
  if (d.tell && duelEnd(d) > Date.now() / 1000) { if (await lgShareText(`⚔ ${d.bn} accepted your Paper League duel on Garage369 (pretend money). Watch it here: ${duelLink(d)}`, 'Link copied: send it to them')) { delete d.tell; duelAdd(d); league.msg = league.trades.length ? null : { text: 'Now make your first trade in the Trade tab.' }; renderLeague(); } return; }
  const now = Date.now() / 1000, rows = duelRows(d), ra = rows?.find((r) => r.player === d.a), rb = rows?.find((r) => r.player === d.b);
  const st = duelState(d, ra?.curve, rb?.curve, now), an = ra?.name || d.an || 'Player', bn = rb?.name || d.bn || 'Player';
  const text = duelWords(d, st, an, bn, league.me);
  if (!rows || now < d.start || (st.over && !duelSettled(d, [ra, rb], now))) { await lgShareText(text, 'Duel link copied'); return; }
  const src = (await drawDuelCard(d, st, { name: an, curve: ra?.curve }, { name: bn, curve: rb?.curve }, now)).toDataURL('image/png');
  league.card = { src, text, file: 'garage369-duel.png', label: st.over ? 'The result' : 'The duel so far' };
  if (st.over && (league.me?.id === d.a || league.me?.id === d.b)) vsSent();   // these words carry your challenge link
  league.tab = 'card'; renderLeague();
}
// The words that go with the picture (pure: tested). If it's your own duel, the link is a challenge to whoever reads it.
function duelWords(d, st, an, bn, me) {
  const mine = me && (me.id === d.a || me.id === d.b), iAmA = me?.id === d.a, them = iAmA ? bn : an;
  const score = `${lgPct(st.a)} vs ${lgPct(st.b)}`, myScore = iAmA ? score : `${lgPct(st.b)} vs ${lgPct(st.a)}`, tail = 'Pretend money, real PulseChain prices.';
  if (Date.now() / 1000 < d.start || !st.over) return `⚔ ${an} vs ${bn}: a one-week trading duel on Garage369. ${tail}\n\nWatch it: ${duelLink(d)}`;
  const won = st.lead && (st.lead === 'a') === iAmA;
  if (mine) return `⚔ ${!st.lead ? `Dead heat with ${them}` : won ? `I beat ${them}` : `${them} beat me`} in a trading duel on Garage369: ${myScore}. ${tail}\n\n${won ? "Who's next?" : 'Think you can beat me too?'} ${vsLink(me)}`;
  return `⚔ ${!st.lead ? `Dead heat: ${an} and ${bn}` : `${st.lead === 'a' ? an : bn} won`} in a trading duel on Garage369: ${score}. ${tail}\n\n${duelLink(d)}`;
}
// The picture: two cars, both lines, and who won. A is always blue, B always red.
async function drawDuelCard(d, st, A, B, now) {
  const W = 1080, H = 1350, c = document.createElement('canvas'), x = c.getContext('2d'), CA = '#19e6ff', CB = '#ff5a68', GO = '#ffb400'; c.width = W; c.height = H;
  const art = new Image(); art.src = CARS_ART;
  await Promise.all([art.decode().catch(() => {}), document.fonts?.load("italic 80px 'Russo One'").catch(() => {})]);
  const race = (s) => `italic 400 ${s}px "Russo One", Impact, sans-serif`, plain = (w, s) => `${w} ${s}px Inter, "Segoe UI", Roboto, Arial, sans-serif`;
  const text = (s, px, py, font, col, al = 'left', max = W - 100) => { x.font = font; x.fillStyle = col; x.textAlign = al; x.fillText(s, px, py, max); };
  x.fillStyle = '#07090f'; x.fillRect(0, 0, W, H);
  const car = (i, pts, dx, dy, dw) => { x.save(); x.beginPath(); pts.forEach(([a, b]) => x.lineTo(a, b)); x.clip(); if (art.naturalWidth) { const w = art.naturalWidth / 2, h = art.naturalHeight / 3; x.drawImage(art, (i % 2) * w, Math.floor(i / 2) * h, w, h, dx, dy, dw, dw); } x.restore(); };
  car(1, [[0, 0], [590, 0], [490, 640], [0, 640]], -70, 0, 660); car(4, [[590, 0], [W, 0], [W, 640], [490, 640]], 480, 0, 660);
  const sh = x.createLinearGradient(0, 0, 0, 640); sh.addColorStop(0, '#07090fd0'); sh.addColorStop(0.32, '#07090f20'); sh.addColorStop(0.62, '#07090f50'); sh.addColorStop(1, '#07090f'); x.fillStyle = sh; x.fillRect(0, 0, W, 641);
  text('GARAGE369 DUEL', 50, 78, race(38), '#fff'); const days = Math.max(1, Math.ceil((st.end - duelMark(d.start)) / 86400)), day = (s) => new Date(s * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  text(st.over ? `Finished ${day(st.end - 1)}` : `Day ${Math.min(days, Math.floor((now - duelMark(d.start)) / 86400) + 1)} of ${days}`, W - 50, 76, plain(700, 32), '#dbe6f7', 'right', 400);
  x.save(); x.shadowColor = '#000'; x.shadowBlur = 40; text('VS', W / 2, 400, race(120), '#fff', 'center'); x.restore();
  const side = (p, v, col, px, al, win) => { text(p.name + (win && st.over ? ' 🏆' : ''), px, 528, plain(800, 40), '#fff', al, 460); x.save(); x.shadowColor = col; x.shadowBlur = win ? 50 : 0; text(lgPct(v), px, 622, race(92), col, al, 460); x.restore(); };
  side(A, st.a, CA, 50, 'left', st.lead === 'a'); side(B, st.b, CB, W - 50, 'right', st.lead === 'b');
  const head = st.lead == null ? (st.over ? 'Dead heat' : 'Neck and neck') : `${st.lead === 'a' ? A.name : B.name} ${st.over ? 'wins' : 'leads'}`;
  let fs = 92; x.font = race(fs); while (fs > 40 && x.measureText(head.toUpperCase()).width > W - 120) x.font = race(--fs);
  text(head.toUpperCase(), W / 2, 752, race(fs), st.lead == null ? '#fff' : st.over ? GO : st.lead === 'a' ? CA : CB, 'center');
  // both lines: % change since the start
  const from = duelMark(d.start), at = Math.min(now, st.end), px0 = 70, px1 = W - 70, py0 = 840, py1 = 1130;
  const line = (cv) => { const base = duelValueAt(cv, from), pts = [[from, 0]]; for (const [t, v] of cv || []) if (t > from && t <= at) pts.push([t, (v / base - 1) * 100]); pts.push([at, (duelValueAt(cv, at) / base - 1) * 100]); return pts; };
  const la = line(A.curve), lb = line(B.curve), all = [...la, ...lb].map((p) => p[1]), lo = Math.min(...all, -0.5), hi = Math.max(...all, 0.5);
  const X = (t) => px0 + (px1 - px0) * (t - from) / (st.end - from), Y = (v) => py1 - (py1 - py0) * (v - lo) / (hi - lo);
  x.fillStyle = '#0d111b'; x.fillRect(40, 800, W - 80, 400); x.strokeStyle = '#ffffff30'; x.lineWidth = 2; x.setLineDash([8, 10]); x.beginPath(); x.moveTo(px0, Y(0)); x.lineTo(px1, Y(0)); x.stroke(); x.setLineDash([]);
  text(day(from), px0, 1182, plain(600, 26), '#94a3b8'); text(day(st.end - 1), px1, 1182, plain(600, 26), '#94a3b8', 'right');
  const draw = (pts, col) => { x.save(); x.strokeStyle = col; x.lineWidth = 9; x.lineJoin = x.lineCap = 'round'; x.shadowColor = col; x.shadowBlur = 24; x.beginPath(); pts.forEach(([t, v]) => x.lineTo(X(t), Y(v))); x.stroke(); const e = pts[pts.length - 1]; x.fillStyle = '#fff'; x.beginPath(); x.arc(X(e[0]), Y(e[1]), 12, 0, 7); x.fill(); x.restore(); };
  if (st.lead === 'a') { draw(lb, CB); draw(la, CA); } else { draw(la, CA); draw(lb, CB); }
  text('Challenge a friend: ' + psSite(), W / 2, 1262, race(40), '#fff', 'center');
  text('Pretend money, real PulseChain prices. No prizes. Not financial advice.', W / 2, 1312, plain(500, 26), '#94a3b8', 'center');
  return c;
}
function lgDeleteDuel(i) {
  const list = duelsLoad(), [d] = list.splice(i, 1); duelsSave(list);
  if (d) try { localStorage.setItem(LG_GONE_KEY, JSON.stringify([...duelsGone(), duelKey(d)].slice(-60))); } catch (_) {}
  renderLeague();
}

// The duels box at the top of the leaderboard (this month's duels only).
function lgDuelsHtml() {
  const board = league.board || [], meId = league.me?.id, now = Date.now() / 1000;
  const list = duelsLoad().map((d, i) => ({ d, i })).filter(({ d }) => duelShown(d, now)).sort((x, y) => y.d.start - x.d.start), few = league.allDuels || list.length <= 5 ? list : list.slice(0, 4);
  if (!list.length) return PUBLIC_LAUNCH && meId ? `${vsBtn()}<p class="lg-dim lg-duel-tip">Or tap ⚔ next to any player to challenge them to a one-week duel.</p>` : '';
  const name = (id, fallback, rows) => (id === meId ? 'You' : lgEsc((rows.find((r) => r.player === id)?.name) || fallback || 'Player'));
  const left = (s) => (s >= 86400 ? `${Math.ceil(s / 86400)} day${s >= 2 * 86400 ? 's' : ''} left` : s >= 3600 ? `${Math.ceil(s / 3600)} h left` : 'ending now');
  return `<div class="lg-duels"><div class="lg-duels-h">⚔ Duels</div>${few.map(({ d, i }) => {
    const loaded = duelRows(d), rows = loaded || board, ra = loaded?.find((r) => r.player === d.a), rb = loaded?.find((r) => r.player === d.b);
    if (duelEnd(d) <= now) delete d.tell;   // too late to accept: show the result instead
    const st = duelState(d, ra?.curve, rb?.curve, now), A = name(d.a, d.an, rows), B = name(d.b, d.bn, rows);
    const soon = now < d.start, wait = !soon && st.over && loaded && !duelSettled(d, [ra, rb], now), opp = d.a === meId ? d.b : d.b === meId ? d.a : '', day = new Date(d.start * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(soon ? { timeZone: 'UTC' } : {}) });
    const win = soon ? `Starts ${day}, everyone level` : !loaded ? "Score not loaded yet" : wait ? 'Time! Final score within about an hour' : st.lead == null ? (st.over ? 'A dead heat' : 'Neck and neck') : `${st.lead === 'a' ? A : B} ${st.over ? 'won 🏆' : (st.lead === 'a' ? A : B) === 'You' ? 'lead' : 'leads'}`;
    return `<div class="lg-duel${st.over ? ' over' : ''}">
      <div class="lg-duel-v"><span class="${st.lead === 'a' ? 'lead' : ''}">${A} <b class="${st.a >= 0 ? 'ok' : 'bad'}">${lgPct(st.a)}</b></span><i>vs</i><span class="${st.lead === 'b' ? 'lead' : ''}">${B} <b class="${st.b >= 0 ? 'ok' : 'bad'}">${lgPct(st.b)}</b></span></div>
      <div class="lg-duel-s">${d.fresh ? 'Accepted! ' : ''}${win}${soon ? '' : ` · ${st.over ? 'finished' : left(st.left)} · since ${day}`}${!soon && loaded && !st.over && (!ra || !rb) ? ' · waiting for both to trade' : ''}
        ${PUBLIC_LAUNCH ? `<button data-lg-duel-share="${i}" class="${d.tell || (st.over && loaded && !wait) ? 'wm-pri' : 'lg-link'}">${d.tell ? `📤 Tell ${A} you accepted` : st.over && loaded && !wait ? '📤 Share the result' : 'Share'}</button>${st.over && opp && !list.some(({ d: n }) => n.start > d.start && [n.a, n.b].includes(opp) && [n.a, n.b].includes(meId)) ? `<button data-lg-rematch="${i}" class="wm-sec">⚔ Rematch</button>` : ''}` : ''}<button data-lg-duel-del="${i}" class="lg-link" aria-label="Remove this duel">✕</button></div></div>`;
  }).join('')}${few.length < list.length ? `<button data-lg-duels-all class="lg-link">Show all ${list.length} duels</button>` : ''}<p class="lg-dim">Change in each pretend account since the duel started, updated every hour. A duel lasts a week, or until the month's season ends. Results stay here for two weeks.</p>${vsBtn()}</div>`;
}

// Opening a duel link: remember it and show the leaderboard.
function duelFromHash() {
  const d = duelParse(location.hash); if (!d) return false;
  if (duelShown(d, Date.now() / 1000)) duelAdd(d); else league.msg = { text: 'That duel finished more than two weeks ago.' };
  history.replaceState(null, '', location.pathname + location.search);
  league.tab = 'board';
  if (typeof openLeague === 'function') { openLeague(); }
  return true;
}
// ---------- your duel on the main screen ----------
// A slim strip above the bottom bar, only for players with a duel of their own (nothing is loaded for anyone else).
// ✕ hides a running duel until tomorrow and a result for good; opening a result counts as seen.
const LG_BAR_KEY = 'pulsesignal_duel_bar', duelKey = (d) => `${d.a}-${d.b}-${d.start}`;
function duelBarSeen() { try { return JSON.parse(localStorage.getItem(LG_BAR_KEY) || '{}') || {}; } catch (_) { return {}; } }
function duelBarHide(k, v) { const s = duelBarSeen(); delete s[k]; s[k] = v; try { localStorage.setItem(LG_BAR_KEY, JSON.stringify(Object.fromEntries(Object.entries(s).slice(-12)))); } catch (_) {} }
// What the strip says (pure: tested). rowsOf(d) gives a duel's scores, or undefined when they aren't loaded.
// A result comes first, then the duel that ends soonest.
function duelBarPick(list, meId, rowsOf, now, seen = {}) {
  if (!meId) return null;
  const today = new Date(now * 1000).toISOString().slice(0, 10), out = [];
  for (const d of list) {
    if ((d.a !== meId && d.b !== meId) || !duelShown(d, now) || now < d.start) continue;
    const rows = rowsOf(d); if (!rows) continue;
    const k = duelKey(d), iAmA = d.a === meId, ra = rows.find((r) => r.player === d.a), rb = rows.find((r) => r.player === d.b);
    const st = duelState(d, ra?.curve, rb?.curve, now), settled = st.over && duelSettled(d, [ra, rb], now), mineRow = iAmA ? ra : rb;
    if (seen[k] === 'done' || (!settled && seen[k] === today)) continue;
    const them = (iAmA ? rb : ra)?.name || (iAmA ? d.bn : d.an) || 'your rival', me = iAmA ? st.a : st.b, they = iAmA ? st.b : st.a, won = st.lead && (st.lead === 'a') === iAmA;
    const left = st.left >= 86400 ? `${Math.ceil(st.left / 86400)} day${st.left > 86400 ? 's' : ''} left` : `${Math.max(1, Math.ceil(st.left / 3600))} h left`, score = `You ${lgPct(me)} vs ${lgPct(they)}`;
    out.push({ k, end: st.end, done: settled, fresh: !!d.fresh && !st.over, tab: 'board', col: settled ? (won ? 'win' : '') : st.lead ? (won ? 'up' : 'down') : '',
      ...(settled ? { h: !st.lead ? `Dead heat with ${them}` : won ? `🏆 You beat ${them}!` : `${them} won your duel`, s: `${score} · see the result` }
        : st.over ? { h: `Time! You vs ${them}`, s: 'Final score within about an hour' }
        : d.fresh ? { h: `${them} accepted your duel!`, s: mineRow ? `${score} · ${left}` : `Make your first trade · ${left}`, tab: mineRow ? 'board' : 'trade' }
        : !mineRow ? { h: `Your duel with ${them} is on`, s: `Make your first trade · ${left}`, tab: 'trade' }
        : { h: !st.lead ? `Level with ${them}` : won ? `You lead ${them}` : `${them} leads you`, s: `${score} · ${left}` }) });
  }
  return out.sort((x, y) => (y.done - x.done) || (y.fresh - x.fresh) || x.end - y.end)[0] || null;
}
function duelBar() {
  const x = PUBLIC_LAUNCH ? duelBarPick(duelsLoad(), league.session?.uid, duelRows, Date.now() / 1000, duelBarSeen()) : null; let el = $('duel-bar');
  if (!x) { el?.remove(); return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'duel-bar'; document.body.append(el);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'), y = el.pick; if (!b || !y) return;
      if (b.dataset.bar === 'x' || y.done) duelBarHide(y.k, y.done ? 'done' : new Date().toISOString().slice(0, 10));
      if (b.dataset.bar === 'go') { league.view = ''; league.tab = y.tab; openLeague(); }
      duelsOld(); duelBar();
    });
  }
  el.pick = x; el.className = x.col;
  el.innerHTML = `<button data-bar="go"><i>⚔</i><span><b>${lgEsc(x.h)}</b><small>${lgEsc(x.s)}</small></span></button><button data-bar="x" aria-label="${x.done ? 'Hide this result' : 'Hide until tomorrow'}">✕</button>`;
}
// Scores move once an hour, so look at most every half hour, and only while the page is being looked at.
let duelBarAt = 0;
async function duelBarLoad() {
  const uid = league.session?.uid, now = Date.now();
  if (!uid || document.hidden || !lgOn() || !(vsWaiting() || duelsLoad().some((d) => (d.a === uid || d.b === uid) && duelShown(d, now / 1000)))) return;
  if (now - duelBarAt < 18e5) return duelBar();
  duelBarAt = now; await duelSync(); const got = await duelFetch(null, lgSeason());
  if (uid !== league.session?.uid) return;
  league.duelRows = { ...league.duelRows, ...got }; duelBar();
}
if (typeof document !== 'undefined') {
  setTimeout(duelBarLoad, 5000); setInterval(duelBarLoad, 6e5); document.addEventListener('visibilitychange', duelBarLoad);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#league-modal button'); if (!b) return;
    if (b.dataset.lgVs) { e.stopPropagation(); const k = b.dataset.lgVs; if (k === 'yes') vsAccept(); else if (k === 'no') { vsSet(null); league.wantVs = false; renderLeague(); } else if (k === 'x') { vsSent(); window.open('https://x.com/intent/post?text=' + encodeURIComponent(vsText(league.me)), '_blank', 'noopener'); } else vsSend(); }
    else if (b.dataset.lgDuelsAll != null) { e.stopPropagation(); league.allDuels = true; renderLeague(); }
    else if (b.dataset.lgDuel) { e.stopPropagation(); lgStartDuel(b.dataset.lgDuel); }
    else if (b.dataset.lgDuelShare != null) { e.stopPropagation(); lgShareDuel(+b.dataset.lgDuelShare); }
    else if (b.dataset.lgRematch != null) { e.stopPropagation(); const d = duelsLoad()[+b.dataset.lgRematch], a = d?.a === league.me?.id; if (d) lgStartDuel(a ? d.b : d.a, (a ? d.bn : d.an) || duelRows(d)?.find((r) => r.player === (a ? d.b : d.a))?.name || 'Player'); }
    else if (b.dataset.lgDuelDel != null) { e.stopPropagation(); lgDeleteDuel(+b.dataset.lgDuelDel); }
  }, true);
  document.addEventListener('click', (e) => { if (e.target.closest('[data-challenge]')) challengeFriend(); });
  bindGuideLink(() => { if (location.hash !== '#challenge') return; history.replaceState(null, '', location.pathname + location.search); challengeFriend(); }, 800);
  bindGuideLink(duelFromHash, 800);
  bindGuideLink(vsFromHash, 800);
}
if (typeof module !== 'undefined') module.exports = { duelFromServer, duelBarPick, duelKey, duelSettled, duelEnd, duelShown, duelWords, duelStart, vsParse, duelValueAt, duelState, duelParse };
