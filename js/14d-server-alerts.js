// =========================================================================
// 9d. ALERTS WHEN THE APP IS CLOSED: phone notifications (web push) and Telegram, sent by PulseSignal's server
//     (Supabase: price alerts checked every 5 minutes, Trend Shield changes after each daily close).
//     No account: this device makes a random key and keeps it; the server only ever sees its fingerprint (SHA-256).
//     The server gets: the device's push address, its price alert lines, and (if linked) a Telegram chat id.
// =========================================================================
const SRV_KEY = 'pulsesignal_alert_device';
const srv = { status: null, busy: false, msg: '', bot: null, tgLink: '' };
function srvSecret() {
  let s = null; try { s = localStorage.getItem(SRV_KEY); } catch (_) {}
  if (!s || s.length < 32) { s = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem(SRV_KEY, s); } catch (_) {} }
  return s;
}
const srvHas = () => { try { return !!localStorage.getItem(SRV_KEY); } catch (_) { return false; } };
async function srvRpc(fn, body) {
  const r = await fetch(`${LEAGUE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: LEAGUE_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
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
async function srvRefresh() {
  srvBot();   // the bot's name is needed even before this device has used alerts (so the Telegram button works)
  if (!srvHas()) { srv.status = null; return; }
  try {
    srv.status = await srvRpc('alerts_status', { p_secret: srvSecret() });
    if (srv.status && srv.status.telegram && srv.tgLink) { srv.tgLink = ''; srv.msg = '✅ Telegram linked.'; }
    // alerts that rang on the server: show them as rung here too
    let changed = false;
    for (const f of srv.status.fired || []) { const a = pa.list.find(x => x.id === f.id); if (a && !a.firedAt) { a.firedAt = Date.parse(f.at) || Date.now(); a.firedPx = +f.px; changed = true; } }
    if (changed) { paSave(); paRenderButton(); }
  } catch (_) {}
  await srvBot();
}
// Copy this device's waiting price alerts to the server (called whenever they change).
let srvSyncTimer = 0;
function srvSync() {
  if (!srvOn()) return;
  clearTimeout(srvSyncTimer);
  srvSyncTimer = setTimeout(() => srvRpc('alerts_sync', { p_secret: srvSecret(), p_alerts: pa.list.filter(a => !a.firedAt).map(a => ({ id: a.id, t: a.t, sym: a.sym, dir: a.dir, usd: a.usd })) }).catch(() => {}), 400);
}

async function srvEnablePush() {
  if (isIOS() && !(matchMedia('(display-mode: standalone)').matches || navigator.standalone)) { srv.msg = 'On iPhone: first add PulseSignal to your Home Screen (Share → Add to Home Screen), open it from there, then turn this on.'; return paRender(); }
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
    srv.msg = '✓ Phone alerts are on for this device.';
  } catch (e) { srv.msg = e.message || String(e); }
  srv.busy = false; paRender();
}
async function srvOff() {
  if (!confirm('Turn off alerts when PulseSignal is closed (phone and Telegram) for this device?')) return;
  try { const reg = await navigator.serviceWorker?.getRegistration(); const sub = await reg?.pushManager?.getSubscription(); await sub?.unsubscribe(); } catch (_) {}
  try { await srvRpc('alerts_forget', { p_secret: srvSecret() }); } catch (_) {}
  try { localStorage.removeItem(SRV_KEY); } catch (_) {}
  srv.status = null; srv.msg = 'Turned off. Your alerts still ring while PulseSignal is open.'; paRender();
}
async function srvShield(on) {
  try { await srvRpc('alerts_register', { p_secret: srvSecret(), p_shield: on }); await srvRefresh(); } catch (e) { srv.msg = e.message; }
  paRender();
}
async function srvTelegram() {
  srv.busy = true; paRender();
  if (!(await srvBot())) { srv.busy = false; srv.msg = "Couldn't reach PulseSignal's server: check your connection and try again."; return paRender(); }
  try {
    await srvRpc('alerts_register', { p_secret: srvSecret() });          // make sure this device exists on the server
    const code = await srvRpc('alerts_tg_code', { p_secret: srvSecret() });
    // iPhones block a window opened after waiting for the server, so show a real link to tap as well
    srv.tgLink = `https://t.me/${srv.bot}?start=${encodeURIComponent(code)}`;
    if (!isIOS()) window.open(srv.tgLink, '_blank', 'noopener');
    srv.msg = 'Tap “Open Telegram”, then tap Start in the chat with the bot. Then come back here.';
    srvSync();
    setTimeout(async () => { await srvRefresh(); srvSync(); paRender(); }, 15000);
  } catch (e) { srv.msg = e.message || String(e); }
  srv.busy = false; paRender();
}

// The section at the top of the Price alerts window.
function srvAlertsHtml() {
  if (!(typeof LEAGUE_URL !== 'undefined' && LEAGUE_URL)) return '';
  const st = srv.status, on = srvOn();
  const rows = on ? `<div class="srv-on">
      <div>${st.push ? '📲 <b>Phone notifications: on</b>' : '📲 Phone notifications: off'} · ${st.telegram ? '✈️ <b>Telegram: on</b>' : '✈️ Telegram: off'}</div>
      <label class="srv-chk"><input type="checkbox" data-srv-shield ${st.shield ? 'checked' : ''}> Also tell me when the Trend Shield turns a token up or down</label>
      <div class="srv-btns">${!st.push ? '<button data-srv-push class="lg-link">Turn on phone notifications</button>' : ''}${!st.telegram ? `<button data-srv-tg class="lg-link">${srv.bot ? 'Link Telegram' : 'Telegram (coming soon)'}</button>` : ''}<button data-srv-off class="lg-link">Turn off</button></div></div>`
    : `<p class="lg-dim">Right now these only ring while PulseSignal is open.</p>
      <div class="srv-btns"><button data-srv-push class="wm-pri" ${srv.busy ? 'disabled' : ''}>📲 Phone notifications</button><button data-srv-tg class="wm-sec" ${srv.busy ? 'disabled' : ''}>✈️ Telegram</button></div>`;
  return `<div class="srv-box"><div class="srv-h">🔔 Even when PulseSignal is closed</div>${rows}
    ${srv.tgLink && !(st && st.telegram) ? `<a class="wm-pri srv-tg-open" href="${srv.tgLink}" target="_blank" rel="noopener">✈️ Open Telegram</a>` : ''}
    ${srv.msg ? `<p class="srv-msg">${String(srv.msg).replace(/[<>&]/g, '')}</p>` : ''}
    <p class="lg-dim">Your alert lines and a notification address are kept on PulseSignal's server so it can tell you. No account, no name, no wallet.</p></div>`;
}
function bindServerAlerts() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-srv-push],[data-srv-tg],[data-srv-off],[data-srv-open]'); if (!b || b.disabled) return;
    if (b.hasAttribute('data-srv-push')) srvEnablePush();
    else if (b.hasAttribute('data-srv-tg')) srvTelegram();
    else if (b.hasAttribute('data-srv-off')) srvOff();
    else if (b.hasAttribute('data-srv-open')) openPriceAlerts();
  });
  document.addEventListener('change', (e) => { if (e.target.matches('[data-srv-shield]')) srvShield(e.target.checked); });
  srvRefresh().then(() => { srvSync(); paRender(); });
  setInterval(() => { if (srvHas() && !document.hidden) srvRefresh().then(paRender); }, 60000);
}
