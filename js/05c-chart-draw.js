// "DRAW THIS CHART FOR ME": support and resistance, trend lines and the busiest candle, drawn one at a time and explained in plain
// words. Fixed rules on the candles on screen: no AI, no server, and no guess about what comes next. Random prices make lines like
// these too (research/draw-check.js), and the notes say so.
const CD_MIN = 60, CD_MAX = 300, CD_TOUCH = 3;
const cdMed = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

// Turning points: a high (or low) that nothing within k candles either side goes past. Freak wicks are cut to 2 usual candles past the body.
function cdSwings(bars, k = 3) {
  const size = cdMed(bars.map((b) => b.high - b.low)) || 1e-18, hi = bars.map((b) => Math.min(b.high, Math.max(b.open, b.close) + 2 * size)), lo = bars.map((b) => Math.max(b.low, Math.min(b.open, b.close) - 2 * size)), highs = [], lows = [];
  for (let i = k; i < bars.length - k; i++) {
    let h = true, l = true;
    for (let j = i - k; j <= i + k; j++) { if (j < i ? hi[j] >= hi[i] : hi[j] > hi[i]) h = false; if (j < i ? lo[j] <= lo[i] : lo[j] < lo[i]) l = false; }
    if (h) highs.push({ i, px: hi[i] }); if (l) lows.push({ i, px: lo[i] });
  }
  return { size, highs, lows };
}
// Touches that count as separate: at least 6 candles apart, and the price got clearly away in between (away(i): how far it was at candle i).
function cdSeparate(pts, away, need) {
  const out = []; for (const p of [...pts].sort((a, b) => a.i - b.i)) { const last = out[out.length - 1]; if (!last) { out.push(p); continue; } if (p.i - last.i < 6) continue; let far = false; for (let i = last.i + 1; i < p.i; i++) if (away(i) >= need) { far = true; break; } if (far) out.push(p); }
  return out;
}
// The best straight line under the lows (side 1) or over the highs (side -1): at least 3 separate touches, a good part of the screen
// long, touched recently, and no candle has closed through it.
function cdLine(bars, pts, side, size) {
  const n = bars.length, tol = size * 0.35, spot = bars[n - 1].close; let best = null;
  for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) {
    const A = pts[a], B = pts[b]; if (B.i - A.i < n * 0.15) continue;
    const m = (B.px - A.px) / (B.i - A.i), at = (i) => A.px + m * (i - A.i); if (!(at(n - 1) > 0) || Math.abs(at(n - 1) - spot) > size * 8) continue;   // it has to matter now
    const hit = cdSeparate(pts.filter((p) => p.i >= A.i && Math.abs(p.px - at(p.i)) <= tol), (i) => (bars[i].close - at(i)) * side, size * 2); if (hit.length < CD_TOUCH || hit[hit.length - 1].i < n * 0.6 || hit[hit.length - 1].i - A.i < n * 0.3) continue;
    let ok = true; for (let i = A.i; i < n; i++) if ((bars[i].close - at(i)) * side < -tol) { ok = false; break; } if (!ok) continue;
    const score = hit.length * 10 + (n - A.i) / n * 8; if (!best || score > best.score) best = { score, i0: A.i, p0: A.px, i1: n - 1, p1: at(n - 1), touches: hit.length, m };
  }
  return best;
}
// Prices where it turned at least twice: up to two below the price now and two above, nearest first. More separate turns beat being near.
function cdZones(bars, sw, spot) {
  const pts = [...sw.highs, ...sw.lows].sort((a, b) => a.px - b.px), tol = sw.size * 0.7, all = [];
  for (let i = 0; i < pts.length; i++) { let j = i; while (j + 1 < pts.length && pts[j + 1].px - pts[i].px <= tol) j++; const mid = (pts[i].px + pts[j].px) / 2, g = cdSeparate(pts.slice(i, j + 1), (k) => Math.abs(bars[k].close - mid), sw.size * 2).sort((a, b) => a.px - b.px); if (g.length >= 2) all.push({ lo: g[0].px, hi: g[g.length - 1].px, px: g.reduce((a, p) => a + p.px, 0) / g.length, touches: g.length, from: Math.min(...g.map((p) => p.i)) }); }
  const far = (z) => Math.abs(z.px - spot), score = (z) => z.touches - far(z) / sw.size * 0.1;
  const pick = (f) => { const s = all.filter(f).sort((a, b) => score(b) - score(a)), a = s[0], b = a && s.find((z) => Math.abs(z.px - a.px) > sw.size * 2.5); return [a, b].filter(Boolean).sort((x, y) => far(x) - far(y)); };
  return { support: pick((z) => z.hi < spot), resistance: pick((z) => z.lo > spot) };
}
// Which way it has been going, from the 20 and 50 candle averages, and RSI 14. all: every candle up to the last one on screen.
function cdTrend(all) {
  const c = all.map((b) => b.close), n = c.length; if (n < CD_MIN) return null;
  const ema = (k) => { let v = c[0]; const out = [v]; for (let i = 1; i < n; i++) out.push(v += (c[i] - v) * 2 / (k + 1)); return out; }, a = ema(20), b = ema(50), p = c[n - 1], up = a[n - 1] > a[n - 6];
  let g = 0, l = 0; for (let i = 1; i < n; i++) { const d = c[i] - c[i - 1], w = i <= 14 ? 1 / i : 1 / 14; g += (Math.max(d, 0) - g) * w; l += (Math.max(-d, 0) - l) * w; }
  return { dir: p > a[n - 1] && p > b[n - 1] && up ? 1 : p < a[n - 1] && p < b[n - 1] && !up ? -1 : 0, rsi: g + l > 0 ? 100 * g / (g + l) : 50 };
}
function cdTrendSay(T) {
  const r = Math.round(T.rsi);
  return [T.dir > 0 ? ['Uptrend', 'The price is above its 20 and 50 candle averages, and the 20 is rising.'] : T.dir < 0 ? ['Downtrend', 'The price is below its 20 and 50 candle averages, and the 20 is falling.'] : ['No clear trend', 'The price and its 20 and 50 candle averages don\'t agree on a direction.'],
    [`RSI ${r}`, r >= 70 ? 'High: it has risen fast lately. It can stay high for a long time.' : r <= 30 ? 'Low: it has fallen fast lately. It can stay low for a long time.' : r >= 55 ? 'Recent rises have been a bit bigger than the falls.' : r <= 45 ? 'Recent falls have been a bit bigger than the rises.' : 'Recent rises and falls are about even.']];
}
// The next prices to look at each way. Where it turned before, not where it is going.
function cdWatch(items, price) {
  const one = (key, word) => { const z = items.filter((x) => x.kind === 'zone' && x.key === key).map((x) => price(x.px)); return z.length ? `<b>${word}:</b> the first price where it has turned before is ${z[0]}${z[1] ? `, then ${z[1]}` : ''}.` : `<b>${word}:</b> nothing on screen has turned it twice, so there is no level to watch.`; };
  return [one('resistance', 'If it rises'), one('support', 'If it falls')];
}
// What the two lines look like together. slope: how much of the screen's price range the line crosses.
function cdShape(up, low, n, range) {
  const d = (l) => { const s = l.m * n / range; return s > 0.15 ? 1 : s < -0.15 ? -1 : 0; };
  if (!up && !low) return ['No clear trend lines', 'No straight line fits the highs or the lows with 3 clean touches. That is common, and it is better than forcing one.'];
  if (!up) return d(low) > 0 ? ['The lows are rising', 'Buyers have been stepping in at higher and higher prices so far.'] : d(low) < 0 ? ['The lows are falling', 'Each dip has gone a little lower than the last.'] : ['A flat floor', 'Dips have been stopping at about the same price.'];
  if (!low) return d(up) < 0 ? ['The highs are falling', 'Sellers have been stepping in at lower and lower prices so far.'] : d(up) > 0 ? ['The highs are rising', 'Each push has gone a little higher than the last.'] : ['A flat ceiling', 'Pushes up have been stopping at about the same price.'];
  const u = d(up), l = d(low);
  if (u < 0 && l > 0) return ['A squeeze (triangle)', 'The highs are falling while the lows rise, so the range is getting tighter. It has to leave at some point, but the shape does not say which way.'];
  if (u === 0 && l > 0) return ['Rising floor, flat ceiling', 'The lows are climbing towards a price where it keeps stopping. The shape does not say if it will get through.'];
  if (u < 0 && l === 0) return ['Falling ceiling, flat floor', 'The highs are dropping towards a price where dips keep stopping. The shape does not say if the floor will hold.'];
  if (u > 0 && l > 0) return ['Moving up between two lines', 'Both the highs and the lows are rising.'];
  if (u < 0 && l < 0) return ['Moving down between two lines', 'Both the highs and the lows are falling.'];
  return u === 0 && l === 0 ? ['Going sideways', 'It has been bouncing between about the same two prices.'] : ['The swings are getting wider', 'The highs and lows are spreading apart, so moves have been getting bigger.'];
}
// Everything to draw, in order, with times instead of positions so it stays put when older candles load. null: too few candles.
function cdRead(bars, spot = bars[bars.length - 1]?.close, all = bars) {
  const n = bars.length; if (n < CD_MIN) return null;
  const sw = cdSwings(bars), Z = cdZones(bars, sw, spot), low = cdLine(bars, sw.lows, 1, sw.size), up = cdLine(bars, sw.highs, -1, sw.size), T = (i) => bars[i].time, out = [];
  const range = Math.max(...bars.map((b) => Math.max(b.open, b.close))) - Math.min(...bars.map((b) => Math.min(b.open, b.close))) || 1e-18;
  for (const key of ['support', 'resistance']) Z[key].forEach((z, k) => out.push({ kind: 'zone', key, no: Z[key].length > 1 ? ` ${k + 1}` : '', lo: z.lo, hi: z.hi, px: z.px, touches: z.touches, t0: T(z.from), t1: T(n - 1) }));
  for (const [key, l] of [['lows', low], ['highs', up]]) if (l) out.push({ kind: 'line', key, t0: T(l.i0), p0: l.p0, t1: T(l.i1), p1: l.p1, touches: l.touches });
  const vol = bars.map((b) => +b.volume || 0), usual = cdMed(vol.filter((v) => v > 0)); let v = 0; for (let i = 1; i < n; i++) if (vol[i] > vol[v]) v = i;
  if (usual > 0 && vol[v] >= usual * 5) out.push({ kind: 'dot', key: 'busy', t0: T(v), t1: T(v), px: bars[v].close, times: vol[v] / usual, move: (bars[v].close / bars[v].open - 1) * 100 });
  return { n, spot, trend: cdTrend(all), shape: cdShape(up, low, n, range), items: out };
}
const cdPastSay = (t, px) => `You scrolled back, so this reads the chart as it was on ${new Date(t * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC, at ${px}. “Now” below means then. Drag the chart to its newest candle and draw again for today.`;
const cdTimes = (n) => (n >= 10 ? Math.round(n) : +n.toFixed(1));
function cdSay(x, spot, price) {
  const away = Math.abs(x.px / spot - 1) * 100, far = `${away < 10 ? away.toFixed(1) : Math.round(away)}%`;
  return x.key === 'support' ? [`Support${x.no || ''}`, `Around ${price(x.px)}, ${far} below now. The price turned here ${x.touches} times.`]
    : x.key === 'resistance' ? [`Resistance${x.no || ''}`, `Around ${price(x.px)}, ${far} above now. The price turned here ${x.touches} times.`]
    : x.key === 'lows' ? ['Line under the lows', `${x.touches} dips stopped on this line. It is at ${price(x.p1)} now, and no candle has closed clearly below it yet.`]
    : x.key === 'highs' ? ['Line over the highs', `${x.touches} pushes up stopped on this line. It is at ${price(x.p1)} now, and no candle has closed clearly above it yet.`]
    : ['Busiest candle', `About ${cdTimes(x.times)} times the usual trading. The price ${Math.abs(x.move) < 0.05 ? 'barely moved' : `${x.move > 0 ? 'rose' : 'fell'} ${Math.abs(x.move).toFixed(1)}%`} in it.`];
}

// ---------- on the chart ----------
const CD_COL = { support: '#19e6ff', resistance: '#ff6b93', lows: '#f8fafc', highs: '#f8fafc', busy: '#ffb020' }, CD_STEP = 1300, CD_PEN = 800;
const cd = { key: '', read: null, t0: 0, raf: 0, step: -1 };
const cdKey = () => [state.selectedAddress, state.tradeCurrency, state.timeframe, !!state.chartInUsd].join('|').toLowerCase();
const cdPrice = (v) => (state.chartInUsd ? `$${formatPrice(v)}` : `${formatPrice(v)} ${getQuoteDisplaySymbol(state.tradeCurrency.toLowerCase())}`);
function cdStart() {
  if (cd.read) return cdClear();
  const all = activeRenderedBars, end = Math.min(all.length, Math.ceil(chartView.endIdx) + 1), from = Math.max(0, Math.floor(chartView.startIdx), end - CD_MAX), bars = all.slice(from, end);
  if (chartOld) return showToast('The newest candles aren\'t in yet. Try again in a moment.');
  if (chartRough || (chartRoughTo && bars[0]?.time <= chartRoughTo)) return showToast('Part of this chart is still waiting for its real past prices. Try again in a moment.');
  const R = cdRead(bars, undefined, all.slice(0, end));
  if (!R) return showToast(all.length < CD_MIN ? 'Not enough candles yet. Try again in a moment, or pick shorter candles.' : 'Zoom out a little first: there are too few candles on screen to read.');
  R.past = end < all.length - 1 ? bars[bars.length - 1].time : 0;   // scrolled back: everything below is about that moment
  Object.assign(cd, { key: cdKey(), read: R, bars, at: Date.now(), step: -1, t0: matchMedia('(prefers-reduced-motion: reduce)').matches ? -1e9 : performance.now() });
  clearInterval(cd.watch); cd.watch = setInterval(() => { if (!cd.read) clearInterval(cd.watch); else if (cd.key !== cdKey()) cdClear(); }, 300);   // another token, unit or candle size: the drawing goes
  cdNotes(); $('native-chart-stage')?.scrollIntoView?.({ block: 'center' }); cdTick();
}
function cdClear() { cancelAnimationFrame(cd.raf); cd.read = cd.bars = null; cd.key = ''; $('cd-cap')?.classList.add('hidden'); cdNotes(); renderNativeCanvasChart(); }
function cdTick() {
  const R = cd.read; if (!R) return; if (cd.key !== cdKey()) return cdClear();
  const step = Math.min(R.items.length, Math.floor((performance.now() - cd.t0) / CD_STEP)), cap = $('cd-cap');
  if (step !== cd.step) {
    cd.step = step; const x = R.items[step];
    if (cap) { cap.classList.toggle('hidden', !x); if (x) { const [a, b] = cdSay(x, R.spot, cdPrice); cap.innerHTML = `<b style="color:${CD_COL[x.key]}">${a}</b> ${b}`; } }
    cdNotes();
  }
  renderNativeCanvasChart();
  if (step < R.items.length) cd.raf = requestAnimationFrame(cdTick);
}
// Called by the chart after the candles are painted, inside its clip.
function cdPaint(ctx, bars, xOf, yOf, plotW, tfSec) {
  const R = cd.read; if (!R || !bars.length) return; if (cd.key !== cdKey()) return;
  const t0 = bars[0].time, iOf = (t) => { let lo = 0, hi = bars.length - 1; if (t <= t0) return (t - t0) / tfSec; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (bars[m].time <= t) lo = m; else hi = m - 1; } return lo; };
  const now = performance.now() - cd.t0; let pen = null;
  ctx.save(); ctx.lineCap = 'round';
  R.items.forEach((x, k) => {
    const f = Math.min(1, Math.max(0, (now - k * CD_STEP) / CD_PEN)); if (f <= 0) return;
    const col = CD_COL[x.key], e = 1 - (1 - f) ** 3, xa = xOf(iOf(x.t0)), xb = xOf(iOf(x.t1)); let tip;
    ctx.strokeStyle = ctx.fillStyle = col;
    if (x.kind === 'zone') {
      const y1 = yOf(x.hi), y2 = yOf(x.lo), pad = Math.max(0, (7 - (y2 - y1)) / 2), to = xa + (Math.max(xb, plotW) - xa) * e;
      ctx.globalAlpha = 0.2; ctx.fillRect(xa, y1 - pad, to - xa, y2 - y1 + 2 * pad); ctx.globalAlpha = 0.9; ctx.lineWidth = 1.4; ctx.setLineDash(x.touches >= 4 ? [] : [3, 4]); ctx.beginPath(); ctx.moveTo(xa, yOf(x.px)); ctx.lineTo(to, yOf(x.px)); ctx.stroke(); ctx.setLineDash([]); tip = [Math.min(to, plotW - 4), yOf(x.px)];
      if (f === 1) { ctx.font = '700 11px Barlow, system-ui, sans-serif'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.lineWidth = 4; ctx.strokeStyle = '#07090e'; const at = [cdSay(x, R.spot, cdPrice)[0], 6, x.key === 'support' ? y2 + pad + 14 : y1 - pad - 6]; ctx.strokeText(...at); ctx.fillText(...at); }
    } else if (x.kind === 'line') {
      const m = (yOf(x.p1) - yOf(x.p0)) / (xb - xa || 1), end = xb + (xOf(1) - xOf(0)) * 6, to = xa + (end - xa) * e;
      ctx.globalAlpha = 0.95; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xa, yOf(x.p0)); ctx.lineTo(to, yOf(x.p0) + m * (to - xa)); ctx.stroke(); tip = [to, yOf(x.p0) + m * (to - xa)];
    } else { const y = yOf(x.px); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(xa, y, 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e); ctx.stroke(); const a = -Math.PI / 2 + Math.PI * 2 * e; tip = [xa + 15 * Math.cos(a), y + 15 * Math.sin(a)]; }
    if (k === cd.step) pen = tip;
  });
  if (pen) {                                                                    // the pen, with the site's name on it
    const [x, y] = pen, left = x > plotW - 92, bx = left ? x - 88 : x + 12; ctx.globalAlpha = 1; ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 14; ctx.fillStyle = '#ff7a1a';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (left ? -5 : 5), y + 14); ctx.lineTo(x + (left ? -13 : 13), y + 8); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.roundRect(bx, y + 14, 76, 20, 10); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = '#0b0f1a'; ctx.font = '800 11px Barlow, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Garage369', bx + 38, y + 24.5);
  }
  ctx.restore();
}
function cdNotes() {
  const el = $('cd-notes'), b = $('cd-btn'), R = cd.read; if (b) { b.textContent = R ? '✕ Clear the drawing' : 'Draw this chart for me'; b.setAttribute('aria-pressed', !!R); }
  if (!el) return; if (!R || cd.step < R.items.length) { el.innerHTML = ''; return; }
  const can = typeof paAdd === 'function';
  el.innerHTML = `${R.past ? `<p class="cd-past">${cdPastSay(R.past, cdPrice(R.spot))}</p>` : ''}${R.trend ? `<div class="cd-tr">${cdTrendSay(R.trend).map(([a, t], i) => `<p><b class="${i ? '' : ['dn', '', 'up'][R.trend.dir + 1]}">${a}</b>${t}</p>`).join('')}</div>` : ''}<h3>${R.shape[0]}</h3><p>${R.shape[1]}</p><ul>${R.items.map((x, i) => { const [a, t] = cdSay(x, R.spot, cdPrice); return `<li><i style="background:${CD_COL[x.key]}"></i><span><b>${a}.</b> ${t}</span>${can && x.kind === 'zone' ? `<button type="button" data-cd-alert="${i}">Alert me</button>` : ''}</li>`; }).join('')}</ul>
    <h3>What to watch</h3>${cdWatch(R.items, cdPrice).map((s) => `<p>${s}</p>`).join('')}
    <div id="lt-box"><button type="button" id="lt-go">Did levels like these work before?</button></div>
    <div class="cd-share"><button type="button" data-cd-pic="share">Share this chart</button><button type="button" data-cd-pic="save">Save picture</button></div>
    <p class="cd-foot">Drawn by fixed rules from the ${R.n} candles on screen. It describes what has happened, not what comes next. We checked: made-up random prices get lines and levels about as often as real charts, so a line alone is not a reason to trade. Not financial advice.</p>`;
}
function bindChartDraw() {
  $('cd-btn')?.addEventListener('click', cdStart);
  $('cd-notes')?.addEventListener('click', (e) => {
    const pic = e.target.closest('[data-cd-pic]'); if (pic) return void cdShare(pic.dataset.cdPic);   // js/05d
    const b = e.target.closest('[data-cd-alert]'), x = b && cd.read?.items[+b.dataset.cdAlert]; if (!x || cd.key !== cdKey()) return;
    const usd = state.chartInUsd ? x.px : x.px * getQuoteUsdPrice(state.tradeCurrency.toLowerCase()); if (usd > 0) paAdd(state.selectedAddress.toLowerCase(), usd < getLivePriceUsd(state.selectedAddress.toLowerCase()) ? 'below' : 'above', +usd.toPrecision(5));   // which way from the price now, not from where the drawing ends
  });
}
if (typeof document !== 'undefined') bindChartDraw();
if (typeof module !== 'undefined') module.exports = { cdMed, cdSwings, cdLine, cdZones, cdShape, cdRead, cdSay, cdTrend, cdTrendSay, cdWatch };
