// The picture of a finished "Draw this chart for me" (js/05c): the same candles and drawing, painted fresh at 1080 wide.
// Made on the device. Nothing from the person's wallet is on it.
function cdPicture() {
  const R = cd.read, bars = cd.bars, c = document.createElement('canvas'), g = c.getContext('2d');
  const sym = cleanLabel(getTokenMeta(state.selectedAddress).symbol, 14);
  const unit = state.chartInUsd ? 'dollars' : getQuoteDisplaySymbol(state.tradeCurrency.toLowerCase());
  const tf = ({ '15m': '15-minute', '1h': '1-hour', '4h': '4-hour', '1D': 'daily' })[state.timeframe] || state.timeframe;
  const zones = R.items.filter((x) => x.kind === 'zone'), K = 2.25, cw = 1080 / K, ch = 300, top = 200, pw = cw - 78, notes = top + ch * K + 60;
  c.width = 1080;
  c.height = Math.round(notes + 270 + zones.length * 46);
  const F = 'system-ui, sans-serif', grey = '#94a3b8', white = '#f4f8ff', orange = '#ff9a4d';
  const put = (t, x, y, size, col = white, bold = false, w = 960, right = false) => {
    g.font = `${bold ? 'bold ' : ''}${size}px ${F}`; g.fillStyle = col; g.textAlign = right ? 'right' : 'left'; g.textBaseline = 'alphabetic'; g.fillText(t, x, y, w);
  };
  g.fillStyle = '#080c16'; g.fillRect(0, 0, 1080, c.height);
  g.fillStyle = '#ff7a1a'; g.fillRect(0, 0, 1080, 9);
  const when = new Date(Math.min(cd.at, (bars[bars.length - 1].time + getTimeframeSeconds(state.timeframe)) * 1000))   // when the last price is from: now, or the end of an older candle
    .toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
  put('Garage369', 60, 76, 38, orange, true); put(`${when} UTC`, 1020, 74, 26, grey, false, 470, true);
  put(`${sym} in ${unit}`, 60, 148, 54, '#ffffff', true, 640); put(`${tf} candles`, 1020, 146, 30, grey, false, 320, true);

  // the chart, in phone-sized units so the drawing's labels and lines keep their proportions
  g.save(); g.translate(0, top); g.scale(K, K); g.fillStyle = '#05070d'; g.fillRect(0, 0, cw, ch);
  let [lo, hi] = autoYRange(bars, 0, bars.length - 1);
  if (!(hi > lo)) { hi = lo * 1.01; lo *= 0.99; }
  const pad = (hi - lo) * 0.09, n = bars.length; lo -= pad; hi += pad;
  const X = (i) => 4 + i / (n + 5) * pw, Y = (v) => 8 + (hi - v) / (hi - lo) * (ch - 16), w = Math.max(0.8, pw / n * 0.7);
  g.lineWidth = 0.6; g.font = `9.5px ${F}`; g.textAlign = 'left'; g.textBaseline = 'middle';
  for (let k = 0; k <= 4; k++) {
    const v = hi - pad - (hi - lo - 2 * pad) * k / 4, y = Y(v);
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(0, y); g.lineTo(pw, y); g.stroke();
    if (Math.abs(y - Y(R.spot)) > 13) { g.fillStyle = grey; g.fillText(formatPrice(v), pw + 6, y, 68); }
  }
  g.save(); g.beginPath(); g.rect(0, 0, pw, ch); g.clip();
  bars.forEach((b, i) => {
    const x = X(i), a = Y(Math.max(b.open, b.close)), z = Y(Math.min(b.open, b.close));
    g.strokeStyle = g.fillStyle = b.close >= b.open ? '#00e68a' : '#ff3b6b'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(x, Y(b.high)); g.lineTo(x, Y(b.low)); g.stroke(); g.fillRect(x - w / 2, a, w, Math.max(0.8, z - a));
  });
  cdPaint(g, bars, X, Y, pw, getTimeframeSeconds(state.timeframe)); g.restore();
  g.fillStyle = '#334155'; g.beginPath(); g.roundRect(pw + 2, Y(R.spot) - 9, 74, 18, 4); g.fill();
  g.fillStyle = '#ffffff'; g.font = `bold 10px ${F}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(formatPrice(R.spot), pw + 6, Y(R.spot), 66);
  g.restore();

  // what it says
  let y = notes;
  if (R.trend) {
    const [t, r] = cdTrendSay(R.trend);
    put(t[0], 60, y, 40, ['#ff6b93', white, '#00e68a'][R.trend.dir + 1], true, 560); put(r[0], 1020, y, 40, white, true, 300, true);
  }
  y += 58; put(R.shape[0], 60, y, 36, '#ffffff', true); y += 54;
  for (const x of zones) {
    const d = Math.abs(x.px / R.spot - 1) * 100;
    g.fillStyle = CD_COL[x.key]; g.fillRect(60, y - 20, 18, 18);
    put(`${cdSay(x, R.spot, cdPrice)[0]}: ${cdPrice(x.px)}`, 94, y, 30, white, false, 530);
    put(`${d < 10 ? d.toFixed(1) : Math.round(d)}% ${x.key === 'support' ? 'below' : 'above'} · turned ${x.touches} times`, 1020, y, 27, grey, false, 380, true);
    y += 46;
  }
  g.fillStyle = '#263859'; g.fillRect(60, c.height - 142, 960, 2);
  put(`Draw any PulseChain chart free at ${psSite()}`, 60, c.height - 88, 34, orange, true);
  put('What has happened, not what comes next. Not financial advice.', 60, c.height - 40, 27, '#cbd5e1');
  return c;
}
async function cdShare(mode) {
  if (!cd.read || cd.key !== cdKey() || cd.busy) return;
  cd.busy = true;
  const sym = cleanLabel(getTokenMeta(state.selectedAddress).symbol, 14), name = `garage369-${sym.replace(/[^\w-]/g, '') || 'token'}-${state.timeframe}.png`;
  const text = `$${sym} ${state.timeframe} chart, drawn by Garage369 ${tokenLinkUrl(state.selectedAddress)}`;
  try {
    const blob = await new Promise((r) => cdPicture().toBlob(r, 'image/png'));
    if (!blob) throw Error('no picture');
    if (mode === 'share' && window.File && navigator.canShare) {
      const files = [new File([blob], name, { type: 'image/png' })], data = [{ files, text }, { files }].find((d) => navigator.canShare(d));
      if (data) { try { await navigator.share(data); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    showToast(mode === 'share' ? 'This browser can\'t share pictures directly, so it was saved instead' : 'Picture saved');
  } catch (_) { showToast('The picture could not be made. A screenshot works too.'); } finally { cd.busy = false; }
}
