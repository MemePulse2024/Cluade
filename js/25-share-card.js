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

// One look for every picture that leaves the site: the site's own near-black, red, letters and logo.
const CARD_F = 'Barlow, system-ui, sans-serif';
const cardFonts = () => (typeof document !== 'undefined' && document.fonts?.load ? Promise.race([Promise.all(['400', '600', '700', '800'].map((w) => document.fonts.load(`${w} 40px Barlow`)).concat(document.fonts.load('italic 40px "Russo One"'))).catch(() => {}), new Promise((r) => setTimeout(r, 1500))]) : Promise.resolve());
function cardBase(x, W, H) { x.fillStyle = '#0b0c0f'; x.fillRect(0, 0, W, H); x.fillStyle = '#e51d31'; x.fillRect(0, 0, W, 10); }
// The logo, y = the line the letters stand on. Without the public name it says only which chain this is.
function cardLogo(x, px, y, size = 36) {
  x.save(); x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = `italic 400 ${size}px "Russo One", Impact, sans-serif`; x.fillStyle = '#fff';
  if (!PUBLIC_LAUNCH) { x.fillText('PULSECHAIN', px, y); x.restore(); return; }
  const k = size / 19, at = px + 38 * k, g = x.createLinearGradient(4, 0, 28, 0); g.addColorStop(0, '#19e6ff'); g.addColorStop(0.55, '#ff7a1a'); g.addColorStop(1, '#ff2a3d');
  x.save(); x.translate(px, y - 20 * k); x.scale(k, k); x.lineCap = 'round'; x.lineWidth = 3; x.strokeStyle = g; x.beginPath(); x.arc(16, 20, 12, Math.PI, 2 * Math.PI); x.stroke();
  x.strokeStyle = '#fff'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(16, 20); x.lineTo(23, 11); x.stroke(); x.beginPath(); x.arc(16, 20, 2.6, 0, 7); x.fill(); x.restore();
  x.fillText('GARAGE', at, y); const bx = at + x.measureText('GARAGE').width + 9 * k, bh = 19 * k, by = y - 16.5 * k; x.font = `italic 400 ${Math.round(size * 0.62)}px "Russo One", Impact, sans-serif`; const bw = x.measureText('369').width + 18 * k;
  x.fillStyle = '#e51d31'; x.beginPath(); x.moveTo(bx + 4 * k, by); x.lineTo(bx + bw, by); x.lineTo(bx + bw - 4 * k, by + bh); x.lineTo(bx, by + bh); x.closePath(); x.fill(); x.fillStyle = '#fff'; x.fillText('369', bx + 9 * k, y - 2.6 * k); x.restore();
}

// Top right of every test picture: what kind it is, and the same amber PRETEND MONEY mark the League pictures carry.
function cardKind(x, kind, y = 78, right = 1020) {
  x.save(); x.textBaseline = 'alphabetic'; x.textAlign = 'right'; x.font = `600 26px ${CARD_F}`; x.fillStyle = '#a9aeb9'; x.fillText(kind, right, y, 300);
  const r = right - Math.min(300, x.measureText(kind).width || 300) - 22, w = 268;
  x.fillStyle = '#ffb400'; x.beginPath(); x.moveTo(r - w + 12, y - 32); x.lineTo(r, y - 32); x.lineTo(r - 12, y + 12); x.lineTo(r - w, y + 12); x.closePath(); x.fill();
  x.textAlign = 'center'; x.font = 'italic 400 27px "Russo One", Impact, sans-serif'; x.fillStyle = '#14100a'; x.fillText('PRETEND MONEY', r - w / 2, y, 236); x.restore();
}

// The pens the League pictures share (duel results and the monthly recap): race and plain letters, a car, a line with its end marked.
function cardPen(x, art) {
  const race = (s) => `italic 400 ${s}px "Russo One", Impact, sans-serif`, plain = (w, s) => `${w} ${s}px ${CARD_F}`;
  const text = (s, px, py, font, col, al = 'left', max = 980) => { x.font = font; x.fillStyle = col; x.textAlign = al; x.fillText(s, px, py, max); };
  const car = (i, pts, dx, dy, dw) => { x.save(); x.beginPath(); pts.forEach(([a, b]) => x.lineTo(a, b)); x.clip(); if (art.naturalWidth) { const w = art.naturalWidth / 2, h = art.naturalHeight / 3; x.drawImage(art, (i % 2) * w, Math.floor(i / 2) * h, w, h, dx, dy, dw, dw); } x.restore(); };
  const line = (pts, col, width = 9) => { x.save(); x.strokeStyle = col; x.lineWidth = width; x.lineJoin = x.lineCap = 'round'; x.beginPath(); pts.forEach(([a, b]) => x.lineTo(a, b)); x.stroke(); const e = pts[pts.length - 1]; x.fillStyle = '#fff'; x.beginPath(); x.arc(e[0], e[1], width + 3, 0, 7); x.fill(); x.restore(); };
  return { race, plain, text, car, line };
}

// What the card says about the trend: the saved reading first, like the Signals page, so a picture made while this device is still
// loading the history never claims there isn't any. null: not known yet.
function cardTrend(tLow) {
  const sh = typeof shield !== 'undefined' ? shield.res[tLow] : null, lv = typeof liveNow !== 'undefined' ? liveNow.rows[tLow] : null;
  const say = (on, n, since) => ({ lvl: on ? 'ok' : 'danger', text: `${on ? '▲ Uptrend' : '▼ Downtrend'}${since ? ` since ${since}` : ''}: last daily close ${on ? 'above' : 'below'} its ${n}-day average` });
  const saved = !!lv && signalFresh(lv) && shToday(lv.t) && lv.shield_official != null && lv.shield_n > 0;
  if (sh && sh.ready && (!saved || lv.shield_official === sh.on)) return say(sh.on, sh.N, new Date(sh.since * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }));   // the public record's own day
  if (saved) return say(lv.shield_official, lv.shield_n);
  return sh && sh.ready === false && !sh.loading ? { lvl: 'info', text: 'Not enough daily history to read yet' } : null;
}

// H grows when the warnings need more room: none of them is ever pushed into the footer.
function drawShareCard(tLow, H = 1350) {
  const W = 1080, P = 72, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d'), F = (w, s) => `${w} ${s}px ${CARD_F}`;
  const col = { ok: '#00e68a', info: '#cbd5e1', caution: '#fbbf24', danger: '#ff3b6b' };
  // background
  cardBase(x, W, H);
  // header
  const meta = getTokenMeta(tLow), px = priceAgeOk(tLow) ? getLivePriceUsd(tLow) : null;
  cardLogo(x, P, 92);
  x.fillStyle = '#a9aeb9'; x.font = F('500', 28); x.textAlign = 'right';
  x.fillText(new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC', W - P, 92); x.textAlign = 'left';
  x.fillStyle = '#fff'; x.font = F('800', 92); x.fillText(cardSymbol(meta.symbol).slice(0, 12), P, 210);
  x.fillStyle = '#cbd5e1'; x.font = F('500', 34); x.fillText(px > 0 ? `$${formatPrice(px)}` : 'Price unavailable', P, 262);
  x.fillStyle = '#a9aeb9'; x.font = F('500', 28); x.fillText(`Contract ${tLow.slice(0, 8)}…${tLow.slice(-6)} · PulseChain`, P, 306);
  let y = 326;
  const section = (title) => { y += 28; x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(P, y, W - 2 * P, 2); y += 52; x.fillStyle = '#fff'; x.font = F('800', 32); x.fillText(title, P, y); y += 14; };
  const line = (lvl, text, size = 29) => {
    x.font = F('500', size);
    shareWrap(x, text, W - 2 * P - 44).forEach((l, i) => {
      y += size + 14;
      if (i === 0) { x.fillStyle = col[lvl] || col.info; x.beginPath(); x.arc(P + 10, y - size / 3, 8, 0, 7); x.fill(); }
      x.fillStyle = lvl === 'ok' || lvl === 'info' ? '#e2e8f0' : col[lvl]; x.fillText(l, P + 36, y);
    });
  };
  // Trend Shield
  section('Trend Shield (daily, in $)');
  const sh = cardTrend(tLow) || { lvl: 'info', text: 'Not read yet when this picture was made' };
  line(sh.lvl, sh.text, 30);
  // Token check
  section('Token check');
  const r = typeof contractChecks !== 'undefined' ? contractChecks[tLow] : null;
  if (r && r.verdict && r.items) {
    line(r.verdict.lvl, r.verdict.text, 30);
    const order = { danger: 0, caution: 1, ok: 3, info: 4 }, rank = (i) => (i.unread ? 2 : order[i.lvl]);   // what's wrong first, then what couldn't be checked
    const all = r.items.slice().sort((a, b) => rank(a) - rank(b)), n = Math.max(5, all.filter((i) => rank(i) < 3).length);
    all.slice(0, n).forEach(i => line(i.lvl, cardCheckText(i.text)));
    if (all.length > n) line('info', `${all.length - n} more on the site`);
  } else line('info', 'Not checked yet');
  // Selling check
  const s = typeof sellChecks !== 'undefined' ? sellChecks[tLow] : null;
  if (s && s.rows) {
    section(`Selling on ${scAsked(s)}`);
    scRows(tLow).forEach(rw => line(scLevel(rw.loss), `Sell $${rw.usd.toLocaleString('en-GB')} → get ≈ $${rw.got.toLocaleString('en-GB', { maximumFractionDigits: rw.got < 1000 ? 2 : 0 })} (lose ${(rw.loss * 100).toFixed(1)}%)`));
  }
  // footer
  if (y > H - 190) return drawShareCard(tLow, y + 200);
  x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(P, H - 176, W - 2 * P, 2);
  x.fillStyle = '#19e6ff'; x.font = F('700', 36); x.fillText(PUBLIC_LAUNCH ? SHARE_SITE : 'PulseX snapshot', P, H - 122);
  x.fillStyle = '#c9cdd5'; x.font = F('500', 27);
  x.fillText('Information only, not financial advice. Automatic checks can miss things.', P, H - 76);
  x.fillText('Crypto can fall to zero. Free, open-source PulseChain tools.', P, H - 36);
  return c;
}

// Make the picture file for a token, then share it (phone share sheet) or save it.
async function shareCardFile(tLow) {
  await cardFonts();
  const c = drawShareCard(tLow), sym = cardSymbol(getTokenMeta(tLow).symbol);
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  if (!blob) return null;
  const name = `card-${String(sym).replace(/[^\w-]/g, '')}.png`;
  return { blob, name, file: new File([blob], name, { type: 'image/png' }), text: PUBLIC_LAUNCH ? `${sym} on Garage369: Token check, Selling check and Trend Shield. https://${SHARE_SITE}/token/#t=${tLow}` : `${sym} · PulseChain snapshot. Automated checks can miss risks.` };
}
async function sendShareCard(tLow, mode) {
  if (sendShareCard.busy) return;   // a second tap while the picture is being made
  sendShareCard.busy = true;
  try {
    const f = await shareCardFile(tLow); if (!f) return showToast('Couldn\'t make the picture. A screenshot works too');
    if (mode === 'share') { const said = await shareWithWords(f.file, f.text); if (said) showToast(said); return; }
    saveFile(f.blob, f.name); showToast('Picture saved: post it anywhere');
  } finally { sendShareCard.busy = false; }
}

// ---------- preview: see the exact picture first, flip between tokens, then share or save ----------
const sharePrev = { t: '', timer: 0, sig: '' };
const shareReady = (t) => {
  const c = typeof contractChecks !== 'undefined' && contractChecks[t], s = typeof sellChecks !== 'undefined' && sellChecks[t];
  return { check: !!(c && c.items && c.items.length && !c.pending), sell: t === PLS_NATIVE.toLowerCase() || !!(s && (s.rows || s.none || s.failed)), shield: !!cardTrend(t) };
};
function renderSharePreview() {
  const el = $('share-preview'); if (!el || el.classList.contains('hidden')) return;
  const t = sharePrev.t, r = shareReady(t), all = r.check && r.sell && r.shield;
  const sig = JSON.stringify([t, r, contractChecks?.[t]?.at, sellChecks?.[t]?.at, cardTrend(t), priceAgeOk(t) ? getLivePriceUsd(t) : null]);
  if (sig !== sharePrev.sig) {                     // redraw only when something changed
    sharePrev.sig = sig;
    const img = el.querySelector('.sp-img');
    if (img) img.src = drawShareCard(t).toDataURL('image/png');
    if (!sharePrev.font) { sharePrev.font = 1; cardFonts().then(() => { sharePrev.sig = ''; renderSharePreview(); }); }   // drawn again once the letters have arrived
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
