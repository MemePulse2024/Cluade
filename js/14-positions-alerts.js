// =========================================================================
// 7g. POSITION MANAGER · PRICE ALERTS · AI TRACK RECORD
// =========================================================================
function posPrice(p) {
  if (!priceAgeOk(p.address) || (!p.inUsd && !priceAgeOk(p.quoteAddress))) return 0;
  const px = p.inUsd ? Number(getMarketData(p.address)?.priceUsd || 0) : getPairSpotPrice(p.address, p.quoteAddress);
  return Number.isFinite(px) && px > 0 ? px : 0;
}
function posSym(p) { return `${getTokenMeta(p.address).symbol}/${p.inUsd ? 'USD' : getQuoteDisplaySymbol(p.quoteAddress)}`; }
function posR(p) { return Math.max(1e-18, p.entryPrice - (p.origStop || p.stopLoss)); }
// blended result: after "sold half" the first half is locked at the price you sold it
function posResult(p, px) {
  if (Array.isArray(p.fills) && p.fills.length && typeof posLedgerResult === 'function') {   // PUL-80: fill-by-fill ledger
    const res = posLedgerResult(p.fills, px, p.origStop || p.stopLoss);
    if (res) return { r: res.r, pct: res.pct };
  }
  const R = posR(p);
  const f = p.tp1Frac || 0.5;
  const r = p.tp1Done ? f * ((p.halfPx || p.tp1) - p.entryPrice) / R + (1 - f) * (px - p.entryPrice) / R : (px - p.entryPrice) / R;
  const pct = p.tp1Done ? (f * ((p.halfPx || p.tp1) / p.entryPrice - 1) + (1 - f) * (px / p.entryPrice - 1)) * 100 : (px / p.entryPrice - 1) * 100;
  return { r, pct };
}
function posDeadline(p) {
  const pk = pairKeyFor(p.address, p.quoteAddress, p.tf);
  const b = brain.pairs[pk];
  const bars = b ? holdBars(b.genome, p.tf) : (HOLD_CAP[p.tf] || 96);
  return p.lockedAt + bars * getTimeframeSeconds(p.tf) * 1000;
}
// Has the reason for the trade gone away? (trend flipped down on the trade's own timeframe)
function posTrendBroken(p) {
  try {
    const d = derivePairBars(p.address, p.quoteAddress, p.tf, false);
    if (!d || d.bars.length < 120) return null;
    const sub = d.bars.length > 1500 ? d.bars.slice(d.bars.length - 1500) : d.bars;
    const ind = btBuildIndicators(sub, p.tf);
    const n = sub.length, nowSec = Date.now() / 1000;
    const i = sub[n - 1].time + ind.step > nowSec ? n - 2 : n - 1;
    const st = ind.st(), e50 = ind.ema(50);
    if (st.dir[i] === -1 && ind.c[i] < e50[i] && sub[i].time * 1000 > p.lockedAt) return 'the trend has turned down (Supertrend flipped and price closed under the 50 EMA)';
  } catch (_) {}
  return null;
}
// Trend Shield ride (grade 'Shield', from the Best trade card): follow the tested daily rule, not scalp rules.
// The rule exits only when a DAILY CLOSE ends below the trend line (shield_official false), so a dip under the line
// during the day is a warning, the exit line follows the line up as it rises, and there is no time limit.
// row = the token's fresh live_now reading or null; line = the trend line in the trade's own units (0 if unknown).
function shieldAdvice(p, row, px, line, now = Date.now()) {
  const pctTo = (lvl) => `${Math.abs((lvl / px - 1) * 100).toFixed(1)}%`;
  // exit only on a close AFTER the trade began: either the Shield was seen on and then closed down, or the trade was taken
  // on a provisional reading and the next daily close (00:00 UTC, read ~45 min later) did not confirm it
  const closeSince = now - (Math.floor(p.lockedAt / 864e5) + 1) * 864e5 > 45 * 60e3;
  if (row && row.shield_official === false && (p.shieldSeen || closeSince))
    return { kind: 'exit', key: 'shield', msg: 'Trend Shield turned down at the daily close. The tested rule says this is the exit. The actual sale price can differ.', px, action: 'close' };
  if (px >= p.tp2) return { kind: 'win', key: 'tp2', msg: 'Optional target 2 reached. The tested rule would keep riding while the Shield stays on. This alert does not execute a trade.', px, action: 'close' };
  if (line > 0 && line < px && line > p.stopLoss * 1.003)
    return { kind: 'act', key: 'trail', msg: `The Trend Shield line has risen to <b>${formatPrice(line)}</b>. Move your exit line up to follow it.`, px, action: 'trail', trailTo: line };
  if (row && row.shield_live === false || px <= p.stopLoss)
    return { kind: 'warn', key: 'shieldwarn', msg: `Below its trend line today. The tested rule only exits if the daily close (00:00 UTC) ends below it.`, px };
  return { kind: 'hold', key: '', msg: `Riding the Trend Shield: ${pctTo(p.stopLoss)} above the exit line. Exit only on a daily close below it.`, px };
}
function shieldLineFor(p) {
  const row = typeof liveNow !== 'undefined' && liveNow.rows[p.address] && signalFresh(liveNow.rows[p.address]) ? liveNow.rows[p.address] : null;
  const q = p.inUsd ? 1 : getQuoteUsdPrice(p.quoteAddress);
  return { row, line: row && row.line_usd > 0 && q > 0 ? row.line_usd / q : 0 };
}
// What to do right now with an open trade.
function positionAdvice(p) {
  const px = posPrice(p);
  if (!(px > 0)) return { kind: 'wait', key: '', msg: 'Waiting for a live price…', px };
  if (p.grade === 'Shield') {
    const sf = safetyOf(p.address);
    if (sf && sf.level === 'DANGER') return { kind: 'exit', key: 'danger', msg: `⚠ Safety alarm: ${sf.reasons[0]}.`, px, action: 'close' };
    const { row, line } = shieldLineFor(p);
    if (row && row.shield_official === true) p.shieldSeen = true;     // saved with the next state save
    const a = shieldAdvice(p, row, px, line);
    if (a.kind === 'hold' && p.fired && p.fired.shieldwarn) delete p.fired.shieldwarn;   // back above: warn again next dip
    return a;
  }
  const pctTo = (lvl) => `${Math.abs((lvl / px - 1) * 100).toFixed(1)}%`;
  if (px <= p.stopLoss) return p.tp1Done
    ? { kind: 'exit', key: 'be', msg: 'The updated stop was reached. Your result depends on actual sale prices and costs.', px, action: 'close' }
    : { kind: 'exit', key: 'stop', msg: 'The stop was reached. The actual sale price can differ.', px, action: 'close' };
  if (px >= p.tp2) return { kind: 'win', key: 'tp2', msg: 'Target 2 reached. This alert does not execute a trade.', px, action: 'close' };
  const fr = Math.round((p.tp1Frac || 0.5) * 100);
  if (!p.tp1Done && px >= p.tp1) return { kind: 'act', key: 'tp1', msg: `Target 1 reached. Recording a ${fr}% sale moves the tracked stop to entry. Losses are still possible.`, px, action: 'half' };
  if (p.tp1Done && p.trail > 0) {
    const ts = Math.max(p.entryPrice, (p.hi || px) - p.trail * posR(p));
    if (ts > p.stopLoss * 1.003) return { kind: 'act', key: 'trail', msg: `The trailing stop in your plan is now <b>${formatPrice(ts)}</b>.`, px, action: 'trail', trailTo: ts };
  }
  if (Date.now() > posDeadline(p)) return { kind: 'act', key: 'time', msg: 'The time limit in your plan has passed.', px, action: 'close' };
  const sf = safetyOf(p.address);
  if (sf && sf.level === 'DANGER') return { kind: 'exit', key: 'danger', msg: `⚠ Safety alarm: ${sf.reasons[0]}.`, px, action: 'close' };
  const broken = posTrendBroken(p);
  if (broken) return { kind: 'warn', key: 'trend', msg: `Setup weakening: ${broken}.`, px, action: 'close' };
  return { kind: 'hold', key: '', msg: `Holding: ${pctTo(p.tp1Done ? p.tp2 : p.tp1)} to ${p.tp1Done ? 'target 2' : 'target 1'}, ${pctTo(p.stopLoss)} above your stop.`, px };
}

// Start tracking a trade you took (from a graded candidate or the plan on the chart).
function trackCandidate(c) {
  if (!c || !c.lv) return;
  if (!guardAllow()) return;
  const qLow = state.tradeCurrency.toLowerCase();
  const spot = posPrice({ address: c.tLow, quoteAddress: qLow });
  if (!spot) return showToast('Waiting for a fresh price. Nothing logged.');
  const lv = c.lv;
  const entry = c.grade === 'C' && lv.limit ? lv.entry : spot;
  const k = entry / lv.entry;
  state.activePosition = { address: c.tLow, quoteAddress: qLow, inUsd: false, entryPrice: entry, stopLoss: lv.sl * k, origStop: lv.sl * k,
    tp1: lv.tp1 * k, tp2: lv.tp2 * k, tf: c.tf, grade: c.grade, source: 'ai', lockedAt: Date.now(),
    tp1Frac: (c.b && c.b.genome && c.b.genome.tp1Frac) || 0.5, trail: (c.b && c.b.genome && c.b.genome.trail) || 0, hi: entry };
  state.lineWatch = state.lineWatch.filter(w => w.tLow !== c.tLow);
  saveState(); renderPositions(); drawChartPriceLines();
  playSonarPing();
  showToast(isAddr(wallet.address) ? `Tracking ${c.sym} — matching it to your wallet swap…` : `Tracking ${c.sym} — add your wallet address (Wallet) and it will match your real fill automatically`);
  walletSoon();
}
function closePosition(id, why, exitPx, walletTx) {
  const i = state.positions.findIndex(p => p.id === id);
  if (i < 0) return;
  const p = state.positions[i];
  const px = exitPx == null && !walletTx ? posPrice(p) : exitPx;
  if (!Number.isFinite(px) || px <= 0) { showToast('No reliable exit price. Nothing logged.'); return false; }
  // A wallet sale has already recorded its actual fill. Value residual dust separately.
  if (Array.isArray(p.fills) && p.fills.length && typeof posLedger === 'function') {
    const left = posLedger(p.fills).qtyLeft;
    if (left > 0 && walletTx) why += ' · remaining dust valued at last fill (estimate)';
    if (left > 0 && !walletTx) p.fills.push({ side: 'sell', qty: left, px, tx: walletTx || null, t: Math.floor(Date.now() / 1000), rest: true });
  }
  const res = posResult(p, px);
  state.tradeLog.unshift({ pair: posSym(p), entryPrice: p.entryPrice, exitPrice: px, pnlPct: res.pct, r: res.r, tf: p.tf, grade: p.grade,
    source: p.source || 'you', openedAt: p.lockedAt, closedAt: Date.now(), note: why || 'Closed', walletTx: walletTx || null, buyTx: p.walletTx || null,
    ...(p.fills ? { fills: p.fills.map((f) => ({ ...f })) } : {}) });
  state.positions.splice(i, 1);
  if ($('hdr-trade-count')) $('hdr-trade-count').textContent = String(state.tradeLog.length);
  saveState(); renderPositions(); drawChartPriceLines(); renderTrackRecord(); try { renderBestTrade(); } catch (_) {}
  showToast(`Closed ${posSym(p)} · ${res.pct >= 0 ? '+' : ''}${res.pct.toFixed(2)}% (${res.r >= 0 ? '+' : ''}${res.r.toFixed(2)}× your risk) — logged`);
  return true;
}
function soldHalf(id) {
  const p = state.positions.find(x => x.id === id);
  if (!p || p.tp1Done) return false;
  const px = posPrice(p);
  if (!px) { showToast('Waiting for a fresh price. Nothing logged.'); return false; }
  if (Array.isArray(p.fills) && p.fills.length && typeof posLedger === 'function') {
    const L = posLedger(p.fills), q = Math.min(L.qtyLeft, (p.tp1Frac || 0.5) * L.bought);
    if (q > 0) p.fills.push({ side: 'sell', qty: q, px, tx: null, t: Math.floor(Date.now() / 1000) });
    p.qtyLeft = L.qtyLeft - q;
  }
  p.tp1Done = true; p.halfPx = px; p.stopLoss = p.entryPrice;
  saveState(); renderPositions(); drawChartPriceLines();
  showToast(`${Math.round((p.tp1Frac || 0.5) * 100)}% recorded · planned stop now at entry. Losses remain possible.`);
  return true;
}


// ---------- alerts ----------
function notifySupported() { return typeof Notification !== 'undefined'; }
function alertUser(title, body, tone, serverSends, link) {   // serverSends: Garage369's server sends this one to the phone already
  state.alertLog.unshift({ t: Date.now(), title, body, tone: tone || 'info' });
  state.alertLog = state.alertLog.slice(0, 40);
  showToast(`${title} — ${body}`);
  for (const id of ['sonar-toggle-btn', 'price-alert-btn']) { const b = $(id); if (b) { b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring'); setTimeout(() => b.classList.remove('ring'), 1400); } }
  if (state.sonarEnabled) { playSonarPing(); setTimeout(playSonarPing, 350); }
  try { navigator.vibrate && navigator.vibrate([220, 90, 220, 90, 220]); } catch (_) {}
  if (!serverSends) phoneNote(title, body, link);
  try { saveState(); } catch (_) {}
}
// This device's own notification. link: where a tap goes, like '#chart=0x…' (js/07c).
function phoneNote(title, body, link) {
  try {
    if (notifySupported() && Notification.permission === 'granted') {
      const opt = { body, tag: title, renotify: true, silent: false };
      try { const n = new Notification(title, opt); n.onclick = () => { try { window.focus(); if (link) location.hash = link; } catch (_) {} n.close(); }; }
      // Android only lets the installed helper (sw.js) show one: without this, nothing appeared on an Android phone
      catch (_) { navigator.serviceWorker?.getRegistration().then((r) => r && r.showNotification(title, { ...opt, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: './' + (link || '') } })).catch(() => {}); }
    }
  } catch (_) {}
}
async function enablePhoneAlerts() {
  if (!notifySupported()) { showToast('This app can’t show system notifications — you’ll get sound + vibration while Garage369 is open'); renderPositions(); return; }
  try { const r = await Notification.requestPermission(); showToast(r === 'granted' ? 'Phone notifications on ✓' : 'Notifications blocked — sound + vibration still work while open'); } catch (_) {}
  renderPositions();
}
// Watch a buy-order (grade C) or wait-for-trigger (grade D) plan set from the top card / ⚡.
function watchPlan(c) {
  if (!c || (c.grade !== 'C' && c.grade !== 'D')) return;
  const tfSec = getTimeframeSeconds(c.tf);
  const life = c.grade === 'C' ? (c.lv.validBars || 6) * tfSec * 1000 : 24 * 3600e3;
  state.lineWatch = state.lineWatch.filter(w => w.pk !== c.pk).concat([{ pk: c.pk, tLow: c.tLow, qLow: state.tradeCurrency.toLowerCase(), tf: c.tf, grade: c.grade,
    entry: c.lv.entry, sl: c.lv.sl, tp1: c.lv.tp1, tp2: c.lv.tp2, sym: c.sym, until: Date.now() + life, fired: false }]).slice(-8);
  saveState();
}
// One odd price must not ring anything: an alert needs two fresh prices in a row at its line. stamp: which price this is (0 = unknown, taken as it is). (pure)
function alertTwice(seen, key, stamp) { if (!stamp) return true; const was = seen.get(key); if (was === undefined) seen.set(key, stamp); return was !== undefined && was !== stamp; }
const posPast = new Map(), POS_BY_PRICE = new Set(['tp1', 'tp2', 'stop', 'be', 'trail', 'shieldwarn']);
const priceStamp = (t, q) => [t, q].filter(Boolean).reduce((a, x) => a + (Number(getMarketData(x)?.updatedAt) || 0), 0);
// Alerts left to the server (js/14d) are noted in wait until it says they went out. It looks every 5 minutes: after 11 this device gives its own.
const SRV_LATE = 11 * 60e3, posSrv = (key) => typeof srvHandles === 'function' && srvHandles(key), posPhone = () => typeof srvPhone === 'function' && srvPhone();
const srvLate = (at, now) => at > 0 && now - at > SRV_LATE && (posPhone() || !(typeof srvOn === 'function' && srvOn()));
// Runs after every price update (every 15s while open; ~1/min when the browser slows a background tab).
function checkAlerts() {
  let changed = false;
  for (const p of state.positions) {
    const pxNow = posPrice(p), at = priceStamp(p.address, p.inUsd ? '' : p.quoteAddress);
    if (pxNow > (p.hi || 0) && alertTwice(posPast, p.id + ':hi', at)) { p.hi = pxNow; changed = true; posPast.delete(p.id + ':hi'); } else if (!(pxNow > (p.hi || 0))) posPast.delete(p.id + ':hi');
    const adv = positionAdvice(p), k = adv.key, title = (k) => ({ tp1: `Target 1 reached on ${posSym(p)}`, tp2: `Target 2 reached on ${posSym(p)}`, stop: `Stop reached on ${posSym(p)}`, be: `${posSym(p)} updated stop reached`,
      time: `${posSym(p)}: max hold reached`, danger: `Safety alarm on ${posSym(p)}`, trend: `${posSym(p)} setup weakening`, trail: `${posSym(p)}: trailing stop changed`,
      shield: `${posSym(p)}: Trend Shield turned down`, shieldwarn: `${posSym(p)} is below its trend line today` }[k] || posSym(p));
    if (pxNow > 0) for (const x of POS_BY_PRICE) if (x !== k) posPast.delete(p.id + ':' + x);
    if (k && !p.fired[k] && (!POS_BY_PRICE.has(k) || alertTwice(posPast, p.id + ':' + k, at))) {
      p.fired[k] = Date.now(); changed = true;
      if (posSrv(k)) (p.wait = p.wait || {})[k] = p.fired[k];
      alertUser(title(k), adv.msg.replace(/<[^>]+>/g, ''), adv.kind, posSrv(k) && posPhone());
    }
    for (const x of Object.keys(p.wait || {})) if (srvLate(p.wait[x], Date.now())) {
      phoneNote(title(x), `Seen at ${new Date(p.wait[x]).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. Open Garage369 for the price now.`); delete p.wait[x]; changed = true;
    }
  }
  const now = Date.now();
  for (const w of state.lineWatch) {
    if (w.wait && srvLate(w.wait, now)) { phoneNote(`${w.sym}: entry level reached`, `Seen at ${new Date(w.wait).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. Open Garage369 for the price now.`); delete w.wait; changed = true; }
    if (w.fired || now > w.until) continue;
    const px = posPrice({ address: w.tLow, quoteAddress: w.qLow });
    if (!(px > 0)) continue;
    const wk = `plan:${w.pk || w.tLow}`; if (px > w.entry) posPast.delete(wk);
    if (w.grade === 'C' && px <= w.entry) {
      if (!alertTwice(posPast, wk, priceStamp(w.tLow, w.qLow))) continue;
      posPast.delete(wk); w.fired = true; changed = true;
      if (posSrv('entry')) w.wait = w.firedAt = now;
      alertUser(`${w.sym}: entry level reached`, `Price reached the entry level on your chart (${formatPrice(w.entry)}). If you bought, tap “I bought it” to track it.`, 'act', posSrv('entry') && posPhone());
    } else if (w.grade === 'D') {
      const b = brain.pairs[w.pk];
      const c = b ? gradeModel(w.pk, b, false) : null;
      if (c && (c.grade === 'A' || c.grade === 'B')) {
        w.fired = true; changed = true;
        alertUser(`${w.sym} ${w.tf}: entry triggered`, `The setup you were waiting for just fired (grade ${c.grade}). Open Garage369 to review the plan.`, 'act');
      }
    }
  }
  const before = state.lineWatch.length;
  state.lineWatch = state.lineWatch.filter(w => (w.fired ? now - (w.firedAt || 0) < 864e5 : now <= w.until));   // one the server tells about stays a day: its message opens "I bought it"
  if (changed || before !== state.lineWatch.length) { saveState(); }
  renderPositions();
}


// ---------- backup & restore (everything except your private keys) ----------
// Only portable records. Never copy sign-in sessions, device identities, endpoints or consent.
const BACKUP_KEYS = new Set([
  'bt_cfg', 'duels', 'learn15', 'mtab', 'price_alerts', 'shield', 'shield_seen', 'view',
  'wallet_watch', 'pro_active_trade', 'pro_alert_log', 'pro_brain_v1', 'pro_core',
  'pro_custom_tokens', 'pro_deep15', 'pro_depth_v2', 'pro_duels', 'pro_genomes', 'pro_guard',
  'pro_line_watch', 'pro_paper_v1', 'pro_pools_v2', 'pro_positions', 'pro_progress', 'pro_src',
  'pro_trade_log', 'pro_wallet', 'pro_wallet_chain', 'pro_wallet_marks', 'pro_wallet_sync', 'wallets', 'pro_whales'
].map(k => 'pulsesignal_' + k));
try { localStorage.removeItem('pulsesignal_pro_tg'); } catch (_) {}   // Telegram alerts were removed: forget any saved bot token
function makeBackup() {
  try { saveState(); saveBrain(); } catch (_) {}
  const data = {};
  try {
    for (const k of BACKUP_KEYS) {
      const value = localStorage.getItem(k);
      if (value != null) data[k] = value;
    }
  } catch (_) { showToast('Cannot access saved data. Check browser storage.'); return null; }
  if (!Object.keys(data).length) { showToast('No saved data to back up yet.'); return null; }
  return JSON.stringify({ app: 'Garage369', format: 1, savedAt: new Date().toISOString(), keys: Object.keys(data).length, data });
}
function markBackedUp() { try { localStorage.setItem('pulsesignal_pro_last_backup', String(Date.now())); } catch (_) {} renderSettings(); }
function backupDownload() {
  const txt = makeBackup(); if (!txt) return;
  const name = `Garage369-backup-${new Date().toISOString().slice(0, 10)}.json`;
  try {
    const file = new File([txt], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Garage369 backup' }).then(markBackedUp).catch(() => {});
      return;
    }
  } catch (_) {}
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  markBackedUp();
  showToast('Backup saved — if no file appeared, use “Copy backup” instead');
}
async function backupCopy() {
  const txt = makeBackup(); if (!txt) return;
  let ok = false;
  try { await navigator.clipboard.writeText(txt); ok = true; } catch (_) {}
  if (!ok) {
    const ta = $('backup-text');
    if (ta) { ta.value = txt; ta.classList.remove('hidden'); ta.select(); try { ok = document.execCommand('copy'); } catch (_) {} }
  }
  if (ok) markBackedUp();
  showToast(ok ? `Backup copied (${Math.round(txt.length / 1024)} KB) — store it privately` : 'Select the text in the box and copy it');
}
function restoreFrom(txt) {
  let j;
  try { j = JSON.parse(String(txt || '').trim()); } catch (_) { showToast('That isn’t a Garage369 backup (couldn’t read it)'); return false; }
  if (!j || !['Garage369', 'PulseSignal PRO'].includes(j.app) || !j.data || typeof j.data !== 'object') { showToast('That isn’t a Garage369 backup'); return false; }
  const items = Object.entries(j.data).filter(([k,v]) => BACKUP_KEYS.has(k) && typeof v === 'string');
  if (!items.length) { showToast('No portable Garage369 data found.'); return false; }
  if (!confirm('Restore this private backup? Matching trades and settings on this device will be replaced. Only use your own file.')) return false;
  const undo = [];
  try {
    for (const [k,v] of items) {
      const old = localStorage.getItem(k);
      localStorage.setItem(k,v);
      undo.push([k,old]);
    }
  } catch (_) {
    let rolledBack = true;
    for (const [k,v] of undo.reverse()) {
      try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k,v); }
      catch (_) { rolledBack = false; }
    }
    showToast(rolledBack ? 'Restore failed. No changes saved. Check browser storage.' : 'Only part of the backup was restored. Check storage and retry.');
    return false;
  }
  const saved = Date.parse(j.savedAt);
  if (Number.isFinite(saved) && saved <= Date.now()) {
    try { localStorage.setItem('pulsesignal_pro_last_backup', String(saved)); } catch (_) {}
  }
  showToast(`Restored ${items.length} items. Reloading…`);
  setTimeout(() => location.reload(), 900);
  return true;
}

// ---------- settings card (backup) ----------
let setBound = false, restoreArm = 0;
function renderSettings() {
  const el = $('settings-card');
  if (!el) return;
  let last = 0; try { last = Number(localStorage.getItem('pulsesignal_pro_last_backup') || 0); } catch (_) {}
  const days = last ? Math.floor((Date.now() - last) / 86400e3) : null;
  const lastTxt = last ? (days === 0 ? 'today' : `${days} day${days === 1 ? '' : 's'} ago`) : 'never';
  const inp = 'w-full bg-black/50 border border-white/10 rounded-lg px-2.5 py-2 text-[11px] font-mono text-white placeholder-slate-500 focus:outline-none focus:border-pulseCyan';
  const sbtn = 'py-2 rounded-xl bg-white/[0.06] border border-white/10 text-slate-200 font-bold text-[11px]';
  setHTML(el, `
    <h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('backup')} Backup</h2>
    <div class="mt-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07]">
      <div class="flex items-center justify-between text-[11px]"><b class="text-white">Backup</b><span class="font-mono ${days === null || days > 7 ? 'text-solarAmber' : 'text-slate-400'}">last: ${lastTxt}</span></div>
      <p class="text-[10px] text-slate-400 mt-1 leading-snug">Keep backups private. They include trades, watched addresses, models and settings. League sign-in, alert device links and API keys stay on this device. A backup cannot recover a guest League account.</p>
      <div class="grid grid-cols-2 gap-1.5 mt-2">
        <button data-set="dl" class="ps-cta" style="margin-top:0;padding:9px;font-size:12px">Save backup file</button>
        <button data-set="copy" class="${sbtn}">Copy backup</button>
        <button data-set="file" class="${sbtn}">Restore from file</button>
        <button data-set="paste" class="${sbtn}">${restoreArm ? 'Restore pasted text' : 'Paste a backup'}</button>
      </div>
      <textarea id="backup-text" class="${restoreArm ? '' : 'hidden'} ${inp} mt-2 h-20" placeholder="Paste your backup text here, then tap “Restore pasted text”"></textarea>
      <input id="backup-file" type="file" accept=".json,application/json,text/plain" class="hidden" />
    </div>`);
  if (!setBound) {
    setBound = true;
    el.addEventListener('change', (e) => {
      if (e.target.id === 'backup-file' && e.target.files && e.target.files[0]) {
        const fr = new FileReader(); fr.onload = () => restoreFrom(fr.result); fr.readAsText(e.target.files[0]);
      }
    });
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-set]'); if (!b) return;
      const act = b.getAttribute('data-set');
      if (act === 'dl') backupDownload();
      else if (act === 'copy') backupCopy();
      else if (act === 'file') $('backup-file')?.click();
      else if (act === 'paste') {
        if (!restoreArm) { restoreArm = 1; el.__h = ''; renderSettings(); setTimeout(() => $('backup-text')?.focus(), 50); }
        else { const v = $('backup-text')?.value || ''; if (v.trim()) restoreFrom(v); else showToast('Paste the backup text into the box first'); }
      }
    });
  }
}
// ---------- UI: open positions ----------
let posBound = false, limitsOpen = false;
function soldSoFar(p) {
  if (!p.fills?.length) return '';
  const L = posLedger(p.fills);
  if (!(L.sold > 0 && L.bought > 0)) return '';
  const fraction = Math.min(100, 100 * L.sold / L.bought);
  const part = fraction < 0.1 ? 'under 0.1' : fraction.toFixed(1);
  const prefix = `Sold so far · ${part}% of total bought`;
  if (!p.qty) return prefix + ' · manual estimate';
  const unit = p.inUsd ? 'USD' : cleanLabel(getQuoteDisplaySymbol(p.quoteAddress));
  const amount = L.realized === 0 ? '0' : (L.realized < 0 ? '−' : '+') + formatPrice(Math.abs(L.realized));
  return `${prefix} · estimated realised P&L ${amount} ${unit} before gas`;
}

function renderPositions() {
  const el = $('positions-card');
  if (!el) return;
  if (!posBound) {
    posBound = true;
    el.addEventListener('change', (e) => {
      const k = e.target.getAttribute && e.target.getAttribute('data-guard');
      if (!k) return;
      const v = Math.min(Number(e.target.max) || Infinity, Math.max(Number(e.target.min) || 0, Number(e.target.value)));   // stays inside the box's own limits
      if (!(Number(e.target.value) > 0)) e.target.value = guard[k];
      else { guard[k] = k === 'dayR' ? v : Math.round(v); saveGuard(); renderPositions(); try { renderBestTrade(); } catch (_) {} }
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pos]'); if (!b) return;
      const id = b.getAttribute('data-id'), act = b.getAttribute('data-pos');
      if (act === 'half') soldHalf(id);
      else if (act === 'trail') { const p = state.positions.find(x => x.id === id); if (p) { const a = positionAdvice(p); if (a.trailTo) { p.stopLoss = a.trailTo; if (p.fired) delete p.fired.trail; saveState(); renderPositions(); drawChartPriceLines(); showToast(`Stop moved up to ${formatPrice(a.trailTo)}`); } } }
      else if (act === 'swap') { const why = b.getAttribute('data-why') || ''; const p = state.positions.find(x => x.id === id); if (p) openOneTap({ act: positionAdvice(p).action === 'half' ? 'part' : 'all', id, k: why }); }
      else if (act === 'close') closePosition(id, b.getAttribute('data-why') || 'Closed');
      else if (act === 'drop') {
        const p = state.positions.find(x => x.id === id);
        if (p && p.dropArm && Date.now() - p.dropArm < 4000) { state.positions = state.positions.filter(x => x.id !== id); saveState(); drawChartPriceLines(); showToast('Stopped tracking (nothing logged)'); }
        else if (p) { p.dropArm = Date.now(); setTimeout(renderPositions, 4100); }
        renderPositions();
      }
      else if (act === 'view') { const p = state.positions.find(x => x.id === id); if (p) { if (p.tf !== state.timeframe) document.querySelector(`.tf-btn[data-tf="${p.tf}"]`)?.click(); selectCoin(p.address); } }
      else if (act === 'notify') enablePhoneAlerts();
      else if (act === 'limits') { limitsOpen = !limitsOpen; renderPositions(); }
      else if (act === 'review') openWalletModal('review');
    });
  }
  const ps = state.positions;
  const gs = guardStatus();
  const guardHtml = `<div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] font-mono">
      <span class="text-slate-400" title="× risk: the result compared with what you stood to lose at your stop. +1× = you made what you risked; −1× = the stop was hit.">Today <b style="color:${gs.todayR >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${gs.todayR >= 0 ? '+' : ''}${gs.todayR.toFixed(1)}× risk</b><span class="text-slate-600"> · stop for the day at −${guard.dayR}×</span></span>
      <span class="text-slate-400">Open <b class="text-white">${gs.open}</b><span class="text-slate-600">/${guard.maxOpen}</span></span>
      ${gs.streak ? `<span class="text-slate-400">Loss streak <b class="${gs.streak >= guard.streak ? 'text-dangerRed' : 'text-white'}">${gs.streak}</b></span>` : ''}
      <button data-pos="limits" class="ml-auto text-slate-400 underline decoration-dotted">limits</button>
    </div>
    ${gs.level !== 'ok' ? `<div class="mt-2 text-[11px] leading-snug px-2.5 py-2 rounded-lg" style="background:color-mix(in srgb, ${gs.level === 'stop' ? 'var(--color-dangerRed)' : 'var(--color-solarAmber)'} 14%, transparent);border:1px solid color-mix(in srgb, ${gs.level === 'stop' ? 'var(--color-dangerRed)' : 'var(--color-solarAmber)'} 40%, transparent)">${gs.msg}</div>` : ''}
    ${limitsOpen ? `<div class="mt-2 p-2.5 rounded-xl bg-black/40 border border-white/10 grid grid-cols-3 gap-2 text-[10px] font-mono text-slate-400">
      <label class="flex flex-col gap-1">Max open<input data-guard="maxOpen" type="number" min="1" max="10" value="${guard.maxOpen}" class="bg-black/60 border border-white/10 rounded-md px-2 py-1.5 text-white text-[12px]" /></label>
      <label class="flex flex-col gap-1">Daily loss (R)<input data-guard="dayR" type="number" min="0.5" max="20" step="0.5" value="${guard.dayR}" class="bg-black/60 border border-white/10 rounded-md px-2 py-1.5 text-white text-[12px]" /></label>
      <label class="flex flex-col gap-1">Pause after<input data-guard="streak" type="number" min="2" max="10" value="${guard.streak}" class="bg-black/60 border border-white/10 rounded-md px-2 py-1.5 text-white text-[12px]" /></label>
      <span class="col-span-3 text-[9.5px] text-slate-500 leading-snug">1R = what you lose when a trade hits its stop. “Pause after” = losses in a row. The guard warns you; a second tap still lets you trade.</span>
    </div>` : ''}`;
  const notifyBtn = notifySupported() && Notification.permission === 'default'
    ? `<button data-pos="notify" class="text-[10px] font-bold px-2 py-1 rounded-lg bg-pulseCyan/15 border border-pulseCyan/40 text-pulseCyan">Phone alerts</button>` : '';
  const todoSwaps = isAddr(wallet.address) && !(typeof walletUnread === 'function' && walletUnread()) ? unreviewedSwaps().length : 0;   // as on the wallet's own tile: no count while older swaps are still being read
  const reviewHtml = todoSwaps ? `<button data-pos="review" class="mt-2 w-full text-left text-[11px] px-2.5 py-2 rounded-lg bg-solarAmber/10 border border-solarAmber/35 text-solarAmber font-bold">${todoSwaps} wallet swap${todoSwaps === 1 ? '' : 's'} to review — trade or not? →</button>` : '';
  const waiting = state.lineWatch.filter(w => !w.fired);
  const watching = (waiting.length ? `<div class="mt-2 text-[10px] font-mono text-slate-400">Watching ${waiting.map(w => `<b class="text-slate-200">${w.sym} ${w.tf}</b> (${w.grade === 'C' ? 'limit entry' : 'trigger'})`).join(' · ')}</div>` : '') + reviewHtml;
  el.classList.toggle('empty', !ps.length && !waiting.length && guardStatus().level === 'ok' && !limitsOpen && guardStatus().todayR === 0 && !(isAddr(wallet.address) && unreviewedSwaps().length));
  if (!ps.length) {
    setHTML(el, `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('trades')} My Trades <span class="text-slate-500 font-mono normal-case tracking-normal font-semibold">· none open</span></h2>${notifyBtn}</div>
      <p class="text-[11px] text-slate-400 mt-1.5 leading-snug">No open trades. <span data-main>${isAddr(wallet.address) ? 'New swaps of tokens on your list show up here by themselves. Mark any that weren\'t trades.' : 'Load your wallet above: new swaps of tokens on your list then show up here by themselves.'}</span><span data-adv>When you buy, tap <b class="text-white">“✓ I bought it”</b> on the top card and Garage369 tracks it against your lines: it tells you when the price reaches target 1, target 2 or the stop. The decisions stay yours.</span></p>${gs.level !== 'ok' || limitsOpen || gs.todayR !== 0 ? guardHtml : ''}${watching}`);
    return;
  }
  const cards = ps.map(p => {
    const sold = soldSoFar(p);
    const adv = positionAdvice(p);
    const px = adv.px > 0 ? adv.px : p.entryPrice;
    const res = adv.px > 0 ? posResult(p, px) : null;
    const lo = Math.min(p.origStop || p.stopLoss, px), hi = Math.max(p.tp2, px);
    const pos = (v) => `${Math.max(0, Math.min(100, ((v - lo) / Math.max(1e-18, hi - lo)) * 100)).toFixed(1)}%`;
    const col = { exit: 'var(--color-dangerRed)', win: 'var(--color-thrustGreen)', act: 'var(--color-solarAmber)', warn: 'var(--color-solarAmber)', hold: '#94a3b8', wait: '#64748b' }[adv.kind];
    const left = Math.max(0, posDeadline(p) - Date.now());
    const leftTxt = p.grade === 'Shield' ? 'no time limit' : left > 48 * 3600e3 ? `${Math.round(left / 86400e3)}d left` : left > 3600e3 ? `${Math.round(left / 3600e3)}h left` : `${Math.round(left / 60e3)}m left`;
    const btn = (act, label, cls, why) => `<button data-pos="${act}" data-id="${p.id}" ${why ? `data-why="${why}"` : ''} class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${cls}">${label}</button>`;
    return `<div class="mt-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08]">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 min-w-0">${tokenLogoHtml(p.address, 18)}<b class="text-white text-sm">${posSym(p)}</b><span class="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono text-slate-300">${p.tf}${p.grade ? ' · ' + p.grade : ''}</span>${p.walletTx ? `<span class="px-1.5 py-0.5 rounded bg-pulseCyan/15 text-[9.5px] font-bold text-pulseCyan" title="Matched to your on-chain swap">${p.qtyLeft ? formatCompactUnits(p.qtyLeft) : 'synced'}</span>` : (isAddr(wallet.address) ? '<span class="text-[9.5px] text-slate-500">waiting for wallet…</span>' : '')}</div>
        <div class="text-right font-mono tabular">${res ? `<b style="color:${res.pct >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${res.pct >= 0 ? '+' : ''}${res.pct.toFixed(2)}%</b> <span class="text-[10px] text-slate-400" title="× risk: the result compared with what you stood to lose at your stop. +1× = you made what you risked; −1× = the stop was hit.">${res.r >= 0 ? '+' : ''}${res.r.toFixed(2)}× risk</span>` : 'P&L unavailable'}</div>
      </div>
      ${sold ? `<div class="mt-1 text-[11px] text-slate-300">${sold}</div>` : ''}
      <div class="relative h-2 mt-2.5 rounded-full" style="background:linear-gradient(90deg, rgba(255,46,110,.55) 0 ${pos(p.entryPrice)}, rgba(0,245,155,.35) ${pos(p.entryPrice)} ${pos(p.tp1)}, rgba(0,245,155,.7) ${pos(p.tp1)} 100%)">
        ${res ? `<span class="absolute -top-1 h-4 w-1 rounded bg-white" style="left:${pos(px)};box-shadow:0 0 10px #19e6ff"></span>` : ''}
      </div>
      <div class="flex justify-between text-[9.5px] font-mono text-slate-400 mt-1"><span>${p.grade === 'Shield' ? 'Exit line' : 'Stop'} ${formatPrice(p.stopLoss)}${p.tp1Done ? ' (at your buy)' : ''}</span><span>Bought ${formatPrice(p.entryPrice)}</span><span>Target 1 ${p.tp1Done ? '✓' : formatPrice(p.tp1)}</span><span>Target 2 ${formatPrice(p.tp2)}</span></div>
      <div class="mt-2 text-[11px] leading-snug px-2 py-1.5 rounded-lg" style="background:color-mix(in srgb, ${col} 12%, transparent);border:1px solid color-mix(in srgb, ${col} 35%, transparent);color:#e5e7eb">${adv.msg}</div>
      <div class="flex flex-wrap items-center gap-1.5 mt-2">
        ${adv.action === 'half' ? btn('half', `✓ Sold ${Math.round((p.tp1Frac || 0.5) * 100) === 50 ? 'half' : Math.round((p.tp1Frac || 0.5) * 100) + '%'}`, 'bg-solarAmber text-black') : ''}
        ${adv.action === 'trail' ? btn('trail', '✓ Moved stop', 'bg-pulseCyan text-black') : ''}
        ${adv.action === 'close' ? btn('close', '✓ I sold it', 'bg-white text-black', adv.key || 'Closed') : btn('close', 'Sell / close', 'bg-white/[0.07] border border-white/10 text-slate-200', 'Closed early')}
        ${adv.action === 'half' || adv.action === 'close' ? btn('swap', 'Swap now', 'bg-pulseCyan text-black', adv.key || '') : ''}
        ${btn('view', 'Chart', 'bg-white/[0.04] border border-white/10 text-slate-300')}
        ${p.dropArm && Date.now() - p.dropArm < 4000 ? btn('drop', 'Tap again to remove', 'bg-dangerRed/20 text-dangerRed') : btn('drop', '✕', 'bg-transparent text-slate-500')}
        <span class="ml-auto text-[10px] font-mono text-slate-500">${leftTxt}</span>
      </div>
    </div>`;
  }).join('');
  const risk = ps.filter(p => !p.tp1Done && p.stopLoss < p.entryPrice).length;
  setHTML(el, `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('trades')} My Trades <span class="text-slate-400 font-mono">(${ps.length})</span></h2>${notifyBtn}</div>
    ${guardHtml}
    ${risk > 1 ? `<div class="mt-1.5 text-[10px] text-solarAmber leading-snug">${risk} trades still have money at risk — PulseChain tokens mostly move together, so this is closer to one bigger bet on PLS.</div>` : ''}
    ${cards}<p class="text-[11px] text-slate-400 mt-2 leading-snug">Results are at the latest price, before what selling would cost (pool fees and price impact).</p>${watching}`);
}

// ---------- UI: track record of the AI's own calls ----------
let trRange = 'all', trBound = false;
// live results week by week: are the bars getting taller?
function weeklyBars(calls) {
  const wk = 7 * 86400, nowS = Date.now() / 1000, W = [];
  for (let k = 5; k >= 0; k--) {
    const a = nowS - (k + 1) * wk, b = nowS - k * wk;
    const c = calls.filter(t => (t.exitTime || 0) >= a && (t.exitTime || 0) < b);
    W.push({ n: c.length, avg: c.length ? c.reduce((x, t) => x + t.r, 0) / c.length : 0, lab: k === 0 ? 'this wk' : `${k}w ago` });
  }
  if (W.filter(w => w.n).length < 2) return '';
  const mx = Math.max(0.2, ...W.map(w => Math.abs(w.avg)));
  return `<div class="mt-3 text-[10px] font-mono uppercase tracking-wider text-slate-500">Week by week (per call, $10 risked)</div>
    <div class="grid grid-cols-6 gap-1 mt-1 items-end" style="height:74px">${W.map(w => `<div class="flex flex-col items-center justify-end h-full">
      <div class="text-[9px] font-mono ${w.n ? (w.avg >= 0 ? 'text-thrustGreen' : 'text-dangerRed') : 'text-slate-600'}">${w.n ? per10(w.avg).replace('.00', '') : '—'}</div>
      <div class="w-full rounded-t" style="height:${w.n ? Math.max(3, Math.abs(w.avg) / mx * 40) : 2}px;background:${!w.n ? '#334155' : w.avg >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'};opacity:${w.n ? 0.85 : 0.5}"></div></div>`).join('')}</div>
    <div class="grid grid-cols-6 gap-1 text-[8.5px] text-slate-500 text-center font-mono">${W.map(w => `<span>${w.lab}<br>${w.n} calls</span>`).join('')}</div>`;
}
function renderTrackRecord() {
  const el = $('track-card');
  if (!el) return;
  if (!trBound) { trBound = true; el.addEventListener('click', (e) => { const b = e.target.closest('[data-tr]'); if (b) { trRange = b.getAttribute('data-tr'); renderTrackRecord(); } }); }
  const since = trRange === '7d' ? Date.now() - 7 * 86400e3 : trRange === '30d' ? Date.now() - 30 * 86400e3 : 0;
  const calls = brain.paper.filter(t => t.status === 'closed' && !t.void && typeof t.r === 'number' && (t.exitTime || 0) * 1000 >= since)
    .sort((a, b) => (a.exitTime || 0) - (b.exitTime || 0));
  const open = brain.paper.filter(t => t.status !== 'closed').length;
  const chips = ['7d', '30d', 'all'].map(k => `<button data-tr="${k}" class="px-2 py-0.5 rounded-md text-[10px] font-bold ${trRange === k ? 'bg-white text-black' : 'bg-white/[0.06] text-slate-300'}">${k === 'all' ? 'All' : k}</button>`).join('');
  const mineHtml = yourStatsHtml(since);
  const head = `<div class="flex items-center justify-between gap-2"><h2 class="text-xs font-extrabold uppercase tracking-wider text-white">${ico('track')} AI Track Record</h2><div class="flex gap-1">${chips}</div></div>
    <p class="text-[10.5px] text-slate-400 mt-1 leading-snug">Every buy call the AI makes is followed live with pretend money, with its real stop, targets and fees. No hindsight. Money shown as if you risked <b class="text-slate-200">$10 on each call</b>.</p>`;
  if (!calls.length) {
    setHTML(el, `${head}<div class="mt-3 text-[11px] text-slate-400 leading-snug">No calls closed ${trRange === 'all' ? 'yet' : 'in this period'}${open ? ` · <b class="text-white">${open}</b> open right now` : ''}. Results appear here as each call hits its stop, targets or time limit — this is the honest scoreboard to check before trusting it with bigger size.</div>${mineHtml}`);
    return;
  }
  const rs = calls.map(t => t.r);
  const n = rs.length, wins = rs.filter(r => r > 0).length;
  const total = rs.reduce((a, r) => a + r, 0);
  const gw = rs.filter(r => r > 0).reduce((a, r) => a + r, 0), gl = -rs.filter(r => r < 0).reduce((a, r) => a + r, 0);
  let eq = 0, peak = 0, dd = 0, acct = 1;
  const curve = [0];
  for (const r of rs) { eq += r; curve.push(eq); peak = Math.max(peak, eq); dd = Math.min(dd, eq - peak); acct *= 1 + 0.01 * r; }
  const W = 300, H = 70, mn = Math.min(0, ...curve), mx = Math.max(0.5, ...curve);
  const pts = curve.map((v, i) => `${(i / Math.max(1, curve.length - 1) * W).toFixed(1)},${(H - 4 - (v - mn) / (mx - mn) * (H - 8)).toFixed(1)}`).join(' ');
  const zeroY = (H - 4 - (0 - mn) / (mx - mn) * (H - 8)).toFixed(1);
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="w-full h-[70px] mt-2"><defs><linearGradient id="trg" x1="0" x2="1"><stop offset="0" stop-color="#19e6ff"/><stop offset=".55" stop-color="#ff7a1a"/><stop offset="1" stop-color="#ff2a3d"/></linearGradient></defs>
    <line x1="0" x2="${W}" y1="${zeroY}" y2="${zeroY}" stroke="rgba(255,255,255,.15)" stroke-dasharray="3 3"/><polyline points="${pts}" fill="none" stroke="url(#trg)" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  const group = (keyFn) => { const m = {}; for (const t of calls) { const k = keyFn(t); (m[k] = m[k] || []).push(t.r); } return Object.entries(m).map(([k, a]) => ({ k, n: a.length, r: a.reduce((x, y) => x + y, 0) })).sort((a, b) => b.r - a.r); };
  const byTf = group(t => t.tf || parsePk(t.pk).tf), byTok = group(t => getTokenMeta(parsePk(t.pk).tLow).symbol);
  const pill = (g) => `<span class="ps-stat">${g.k} <b style="color:${g.r >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${per10(g.r)}</b><span class="text-slate-500"> ${g.n} call${g.n === 1 ? '' : 's'}</span></span>`;
  const big = (k, v, col) => `<div class="ps-tile"><div class="k">${k}</div><div class="v" style="color:${col || '#fff'}">${v}</div></div>`;
  const last = calls.slice(-6).reverse().map(t => `<div class="flex justify-between text-[10.5px] font-mono py-0.5"><span class="text-slate-300">${getTokenMeta(parsePk(t.pk).tLow).symbol} ${t.tf || parsePk(t.pk).tf} · ${t.reason}</span><b style="color:${t.r >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${per10(t.r)}</b></div>`).join('');
  setHTML(el, `${head}
    <div class="ps-tiles" style="margin-top:10px">${big('Total', per10(total), total >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)')}${big('Calls won', `${wins}/${n}`)}${big('Per call', per10(total / n), total >= 0 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)')}${big('Won per $1 lost', gl > 0 ? '$' + (gw / gl).toFixed(2) : '—')}</div>
    ${svg}
    <div class="text-[11px] text-slate-300 mt-1 leading-snug">Taking every call with 1% of your account at risk: <b style="color:${acct >= 1 ? 'var(--color-thrustGreen)' : 'var(--color-dangerRed)'}">${acct >= 1 ? '+' : ''}${((acct - 1) * 100).toFixed(1)}%</b> · worst losing run ${per10(dd)} · ${n} calls${open ? ` · ${open} still open` : ''}</div>
    ${weeklyBars(calls)}
    <div class="ps-stats">${byTf.map(pill).join('')}</div>
    <div class="ps-stats" style="margin-top:5px">${byTok.slice(0, 6).map(pill).join('')}</div>
    <div class="mt-2.5">${last}</div>${mineHtml}`);
}
