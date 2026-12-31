// =========================================================================
// 9d. ALERTS WHEN THE APP IS CLOSED: phone notifications (web push) and Telegram, sent by Garage369's server
//     (Supabase: price alerts checked every 5 minutes, Trend Shield changes after each daily close).
//     No account: this device makes a random key and keeps it; the server only ever sees its fingerprint (SHA-256).
//     The server gets: the device's push address, its price alert lines, and (if linked) a Telegram chat id.
// =========================================================================
const SRV_KEY = 'pulsesignal_alert_device';
const srv = { status: null, busy: false, msg: '', bot: null, tgLink: '', showPrefs: false, lastTrades: '' };
function srvSecret() {
  let s = null; try { s = localStorage.getItem(SRV_KEY); } catch (_) {}
  if (!s || s.length < 32) { s = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem(SRV_KEY, s); } catch (_) {} }
  return s;
}
const srvHas = () => { try { return !!localStorage.getItem(SRV_KEY); } catch (_) { return false; } };
async function srvRpc(fn, body) {
  const r = await fetch(`${LEAGUE_URL}/rest/v1/rpc/${fn}`, { signal: AbortSignal.timeout(20000), method: 'POST', headers: { apikey: LEAGUE_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
  const t = await r.text(); const j = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error((j && j.message) || `Server error ${r.status}`);
  return j;
}
const srvOn = () => !!(srv.status && srv.status.known && (srv.status.push || srv.status.telegram));
const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
const pushPossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && /^https:$/.test(location.protocol);
function b64uToBytes(s) { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); }

async function srvBot() {
  if (!srv.bot) { try { srv.bot = (await srvRpc('alerts_tg_bot', {})) || null; } catch (_) {} }
  return srv.bot;
}
// Link this alerts device to the League account on this device, so Autopilot's trades reach the same phone/Telegram.
let srvLeagueTried = false;
async function srvLinkLeague(force) {
  if (!srv.status || !srv.status.known || (srv.status.league && !force) || (srvLeagueTried && !force)) return;
  if (typeof league === 'undefined' || !league.session || typeof lgApi !== 'function') return;
  srvLeagueTried = true;
  try { await lgApi('rpc/alerts_link_league', { method: 'POST', body: { p_secret: srvSecret() } }); srv.status.league = true; } catch (_) {}
}
async function srvRefresh() {
  srvBot();   // the bot's name is needed even before this device has used alerts (so the Telegram button works)
  if (!srvHas()) { srv.status = null; return; }
  try {
    const key = srvSecret();
    const status = await srvRpc('alerts_status', { p_secret: key });
    if (srv.disabling || !srvHas() || key !== srvSecret()) return;
    srv.status = status;
    if (srv.status && srv.status.telegram && srv.tgLink) { srv.tgLink = ''; srv.msg = '✓ Telegram linked.'; }
    srvLinkLeague();
    // quiet hours are kept as o'clock on this device + its UTC offset: when the clocks change (summer time), the
    // saved offset is out by an hour, so it's quietly updated the next time Garage369 opens (PUL-53)
    const q = srv.status && srv.status.prefs && srv.status.prefs.quiet;
    if (q && q.on && Number(q.tz) !== srvTz()) srvSetPref(p => { p.quiet.tz = srvTz(); });
    await srvWishApply().catch(() => {});   // kept and tried again at the next refresh
    // alerts that rang on the server: show them as rung here too
    let changed = false;
    for (const tr of srv.status.trades || []) {
      const p = state.positions.find(x => x.id === tr.id);
      if (p) { p.fired = p.fired || {}; for (const k of Object.keys(tr.fired || {})) if (!p.fired[k]) { p.fired[k] = Date.parse(tr.fired[k]) || Date.now(); changed = true; } }
      const w = state.lineWatch.find(x => srvPlanId(x) === tr.id);
      if (w && tr.fired && tr.fired.entry && !w.fired) { w.fired = true; changed = true; }
    }
    if (changed) { try { saveState(); renderPositions(); } catch (_) {} changed = false; }
    for (const f of srv.status.fired || []) { const a = pa.list.find(x => x.id === f.id); if (a && !a.firedAt) { a.firedAt = Date.parse(f.at) || Date.now(); a.firedPx = +f.px; changed = true; } }
    if (changed) { paSave(); paRenderButton(); }
  } catch (_) {}
  await srvBot();
}
// The trades in "My Trades" (and buy-order plans waiting for their entry), as the server checks them.
const SRV_TRADE_KEYS = ['entry', 'tp1', 'tp2', 'stop', 'be', 'time', 'near'];
const srvPlanId = (w) => `plan_${w.tLow.slice(-8)}_${String(w.qLow || '').slice(-6)}_${w.tf}`;
function srvTradeList() {
  const keysOf = (f) => Object.fromEntries(Object.keys(f || {}).filter(k => SRV_TRADE_KEYS.includes(k)).map(k => [k, true]));
  const open = state.positions.map(p => ({ id: p.id, kind: 'open', t: p.address, q: p.inUsd ? null : p.quoteAddress, sym: posSym(p).slice(0, 30),
    entry: p.entryPrice, stop: p.stopLoss, tp1: p.tp1, tp2: p.tp2, tp1_done: !!p.tp1Done, deadline: Math.round(posDeadline(p)), fired: keysOf(p.fired) }));
  const plans = state.lineWatch.filter(w => w.grade === 'C' && !w.fired && Date.now() < w.until).map(w => ({ id: srvPlanId(w), kind: 'plan', t: w.tLow, q: w.qLow,
    sym: `${getTokenMeta(w.tLow).symbol}/${getQuoteDisplaySymbol(w.qLow)}`.slice(0, 30), entry: w.entry, stop: w.sl, tp1: w.tp1, tp2: w.tp2, tp1_done: false, deadline: Math.round(w.until), fired: {} }));
  return open.concat(plans).filter(x => x.entry > 0).slice(0, 20);
}
// Copy this device's waiting price alerts and tracked trades to the server (called whenever they change).
let srvSyncTimer = 0, srvSending = false, srvQueued = false;
function srvSync() {
  if (!srvOn() || srv.disabling) return;
  clearTimeout(srvSyncTimer);
  srvSyncTimer = setTimeout(srvFlush, 400);
}
async function srvFlush(linking) {   // linking: Telegram is about to be opened, and the person may never come back to this page
  if (!(srvOn() || linking) || srv.disabling) return;
  if (srvSending) { srvQueued = true; return; }
  srvSending = true;
  const previous = srv.syncFailed;
  try {
    const alerts = pa.list.filter(a => !a.firedAt).map(({id,t,sym,dir,usd}) => ({id,t,sym,dir,usd}));
    const trades = srvTradeList();
    const send = async (field, fn, key, rows) => {
      const sig = JSON.stringify(rows);
      if (sig === srv[field]) return;
      await srvRpc(fn, {p_secret:srvSecret(), [key]:rows});
      if (!srv.disabling && (srvOn() || linking)) srv[field] = sig;
    };
    const results = await Promise.allSettled([
      send('lastAlerts','alerts_sync','p_alerts',alerts),
      send('lastTrades','alerts_sync_trades','p_trades',trades)
    ]);
    srv.syncFailed = results.some(r => r.status === 'rejected');
  } catch (_) { srv.syncFailed = true; }
  finally {
    srvSending = false;
    if (srvQueued) { srvQueued = false; srvSync(); }
    if (!!previous !== !!srv.syncFailed && srvOn()) paRender();
  }
}
// Does the server send this trade alert to this device? (then the app doesn't show a second phone notification)
const srvHandles = (key) => srvOn() && !!srv.status.push && !!(srvPrefs().trade[key]);

// ---------- the person's choices: which alerts to get ----------
const SRV_DEFAULT_PREFS = { price: true, autopilot: true, morning: false, trade: { entry: true, tp1: true, tp2: true, stop: true, be: true, time: true, near: false, near_pct: 3 }, whale: { on: false, min_usd: 25000, tokens: [], daily: false }, quiet: { on: false, from: 22, to: 7, tz: 0, urgent: true } };
const srvTz = () => -new Date().getTimezoneOffset();   // this device's offset from UTC, in minutes
function srvPrefs() {
  const p = (srv.status && srv.status.prefs) || {};
  return { price: p.price ?? true, autopilot: p.autopilot ?? true, headsup: p.headsup ?? true, morning: p.morning ?? false, liq: p.liq ?? false, trade: { ...SRV_DEFAULT_PREFS.trade, ...(p.trade || {}) }, whale: { ...SRV_DEFAULT_PREFS.whale, ...(p.whale || {}) }, quiet: { ...SRV_DEFAULT_PREFS.quiet, ...(p.quiet || {}) } };
}
// Before anything is switched on, people pick what they want to hear about. Kept on this device; sent once, when a phone or Telegram is linked.
const SRV_WISH_KEY = 'pulsesignal_alert_wish', SRV_WISHES = [['daily', '<b>Whale report, every evening</b><br><small>The day’s biggest buys and sells, and where the money went</small>'], ['morning', '<b>Morning summary</b><br><small>PLS overnight, trend changes and the biggest moves</small>'], ['shield', '<b>Trend changes</b><br><small>When a token turns up or down at the daily close</small>'], ['liq', '<b>Money leaving a token</b><br><small>When a fifth or more of the money in its pools is taken out at once. For tokens you have an alert or a trade on</small>']];
function srvWish() { const d = { daily: false, morning: false, shield: true, liq: false }; try { const x = JSON.parse(localStorage.getItem(SRV_WISH_KEY) || 'null'); if (!x) return { ...d, saved: false }; for (const k in d) if (typeof x[k] === 'boolean') d[k] = x[k]; return { ...d, saved: true }; } catch (_) { return { ...d, saved: false }; } }
function srvWishSet(k, on) { const { saved, ...w } = srvWish(); w[k] = !!on; try { localStorage.setItem(SRV_WISH_KEY, JSON.stringify(w)); } catch (_) {} }
const srvWishHtml = () => { const w = srvWish(); return `<div class="srv-wish">${SRV_WISHES.map(([k, t]) => `<label class="srv-chk"><input type="checkbox" data-srv-wish="${k}" ${w[k] ? 'checked' : ''}> <span>${t}</span></label>`).join('')}</div><p class="lg-dim">Your price alerts are always included. You can change all of this later.</p>`; };
async function srvWishApply() {
  const w = srvWish(); if (!w.saved || !srvOn()) return;
  const p = srvPrefs(); p.whale = { ...p.whale, daily: w.daily }; p.morning = w.morning; p.liq = w.liq;
  srv.status.prefs = await srvRpc('alerts_prefs', { p_secret: srvSecret(), p_prefs: p });
  if (!!srv.status.shield !== w.shield) { await srvRpc('alerts_register', { p_secret: srvSecret(), p_shield: w.shield }); srv.status.shield = w.shield; }
  try { localStorage.removeItem(SRV_WISH_KEY); } catch (_) {}   // only once it is saved on the server: a failed try runs again
}
// "Send me this every evening" under the whale report
function srvWantWhales() {
  if (srvOn()) { srvSetPref((p) => { p.whale.daily = true; }); showToast('✓ The whale report will come each evening'); return; }
  srvWishSet('daily', true); openPriceAlerts('where');
}
function srvWhaleChoices() {
  const seen = new Set(), out = [];
  for (const x of [{ address: PLS_NATIVE, symbol: 'PLS' }, ...state.tokens]) {
    const a = String(x.address).toLowerCase();
    if (seen.has(a) || !/^0x[0-9a-f]{40}$/.test(a)) continue;
    seen.add(a); out.push({ t: a, sym: a === PLS_NATIVE.toLowerCase() ? 'PLS' : (getTokenMeta(a).symbol || x.symbol || '?') });
  }
  const some = out.slice(0, 16), shown = new Set(some.map((x) => x.t));
  return some.concat(srvPrefs().whale.tokens.filter((x) => !shown.has(x.t)));   // one that has since left your list can still be switched off
}
let srvPrefTimer = 0;
function srvSetPref(fn) {
  if (!srv.status) return;
  const p = srvPrefs(); fn(p);
  srv.status.prefs = p; paRender();
  clearTimeout(srvPrefTimer);
  srvPrefTimer = setTimeout(async () => {
    try { srv.status.prefs = await srvRpc('alerts_prefs', { p_secret: srvSecret(), p_prefs: p }); srv.msg = '✓ Saved.'; }
    catch (e) { srv.msg = e.message || String(e); }
    paRender(); setTimeout(() => { if (srv.msg === '✓ Saved.') { srv.msg = ''; paRender(); } }, 2500);
  }, 500);
}
function srvPrefsHtml() {
  const p = srvPrefs(), t = p.trade, w = p.whale, st = srv.status;
  const chk = (attr, on, label) => `<label class="srv-chk"><input type="checkbox" ${attr} ${on ? 'checked' : ''}> <span>${label}</span></label>`;
  const opts = (vals, cur, fmt) => vals.map(v => `<option value="${v}" ${Number(cur) === v ? 'selected' : ''}>${fmt(v)}</option>`).join('');
  const picked = new Set(w.tokens.map(x => x.t));
  const hours = (cur) => Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${Number(cur) === h ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('');
  return `<div class="srv-prefs">
    <div class="srv-ph">General</div>
    ${chk('data-srv-pref="price"', p.price, 'My price alerts')}
    ${chk('data-srv-pref="liq"', p.liq, 'Money leaving a token: a fifth or more of the money in its pools on PulseX is taken out at once (tokens you have an alert or a trade on)')}
    ${chk('data-srv-shield', st.shield, 'Trend Shield: when a token turns up or down')}
    ${st.shield ? chk('data-srv-pref="headsup"', p.headsup, 'Heads-up during the day: a token crossed its line (it changes at the close if it stays there)') : ''}
    ${chk('data-srv-pref="autopilot"', p.autopilot, `My Paper League Autopilot's trades${st.league ? '' : ' <span class="lg-dim">(links when you open the League on this device)</span>'}`)}
    <div class="srv-ph">My trades <span class="lg-dim">(the ones you track in “My Trades” on the Wallet page)</span></div>
    ${chk('data-srv-trade="entry"', t.entry, 'The buy price on a plan is reached')}
    ${chk('data-srv-trade="tp1"', t.tp1, 'Target 1 reached (your plan: sell half)')}
    ${chk('data-srv-trade="tp2"', t.tp2, 'Target 2 reached (your plan: sell the rest)')}
    ${chk('data-srv-trade="stop"', t.stop, 'Your stop is reached')}
    ${chk('data-srv-trade="be"', t.be, 'Back at your buy price after selling half')}
    <label class="srv-chk"><input type="checkbox" data-srv-trade="near" ${t.near ? 'checked' : ''}> <span>Early warning: within <select data-srv-near class="srv-sel">${opts([1, 2, 3, 5, 10], t.near_pct, v => v + '%')}</select> of my stop</span></label>
    ${chk('data-srv-trade="time"', t.time, 'The trade has run out of time')}
    <div class="srv-ph">Whales</div>
    <label class="srv-chk"><input type="checkbox" data-srv-whale ${w.on ? 'checked' : ''}> <span>Tell me about single swaps of <select data-srv-whale-min class="srv-sel">${opts([1000, 5000, 10000, 25000, 50000, 100000, 250000, 1000000], w.min_usd, v => '$' + (v >= 1e6 ? v / 1e6 + 'M' : v / 1e3 + 'K'))}</select> or more on:</span></label>
    <div class="srv-toks">${srvWhaleChoices().map(x => `<button data-srv-wtok="${x.t}" data-sym="${String(x.sym).replace(/[<>&"]/g, '')}" class="${picked.has(x.t) ? 'on' : ''}" ${w.on ? '' : 'disabled'}>${tokenLogoHtml(x.t, 16, x.sym)}${String(x.sym).replace(/[<>&"]/g, '')}</button>`).join('')}</div>
    <p class="lg-dim">Checked every 5 minutes. Up to 12 tokens, on PulseX, Liberty, 9mm, 9inch and others like them. On a small token, pick a small amount.</p>
    ${chk('data-srv-wdaily', !!w.daily, 'Daily whale report each evening: the day\u2019s top 5 buys and sells by real wallets, where the money went, and new money over the bridge')}
    <div class="srv-ph">Mornings</div>
    ${chk('data-srv-morning', !!p.morning, 'Morning summary after the daily close (07:13 UTC): PLS overnight, which tokens changed trend, the biggest moves and yesterday\u2019s biggest whale')}
    <div class="srv-ph">Quiet hours</div>
    <label class="srv-chk"><input type="checkbox" data-srv-quiet ${p.quiet.on ? 'checked' : ''}> <span>No alerts from <select data-srv-qfrom class="srv-sel" ${p.quiet.on ? '' : 'disabled'}>${hours(p.quiet.from)}</select> to <select data-srv-qto class="srv-sel" ${p.quiet.on ? '' : 'disabled'}>${hours(p.quiet.to)}</select></span></label>
    ${p.quiet.on ? chk('data-srv-qurgent', p.quiet.urgent, 'Still tell me straight away when a stop is reached') : ''}
    <p class="lg-dim">${p.quiet.on ? 'Anything held back arrives as one summary when your quiet hours end. Times are on this device\'s clock, and follow it when the clocks change (once Garage369 has been opened).' : 'Pick hours with no alerts, for example overnight.'}</p>
  </div>`;
}

// iPhones only allow notifications from a site on the Home Screen, and what's kept there is separate from Safari: alerts set in the browser don't follow.
const srvNeedsHome = () => isIOS() && !(matchMedia('(display-mode: standalone)').matches || navigator.standalone);
async function srvEnablePush() {
  if (srvNeedsHome()) { srv.home = !srv.home; srv.msg = ''; return paRender(); }
  if (!pushPossible()) { srv.msg = 'This browser can\'t receive notifications from websites. Try Chrome, Edge, Firefox or Safari (installed to the Home Screen), or use Telegram.'; return paRender(); }
  srv.busy = true; srv.msg = ''; paRender();
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Notifications were blocked. Allow them for this site in your browser settings, then try again.');
    const reg = await (navigator.serviceWorker.getRegistration() .then(r => r || navigator.serviceWorker.register('sw.js'))).then(() => navigator.serviceWorker.ready);
    const key = await srvRpc('alerts_vapid_public', {});
    if (!key) throw new Error('The alerts server isn\'t ready yet. Try again in a minute.');
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) });
    const j = sub.toJSON();
    await srvRpc('alerts_register', { p_secret: srvSecret(), p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
    await srvRefresh(); srvSync();
    srv.msg = '✓ Phone alerts are on for this device.'; if (typeof vcMark === 'function') vcMark('alert');
  } catch (e) { srv.msg = e.message || String(e); }
  srv.busy = false; paRender();
}
async function srvOff() {
  if (!confirm('Turn off alerts when Garage369 is closed (phone and Telegram) for this device?')) return;
  srv.disabling = true;
  clearTimeout(srvSyncTimer);
  try {
    await srvRpc('alerts_forget', { p_secret: srvSecret() });
  } catch (_) {
    srv.disabling = false;
    srv.msg = 'Could not confirm switch-off. Alerts may still arrive. Reconnect and try again.';
    paRender();
    return;
  }
  srv.status = null;
  srv.lastAlerts = srv.lastTrades = '';
  srv.syncFailed = srv.disabling = false;
  try { const reg = await navigator.serviceWorker?.getRegistration(); const sub = await reg?.pushManager?.getSubscription(); await sub?.unsubscribe(); } catch (_) {}
  try { localStorage.removeItem(SRV_KEY); } catch (_) {}
  srv.status = null; srv.msg = 'Turned off. Your alerts still ring while Garage369 is open.'; paRender();
}
async function srvShield(on) {
  try { await srvRpc('alerts_register', { p_secret: srvSecret(), p_shield: on }); await srvRefresh(); } catch (e) { srv.msg = e.message; }
  paRender();
}
async function srvTelegram() {
  srv.busy = true; paRender();
  if (!(await srvBot())) { srv.busy = false; srv.msg = "Couldn't reach Garage369's server: check your connection and try again."; return paRender(); }
  try {
    const w = srvWish(), p = srvPrefs(); if (w.saved) { p.whale = { ...p.whale, daily: w.daily }; p.morning = w.morning; p.liq = w.liq; }
    await srvRpc('alerts_register', { p_secret: srvSecret(), ...(w.saved ? { p_shield: w.shield } : {}) });          // make sure this device exists on the server
    // what they set goes along now: most people stay in Telegram, and an alert only sent on the way back would never ring
    const [code] = await Promise.all([srvRpc('alerts_tg_code', { p_secret: srvSecret() }), srvFlush(true), w.saved ? srvRpc('alerts_prefs', { p_secret: srvSecret(), p_prefs: p }).catch(() => {}) : 0]);
    // iPhones block a window opened after waiting for the server, so show a real link to tap as well
    srv.tgLink = `https://t.me/${srv.bot}?start=${encodeURIComponent(code)}`;
    if (!isIOS()) window.open(srv.tgLink, '_blank', 'noopener');
    srv.msg = 'Tap “Open Telegram”, then tap Start there. That\'s all.';
    setTimeout(async () => { await srvRefresh(); srvSync(); paRender(); }, 15000);
  } catch (e) { srv.msg = e.message || String(e); }
  srv.busy = false; paRender();
}

// "Send me a test alert": the server sends this device one message (at most one a minute), so people can see it works.
async function srvTest() {
  srv.busy = true; srv.msg = 'Sending…'; paRender();
  try {
    const r = await fetch(`${LEAGUE_URL}/functions/v1/alerts-check?test=1`, { signal: AbortSignal.timeout(20000), method: 'POST', headers: { 'content-type': 'application/json', apikey: LEAGUE_KEY }, body: JSON.stringify({ secret: srvSecret() }) });
    const j = await r.json().catch(() => ({}));
    srv.msg = j.ok ? `✓ ${j.msg} It should arrive within a few seconds.` : (j.msg || 'Couldn\'t send a test right now: try again in a minute.');
  } catch (_) { srv.msg = 'Couldn\'t reach Garage369\'s server: check your connection and try again.'; }
  srv.busy = false; paRender();
}
// Not linked yet: what they would get, in one sentence, so nothing arrives that they didn't expect.
function srvWillSay() {
  const A = pa.list.filter((a) => !a.firedAt), n = A.length, w = srvWish(), L = [n ? `your ${n === 1 ? 'price alert' : `${n} price alerts`}` : 'your price alerts', w.daily && 'the evening whale report', w.morning && 'the morning summary', w.shield && 'trend changes', w.liq && 'money leaving a token'].filter(Boolean);
  return `${n ? `<b>${n === 1 ? `Alert set: ${cleanLabel(A[0].sym, 16)} ${A[0].dir} ${paFmt(A[0].usd)}.` : `${n} alerts set.`}</b> For now ${n === 1 ? 'it only rings' : 'they only ring'} while Garage369 is open. ` : ''}Pick one, free, and you get ${L.length > 1 ? `${L.slice(0, -1).join(', ')} and ${L.at(-1)}` : L[0]} even when it's closed.${w.shield || L.length > 1 ? ' Change what you get in step 3.' : ''}`;
}
// The section at the top of the Price alerts window.
function srvAlertsHtml(opt = {}) {
  if (!(typeof LEAGUE_URL !== 'undefined' && LEAGUE_URL)) return '';
  const st = srv.status, on = srvOn(), home = srvNeedsHome();
  const rows = on ? `<div class="srv-on">
      <div>${st.push ? '<b>Phone notifications: on</b>' : 'Phone notifications: off'} · ${st.telegram ? '<b>Telegram: on</b>' : 'Telegram: off'}</div>
      <button data-srv-test class="srv-test" ${srv.busy ? 'disabled' : ''}>Send me a test alert</button>
      <div class="srv-btns">${!st.push ? '<button data-srv-push class="lg-link">Turn on phone notifications</button>' : ''}${!st.telegram ? `<button data-srv-tg class="lg-link">${srv.bot ? 'Link Telegram' : 'Telegram (coming soon)'}</button>` : ''}<button data-srv-off class="lg-link">Turn off</button></div>
      ${opt.prefs === false ? '' : `<button data-srv-prefs class="srv-prefs-btn">Choose your alerts ${srv.showPrefs ? '▲' : '▼'}</button>
      ${srv.showPrefs ? srvPrefsHtml() : ''}`}</div>`
    : `<p>${srvWillSay()}</p>
      <div class="srv-btns">${(home ? ['tg', 'push'] : ['push', 'tg']).map((k, i) => `<button data-srv-${k} class="${i ? 'wm-sec' : 'wm-pri'}" ${srv.busy ? 'disabled' : ''}>${k === 'tg' ? `${ico('telegram')} Telegram` : `${ico('phone')} Phone notifications`}</button>`).join('')}</div>
      ${home && !srv.home ? '<p class="lg-dim">On an iPhone, Telegram is quicker. Phone notifications need Garage369 on your Home Screen first.</p>' : ''}`;
  return `<div class="srv-box">${opt.prefs === false ? '' : `<div class="srv-h">${ico('bell')} Even when Garage369 is closed</div>`}${rows}
    ${home && srv.home && !(st && st.push) ? `<ol class="srv-home"><li>Tap your browser's <b>Share</b> button (a square with an arrow).</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open Garage369 from your Home Screen and set your alert again there. Your iPhone keeps the two apart, so this one doesn't follow.</li></ol>` : ''}
    ${srv.tgLink && !(st && st.telegram) ? `<a class="wm-pri srv-tg-open" href="${srv.tgLink}" target="_blank" rel="noopener">Open Telegram</a>` : ''}
    ${on && srv.syncFailed ? '<p role="status" class="srv-msg">Changes haven’t synced. Phone and Telegram alerts may be out of date. Retrying while the app is open.</p>' : ''}
    ${srv.msg ? `<p class="srv-msg">${String(srv.msg).replace(/[<>&]/g, '')}</p>` : ''}
    <p class="lg-dim">Your alert lines and a notification address are kept on Garage369's server so it can tell you. No account, no name, no wallet.</p></div>`;
}
function bindServerAlerts() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-srv-push],[data-srv-tg],[data-srv-off],[data-srv-open],[data-srv-prefs],[data-srv-wtok],[data-srv-test]'); if (!b || b.disabled) return;
    if (b.hasAttribute('data-srv-test')) return srvTest();
    if (b.hasAttribute('data-srv-prefs')) { srv.showPrefs = !srv.showPrefs; return paRender(); }
    if (b.hasAttribute('data-srv-wtok')) {
      const t = b.getAttribute('data-srv-wtok'), sym = b.getAttribute('data-sym');
      return srvSetPref(p => { const has = p.whale.tokens.some(x => x.t === t); p.whale.tokens = has ? p.whale.tokens.filter(x => x.t !== t) : p.whale.tokens.concat([{ t, sym }]).slice(0, 12); });
    }
    if (b.hasAttribute('data-srv-push')) srvEnablePush();
    else if (b.hasAttribute('data-srv-tg')) srvTelegram();
    else if (b.hasAttribute('data-srv-off')) srvOff();
    else if (b.hasAttribute('data-srv-open')) openPriceAlerts('where');
  });
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.matches('[data-srv-wish]')) { srvWishSet(el.getAttribute('data-srv-wish'), el.checked); const s = document.querySelector('.al-where .srv-box > p'); if (s && !srvOn()) s.innerHTML = srvWillSay(); }
    else if (el.matches('[data-srv-shield]')) srvShield(el.checked);
    else if (el.matches('[data-srv-pref]')) srvSetPref(p => { p[el.getAttribute('data-srv-pref')] = el.checked; });
    else if (el.matches('[data-srv-trade]')) srvSetPref(p => { p.trade[el.getAttribute('data-srv-trade')] = el.checked; });
    else if (el.matches('[data-srv-near]')) srvSetPref(p => { p.trade.near_pct = Number(el.value); p.trade.near = true; });
    else if (el.matches('[data-srv-quiet]')) srvSetPref(p => { p.quiet.on = el.checked; p.quiet.tz = srvTz(); });
    else if (el.matches('[data-srv-qfrom]')) srvSetPref(p => { p.quiet.from = Number(el.value); p.quiet.tz = srvTz(); });
    else if (el.matches('[data-srv-qto]')) srvSetPref(p => { p.quiet.to = Number(el.value); p.quiet.tz = srvTz(); });
    else if (el.matches('[data-srv-qurgent]')) srvSetPref(p => { p.quiet.urgent = el.checked; });
    else if (el.matches('[data-srv-wdaily]')) srvSetPref(p => { p.whale.daily = el.checked; });
    else if (el.matches('[data-srv-morning]')) srvSetPref(p => { p.morning = el.checked; });
    else if (el.matches('[data-srv-whale-min]')) srvSetPref(p => { p.whale.min_usd = Number(el.value); });
    else if (el.matches('[data-srv-whale]')) srvSetPref(p => {
      p.whale.on = el.checked;
      if (el.checked && !p.whale.tokens.length) p.whale.tokens = srvWhaleChoices().filter(x => ['PLS', 'PLSX', 'HEX'].includes(x.sym)).map(x => ({ t: x.t, sym: x.sym }));
    });
  });
  // tracked trades change through saveState(): keep the server's copy in step (only sends when something changed)
  if (typeof saveState === 'function' && !saveState.__srv) { const orig = saveState; saveState = function () { const r = orig.apply(this, arguments); try { srvSync(); } catch (_) {} return r; }; saveState.__srv = true; }
  srvRefresh().then(() => { srvSync(); paRender(); });
  const refresh = async () => {
    if (!srvHas() || document.hidden || srv.disabling) return;
    await srvRefresh();
    srvSync();
    paRender();
  };
  setInterval(refresh, 60000);
  // back from Telegram, or from an alert: what was linked or rang shows straight away (the bot can need a moment)
  document.addEventListener('visibilitychange', () => { refresh(); if (srv.tgLink) for (const ms of [3000, 9000]) setTimeout(() => { if (srv.tgLink) refresh(); }, ms); });
  window.addEventListener('online', refresh);
}
