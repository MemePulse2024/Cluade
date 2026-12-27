// =========================================================================
// 13. SHARE CARD: a picture of a token's Token check, Selling check and Trend Shield to post anywhere.
//     Facts only, no buy/sell calls, and every card carries the not-financial-advice line and, after launch, the site address.
// =========================================================================
const SHARE_SITE = psSite();   // the address Garage369 is open at (js/02-helpers.js)

// Treat outside token labels as untrusted, even on a canvas or in a filename.
function cardSymbol(value) {
  const s = String(value || '').trim();
  return /^[a-z0-9_$-]{1,14}$/i.test(s) &&
    !/garage369|pulsesignal|memepulse|https?|www|league/i.test(s.replace(/[^a-z0-9]/gi, '')) ? s : 'Token';
}

// Keep each warning but leave out names supplied by the explorer.
function cardCheckText(text) {
  return String(text)
    .replace(/^(Code is public \(verified on the explorer\)).*$/s, '$1')
    .replace(/^Owner is the .* contract \(.*$/s, 'Owner is a contract with published code')
    .replace(/, through the .* contract \(e[.]g[.] rewards\).*$/s, ', through a contract with published code');
}

function shareWrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/), lines = [];
  let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  return lines;
}

// The pens the League pictures share (duel results and the monthly recap): race and plain letters, a car, a glowing line.
function cardPen(x, art) {
  const race = (s) => `italic 400 ${s}px "Russo One", Impact, sans-serif`, plain = (w, s) => `${w} ${s}px Inter, "Segoe UI", Roboto, Arial, sans-serif`;
  const text = (s, px, py, font, col, al = 'left', max = 980) => { x.font = font; x.fillStyle = col; x.textAlign = al; x.fillText(s, px, py, max); };
  const car = (i, pts, dx, dy, dw) => { x.save(); x.beginPath(); pts.forEach(([a, b]) => x.lineTo(a, b)); x.clip(); if (art.naturalWidth) { const w = art.naturalWidth / 2, h = art.naturalHeight / 3; x.drawImage(art, (i % 2) * w, Math.floor(i / 2) * h, w, h, dx, dy, dw, dw); } x.restore(); };
  const line = (pts, col, width = 9) => { x.save(); x.strokeStyle = col; x.lineWidth = width; x.lineJoin = x.lineCap = 'round'; x.shadowColor = col; x.shadowBlur = 24; x.beginPath(); pts.forEach(([a, b]) => x.lineTo(a, b)); x.stroke(); const e = pts[pts.length - 1]; x.fillStyle = '#fff'; x.beginPath(); x.arc(e[0], e[1], width + 3, 0, 7); x.fill(); x.restore(); };
  return { race, plain, text, car, line };
}

function drawShareCard(tLow) {
  const W = 1080, H = 1350, P = 72, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d'), F = (w, s) => `${w} ${s}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  const col = { ok: '#00e68a', info: '#cbd5e1', caution: '#fbbf24', danger: '#ff3b6b' };
  // background
  const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#111116'); bg.addColorStop(1, '#050506');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const bar = x.createLinearGradient(0, 0, W, 0); bar.addColorStop(0, '#ff2a3d'); bar.addColorStop(0.5, '#ff7a1a'); bar.addColorStop(1, '#19e6ff');
  x.fillStyle = bar; x.fillRect(0, 0, W, 10);
  // header
  const meta = getTokenMeta(tLow), px = priceAgeOk(tLow) ? getLivePriceUsd(tLow) : null;
  x.fillStyle = '#ff7a1a'; x.font = F('italic 900', 34); x.fillText(PUBLIC_LAUNCH ? 'GARAGE369' : 'PULSECHAIN', P, 92);
  x.fillStyle = '#94a3b8'; x.font = F('500', 28); x.textAlign = 'right';
  x.fillText(new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), W - P, 92); x.textAlign = 'left';
  x.fillStyle = '#fff'; x.font = F('800', 92); x.fillText(cardSymbol(meta.symbol).slice(0, 12), P, 210);
  x.fillStyle = '#cbd5e1'; x.font = F('500', 34); x.fillText(px > 0 ? `$${formatPrice(px)}` : 'Price unavailable', P, 262);
  x.fillStyle = '#64748b'; x.font = F('400', 24); x.fillText(`Contract ${tLow.slice(0, 8)}…${tLow.slice(-6)} · PulseChain`, P, 302);
  let y = 332;
  const section = (title) => { y += 28; x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(P, y, W - 2 * P, 2); y += 52; x.fillStyle = '#fff'; x.font = F('800', 32); x.fillText(title, P, y); y += 14; };
  const line = (lvl, text, size = 27) => {
    x.font = F('500', size);
    const lines = shareWrap(x, text, W - 2 * P - 44);
    lines.slice(0, 2).forEach((l, i) => {
      y += size + 14;
      if (i === 0) { x.fillStyle = col[lvl] || col.info; x.beginPath(); x.arc(P + 10, y - size / 3, 8, 0, 7); x.fill(); }
      x.fillStyle = lvl === 'ok' || lvl === 'info' ? '#e2e8f0' : col[lvl]; x.fillText(l, P + 36, y);
    });
  };
  // Trend Shield
  section('🛡 Trend Shield (daily, in $)');
  const sh = typeof shield !== 'undefined' ? shield.res[tLow] : null;
  if (sh && sh.ready) {
    const since = new Date(sh.since * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    line(sh.on ? 'ok' : 'danger', `${sh.on ? '▲ Uptrend' : '▼ Downtrend'} since ${since}: closed ${sh.on ? 'above' : 'below'} its ${sh.N}-day average`, 30);
  } else line('info', 'Not enough daily history to read yet');
  // Token check
  section('🔍 Token check');
  const r = typeof contractChecks !== 'undefined' ? contractChecks[tLow] : null;
  if (r && r.verdict && r.items) {
    line(r.verdict.lvl, r.verdict.text, 30);
    const order = { danger: 0, caution: 1, ok: 2, info: 3 };
    r.items.slice().sort((a, b) => order[a.lvl] - order[b.lvl]).slice(0, 5).forEach(i => line(i.lvl, cardCheckText(i.text)));
  } else line('info', 'Not checked yet');
  // Selling check
  const s = typeof sellChecks !== 'undefined' ? sellChecks[tLow] : null;
  if (s && s.rows) {
    section(`💧 Selling on ${scAsked(s)} right now`);
    scRows(tLow).forEach(rw => line(scLevel(rw.loss), `Sell $${rw.usd.toLocaleString('en-GB')} → get ≈ $${rw.got.toLocaleString('en-GB', { maximumFractionDigits: rw.got < 1000 ? 2 : 0 })} (lose ${(rw.loss * 100).toFixed(1)}%)`));
  }
  // footer
  x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(P, H - 170, W - 2 * P, 2);
  x.fillStyle = '#19e6ff'; x.font = F('700', 32); x.fillText(PUBLIC_LAUNCH ? SHARE_SITE : 'PulseX snapshot', P, H - 112);
  x.fillStyle = '#64748b'; x.font = F('400', 23);
  x.fillText('Information only, not financial advice. Automatic checks can miss things.', P, H - 70);
  x.fillText('Crypto can fall to zero. Free, open-source PulseChain tools.', P, H - 38);
  return c;
}

// Make the picture file for a token, then share it (phone share sheet) or save it.
async function shareCardFile(tLow) {
  const c = drawShareCard(tLow), sym = cardSymbol(getTokenMeta(tLow).symbol);
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  if (!blob) return null;
  const name = `card-${String(sym).replace(/[^\w-]/g, '')}.png`;
  return { blob, name, file: new File([blob], name, { type: 'image/png' }), text: PUBLIC_LAUNCH ? `${sym} on Garage369: Token check, Selling check and Trend Shield. https://${SHARE_SITE}/#t=${tLow}` : `${sym} · PulseChain snapshot. Automated checks can miss risks.` };
}
async function sendShareCard(tLow, mode) {
  const f = await shareCardFile(tLow); if (!f) return showToast('Couldn\'t make the picture');
  if (mode === 'share' && navigator.canShare && navigator.canShare({ files: [f.file] })) {
    try { await navigator.share({ files: [f.file], text: f.text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f.blob); a.download = f.name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  showToast('Picture saved: post it anywhere');
}

// ---------- preview: see the exact picture first, flip between tokens, then share or save ----------
const sharePrev = { t: '', timer: 0, sig: '' };
const shareReady = (t) => {
  const c = typeof contractChecks !== 'undefined' && contractChecks[t], s = typeof sellChecks !== 'undefined' && sellChecks[t];
  const sh = typeof shield !== 'undefined' && shield.res[t];
  return { check: !!(c && c.items && c.items.length && !c.pending), sell: t === PLS_NATIVE.toLowerCase() || !!(s && (s.rows || s.none || s.failed)), shield: !!(sh && (sh.ready || sh.ready === false && !sh.loading)) };
};
function renderSharePreview() {
  const el = $('share-preview'); if (!el || el.classList.contains('hidden')) return;
  const t = sharePrev.t, r = shareReady(t), all = r.check && r.sell && r.shield;
  const sig = JSON.stringify([t, r, contractChecks?.[t]?.at, sellChecks?.[t]?.at, shield?.res?.[t]?.since, priceAgeOk(t) ? getLivePriceUsd(t) : null]);
  if (sig !== sharePrev.sig) {                     // redraw only when something changed
    sharePrev.sig = sig;
    const img = el.querySelector('.sp-img');
    if (img) img.src = drawShareCard(t).toDataURL('image/png');
  }
  el.querySelectorAll('[data-sp-tok]').forEach(b => b.classList.toggle('on', b.dataset.spTok === t));
  const st = el.querySelector('.sp-status');
  if (st) st.innerHTML = all ? '<span class="ok">Preview ready · Check the picture for missing data</span>'
    : `Still loading: ${[!r.check && 'Token check', !r.sell && 'Selling check', !r.shield && 'Trend Shield'].filter(Boolean).join(', ')}… the picture updates by itself`;
  const btns = el.querySelectorAll('[data-sp-send]'); btns.forEach(b => { b.disabled = !r.check; });
}
function openSharePreview(tLow) {
  let el = $('share-preview');
  if (!el) {
    el = document.createElement('div'); el.id = 'share-preview'; el.className = 'ps-modal';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Share card preview');
    document.body.appendChild(el);
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-sp-close]')) return closeSharePreview();
      const tok = e.target.closest('[data-sp-tok]');
      if (tok) { sharePrev.t = tok.dataset.spTok; sharePrev.sig = ''; if (state.selectedAddress.toLowerCase() !== sharePrev.t) selectCoin(sharePrev.t); return renderSharePreview(); }
      const send = e.target.closest('[data-sp-send]'); if (send && !send.disabled) sendShareCard(sharePrev.t, send.dataset.spSend);
    });
  }
  const toks = state.tokens.filter(x => !STABLE_TOKENS_SET.has(x.address.toLowerCase()));
  const canShare = !!(navigator.canShare && navigator.share);
  el.innerHTML = `<div class="wm-card how-card sp-card">
    <div class="how-head"><h2>${ico('share')} Share card</h2><button data-sp-close class="how-x" aria-label="Close">✕</button></div>
    <p class="how-intro">This is exactly what will be posted. Tap a token to preview its card.</p>
    <div class="sp-toks">${toks.map(x => `<button data-sp-tok="${x.address.toLowerCase()}">${String(x.symbol).replace(/[<>&"]/g, '').slice(0, 10)}</button>`).join('')}</div>
    <div class="sp-frame"><img class="sp-img" alt="Share card preview"></div>
    <p class="sp-status lg-dim"></p>
    <div class="wm-btns">${canShare ? '<button data-sp-send="save" class="wm-sec">Save picture</button><button data-sp-send="share" class="wm-pri">Share…</button>' : '<button data-sp-send="save" class="wm-pri">Save picture</button>'}</div></div>`;
  sharePrev.t = tLow; sharePrev.sig = '';
  if (state.selectedAddress.toLowerCase() !== tLow) selectCoin(tLow);
  el.classList.remove('hidden'); document.body.classList.add('welcome-open');
  renderSharePreview();
  clearInterval(sharePrev.timer); sharePrev.timer = setInterval(renderSharePreview, 1000);
}
function closeSharePreview() {
  $('share-preview')?.classList.add('hidden'); clearInterval(sharePrev.timer);
  if (!document.querySelector('.ps-modal:not(.hidden)')) document.body.classList.remove('welcome-open');
}
async function shareTokenCard(tLow) { openSharePreview(tLow); }
function bindShareCard() {
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-share-card]'); if (b) { e.preventDefault(); openSharePreview(state.selectedAddress.toLowerCase()); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('share-preview') && !$('share-preview').classList.contains('hidden')) closeSharePreview(); });
}
