// =========================================================================
// 13. SHARE CARD: a picture of a token's Token check, Selling check and Trend Shield to post anywhere.
//     Facts only, no buy/sell calls, and every card carries the not-financial-advice line and the site address.
// =========================================================================
const SHARE_SITE = 'memepulse2024.github.io/Cluade';

function shareWrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/), lines = [];
  let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  return lines;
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
  const meta = getTokenMeta(tLow), px = getLivePriceUsd(tLow);
  x.fillStyle = '#ff7a1a'; x.font = F('italic 900', 34); x.fillText('PULSESIGNAL', P, 92);
  x.fillStyle = '#94a3b8'; x.font = F('500', 28); x.textAlign = 'right';
  x.fillText(new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), W - P, 92); x.textAlign = 'left';
  x.fillStyle = '#fff'; x.font = F('800', 92); x.fillText(String(meta.symbol).slice(0, 12), P, 210);
  x.fillStyle = '#cbd5e1'; x.font = F('500', 34); x.fillText(px > 0 ? `$${formatPrice(px)}` : '', P, 262);
  x.fillStyle = '#64748b'; x.font = F('400', 24); x.fillText(`${String(meta.name || '').slice(0, 40)} · ${tLow.slice(0, 8)}…${tLow.slice(-6)} · PulseChain`, P, 302);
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
    r.items.slice().sort((a, b) => order[a.lvl] - order[b.lvl]).slice(0, 5).forEach(i => line(i.lvl, i.text));
  } else line('info', 'Not checked yet');
  // Selling check
  const s = typeof sellChecks !== 'undefined' ? sellChecks[tLow] : null;
  if (s && s.rows) {
    section('💧 Selling on PulseX right now');
    s.rows.forEach(rw => line(scLevel(rw.loss), `Sell $${rw.usd.toLocaleString('en-GB')} → get ≈ $${rw.got.toLocaleString('en-GB', { maximumFractionDigits: rw.got < 1000 ? 2 : 0 })} (lose ${(rw.loss * 100).toFixed(1)}%)`));
  }
  // footer
  x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(P, H - 170, W - 2 * P, 2);
  x.fillStyle = '#19e6ff'; x.font = F('700', 32); x.fillText(SHARE_SITE, P, H - 112);
  x.fillStyle = '#64748b'; x.font = F('400', 23);
  x.fillText('Information only, not financial advice. Automatic checks can miss things.', P, H - 70);
  x.fillText('Crypto can fall to zero. Free, open-source PulseChain tools.', P, H - 38);
  return c;
}

async function shareTokenCard(tLow) {
  const c = drawShareCard(tLow), sym = getTokenMeta(tLow).symbol;
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  if (!blob) return showToast('Couldn\'t make the picture');
  const name = `PulseSignal-${String(sym).replace(/[^\w-]/g, '')}.png`, file = new File([blob], name, { type: 'image/png' });
  const text = `${sym} on PulseSignal: Token check, Selling check and Trend Shield. https://${SHARE_SITE}/`;
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  showToast('Picture saved: post it anywhere');
}
function bindShareCard() {
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-share-card]'); if (b) { e.preventDefault(); shareTokenCard(state.selectedAddress.toLowerCase()); } });
}
