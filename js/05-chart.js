// =========================================================================
// 4. TECHNICAL ANALYSIS & CANDLE-LOCKED CANVAS CHART
// =========================================================================
function analyzeToken(targetAddr, quoteAddr = state.tradeCurrency) {
  const tLow = String(targetAddr || '').toLowerCase();
  const qLow = String(quoteAddr || '').toLowerCase();
  const mkt = getMarketData(tLow);
  const of = state.orderflowByAddr[tLow];
  const pairSpot = getPairSpotPrice(tLow, qLow);       // 0 until the live price feed answers

  const allBars = getInstantCachedBars(tLow, qLow, state.timeframe, false);
  const bars = allBars.length > 400 ? allBars.slice(allBars.length - 400) : allBars;
  const hasBars = bars.length >= 30;
  const closes = bars.map(b => b.close);
  const ema20Arr = computeEma(closes, 20);
  const ema9Arr = computeEma(closes, 9);
  const ema20 = hasBars ? ema20Arr[ema20Arr.length - 1] : pairSpot;
  const ema9 = hasBars ? ema9Arr[ema9Arr.length - 1] : pairSpot;
  const rsi = hasBars ? seriesRsi(closes).at(-1) : NaN;          // the same RSI the chart draws

  // Manual presets scale with how much this token actually moves (ATR), not fixed percentages:
  // a 1.5% stop is noise on a token that swings 8% a day.
  const profileCfg = {
    SCALP: { k: 1.5, tp1R: 1, tp2R: 2, rule: 'Scalp · stop 1.5× ATR · 1R / 2R' },
    SWING: { k: 2.5, tp1R: 1.5, tp2R: 3, rule: 'Swing · stop 2.5× ATR · 1.5R / 3R' },
    BREAKOUT: { k: 2, tp1R: 1.5, tp2R: 3, rule: 'Breakout · stop 2× ATR · 1.5R / 3R' }
  }[state.strategy] || { k: 1.5, tp1R: 1, tp2R: 2, rule: 'Scalp · stop 1.5× ATR · 1R / 2R' };
  let atrNow = 0;
  if (hasBars) {
    let a = 0;
    const s0 = Math.max(1, bars.length - 60);
    for (let i = s0; i < bars.length; i++) a += Math.max(bars[i].high - bars[i].low, Math.abs(bars[i].high - bars[i - 1].close), Math.abs(bars[i].low - bars[i - 1].close));
    atrNow = a / (bars.length - s0);
  }
  const presetLv = tradeLevels(pairSpot, (atrNow || pairSpot * 0.02) * profileCfg.k, profileCfg.tp1R, Math.min(3, profileCfg.tp2R), state.timeframe);
  const measured = atrNow > 0;                         // no candles: nothing to work a stop and targets out from
  let buyZone = pairSpot;
  let tp1 = presetLv.tp1;
  let tp2 = presetLv.tp2;
  let stopLoss = presetLv.sl;

  const overrideKey = `${tLow}_${qLow}_${state.strategy}`;
  const ov = state.customPlanOverrides[overrideKey];
  if (ov) {
    if (ov.buyZone > 0) buyZone = ov.buyZone;
    if (ov.tp1 > 0) tp1 = ov.tp1;
    if (ov.tp2 > 0) tp2 = ov.tp2;
    if (ov.stopLoss > 0) stopLoss = ov.stopLoss;
  }

  const reward = Math.max(1e-12, tp2 - buyZone);
  const risk = Math.max(1e-12, buyZone - stopLoss);
  const rrRatio = (reward / risk).toFixed(1);

  // Every gate uses live data only; a gate whose data has not arrived yet is shown as pending (fails).
  const liq = Number(mkt?.liquidityUsd || 0);
  const vol = Number(mkt?.volume24h || 0);
  const buys = Number(of?.buys24 || 0);
  const sells = Number(of?.sells24 || 0);
  const ready = pairSpot > 0 && hasBars && !!mkt;

  // Each one can really fail. Before 1 Jan 2027 the trend check passed with the short average up to 1.5% below the long one, and the last one
  // compared two numbers our own presets set: HEX and PLSX read "6/6 PASS" with the price under both lines.
  const cut = ownCutOf(tLow), cost = 1 - 0.9971 * (1 - cut), pays = measured || ov ? planOutcome(1, buyZone, tp1, tp2, stopLoss, cost, 0.5, cost) : null;
  const gates = [
    { name: 'Over $50K in its pools', pass: !!mkt && liq >= 50000, pending: !mkt },
    { name: 'Over $15K traded in 24h', pass: !!mkt && vol >= 15000, pending: !mkt },
    { name: 'Short trend up (EMA 9 over 20)', pass: hasBars && ema9 >= ema20, pending: !hasBars },
    { name: 'Not overheated (RSI 72 or less)', pass: hasBars && rsi <= 72, pending: !hasBars },
    { name: 'At least 45% of trades are buys', pass: (buys + sells) > 0 && (buys / (buys + sells)) >= 0.45, pending: (buys + sells) === 0 },
    { name: 'Win beats loss after fees', pass: !!pays && pays.win > pays.loss, pending: !pays }
  ];
  const passedCount = gates.filter(g => g.pass).length;
  const verdict = !ready
    ? (pairSpot > 0 || hasBars ? 'LOADING DATA' : (priceFeedStatus === 'syncing' ? 'LOADING DATA' : 'NO DATA'))
    : (passedCount >= 5 && pairSpot <= buyZone * 1.012)
      ? 'SETUP READY'
      : (passedCount >= 4 ? 'SETUP FORMING' : 'WATCHING');

  const plan = {
    pairSpot,
    buyZone,
    tp1,
    tp2,
    stopLoss,
    ema20,
    ema9,
    rsi,
    rrRatio,
    verdict,
    ruleName: profileCfg.rule,
    gates,
    passedCount,
    measured: measured || !!ov,
    ready
  };
  state.analysisByAddr[tLow] = plan;
  if (tLow === state.selectedAddress.toLowerCase() && $('active-rule-badge')) {
    $('active-rule-badge').textContent = profileCfg.rule;
  }
  return plan;
}

function recomputeAllAnalyses() {
  for (const t of state.tokens) {
    analyzeToken(t.address, state.tradeCurrency);
  }
}

// Stored level units → chart units. The inverse is used when dragging the same line.
function chartLevelFactor(pos, quote, inUsd) {
  const from = pos ? (pos.inUsd ? null : pos.quoteAddress) : quote;
  const to = inUsd ? null : quote;
  if (from === to) return 1;
  const usd = a => a === null ? 1 : a && priceAgeOk(a) ? getQuoteUsdPrice(a) : 0;
  const numerator = usd(from), denominator = usd(to);
  const factor = numerator / denominator;
  return Number.isFinite(factor) && factor > 0 ? factor : 0;
}

function getActiveTradeLevels() {
  const tLow = state.selectedAddress.toLowerCase();
  const qLow = state.tradeCurrency.toLowerCase();
  const plan = state.analysisByAddr[tLow] || analyzeToken(tLow, qLow);
  const pos = state.activePosition;
  const factor = chartLevelFactor(pos, qLow, state.chartInUsd);
  const scale = v => v * factor;
  const spot = state.chartInUsd ? getLivePriceUsd(tLow) : plan.pairSpot;
  if (!factor) return { isLocked: !!pos, spot, levels: [] };

  if (pos && pos.address.toLowerCase() === tLow) {
    return {
      isLocked: true,
      spot,
      levels: [
        { key: 'tp2', label: 'MY TARGET 2', price: scale(pos.tp2), color: '#34d399', dashed: false },
        { key: 'tp1', label: 'MY TARGET 1', price: scale(pos.tp1), color: '#00e68a', dashed: false },
        { key: 'entry', label: 'I BOUGHT', price: scale(pos.entryPrice), color: '#a855f7', dashed: false },
        { key: 'stopLoss', label: 'MY STOP', price: scale(pos.stopLoss), color: '#ff3b6b', dashed: false }
      ]
    };
  }

  if (document.body.classList.contains('simple')) return { isLocked: false, spot, levels: [] };   // the trade plan is one of the extra tools
  if (state.tradeMode === 'AUTO' && !state.customPlanOverrides[`${tLow}_${qLow}_${state.strategy}`]?.auto) {
    return { isLocked: false, spot, levels: [] };          // auto mode, no qualifying trade: no lines
  }
  if (!plan.measured) return { isLocked: false, spot, levels: [] };
  const autoTag = state.tradeMode === 'AUTO' || state.customPlanOverrides[`${tLow}_${qLow}_${state.strategy}`]?.auto ? 'DATA · ' : '';
  return {
    isLocked: false,
    spot,
    levels: [
      { key: 'tp2', label: autoTag + 'SELL REST', price: scale(plan.tp2), color: '#34d399', dashed: true },
      { key: 'tp1', label: autoTag + 'SELL HALF', price: scale(plan.tp1), color: '#00e68a', dashed: true },
      { key: 'buyZone', label: autoTag + 'BUY', price: scale(plan.buyZone), color: '#00e5ff', dashed: false },
      { key: 'stopLoss', label: autoTag + 'STOP', price: scale(plan.stopLoss), color: '#ff3b6b', dashed: true }
    ]
  };
}

function fitChartViewport(includePlanLevels = true) {
  const n = activeRenderedBars.length;
  if (n === 0) return;
  chartView.followAll = false;
  chartView.endIdx = n + 3;
  chartView.startIdx = Math.max(0, n - 140);
  chartView.autoY = true;
  recomputeAutoYBounds(includePlanLevels);
  renderNativeCanvasChart();
}

const indCache = { bars: null, n: 0, last: 0, v: null };
function getIndicators(bars) {
  const n = bars.length;
  const last = n ? bars[n - 1].close : 0;
  if (indCache.bars === bars && indCache.n === n && indCache.last === last) return indCache.v;
  const closes = bars.map(b => b.close);
  const v = { closes, ema20: computeEma(closes, 20), ema9: computeEma(closes, 9), _bb: null, _vwap: null };
  Object.defineProperty(v, 'bb', { get() { return this._bb || (this._bb = computeBollingerBands(closes, 20, 2)); } });
  Object.defineProperty(v, 'vwap', { get() { return this._vwap || (this._vwap = computeRollingVwapSeries(bars, 24)); } });
  const fa = (k) => Float64Array.from(bars, b => b[k]);
  const lazy = (name, fn) => Object.defineProperty(v, name, { get() { const k = '_' + name; return this[k] || (this[k] = fn()); } });
  lazy('ema50', () => seriesEma(closes, 50));
  lazy('ema200', () => seriesEma(closes, 200));
  lazy('st', () => seriesSupertrend(fa('high'), fa('low'), fa('close')));
  lazy('rsiS', () => seriesRsi(fa('close')));
  lazy('macd', () => seriesMacd(fa('close')));
  indCache.bars = bars; indCache.n = n; indCache.last = last; indCache.v = v;
  return v;
}

// The price range the chart fits to (pure: tested in test/chart-scale.test.js). Every candle body is always inside;
// wicks count too, except the most extreme 2% on each side once 50+ candles are on screen, so one freak spike
// (a bad tick or a single giant trade) can't squash the whole chart into a thin band. That wick runs off the edge.
function autoYRange(bars, i0, i1) {
  let bodyLo = Infinity, bodyHi = -Infinity; const lows = [], highs = [];
  for (let i = i0; i <= i1; i++) {
    const b = bars[i]; if (!b) continue;
    bodyLo = Math.min(bodyLo, b.open, b.close); bodyHi = Math.max(bodyHi, b.open, b.close);
    lows.push(b.low); highs.push(b.high);
  }
  if (!lows.length) return [Infinity, -Infinity];
  lows.sort((a, b) => a - b); highs.sort((a, b) => a - b);
  const cut = lows.length >= 50 ? Math.floor(lows.length * 0.02) : 0;
  return [Math.min(bodyLo, lows[cut]), Math.max(bodyHi, highs[highs.length - 1 - cut])];
}
function recomputeAutoYBounds(includePlanLevels = true) {
  const n = activeRenderedBars.length;
  if (n === 0) return;
  const i0 = Math.max(0, Math.floor(chartView.startIdx));
  const i1 = Math.min(n - 1, Math.ceil(chartView.endIdx));
  let [minP, maxP] = autoYRange(activeRenderedBars, i0, i1);
  if (includePlanLevels && state.showLevels) {
    const info = getActiveTradeLevels();
    for (const lv of info.levels) {
      if (lv.price > 0) {
        if (lv.price < minP) minP = lv.price;
        if (lv.price > maxP) maxP = lv.price;
      }
    }
  }
  if (!Number.isFinite(minP) || !Number.isFinite(maxP) || maxP <= minP) {
    const spot = activeRenderedBars[n - 1]?.close || 1;
    minP = spot * 0.94;
    maxP = spot * 1.06;
  }
  const pad = (maxP - minP) * 0.08;
  chartView.yMin = Math.max(1e-15, minP - pad);
  chartView.yMax = maxP + pad;
}

// Many updates ask for a redraw (new candle, live price, lines, zoom…), often several in a row.
// Draw once on the next screen refresh instead of every time.
let chartFrameQueued = false;
function renderNativeCanvasChart() {
  if (chartFrameQueued) return;
  chartFrameQueued = true;
  requestAnimationFrame(() => { chartFrameQueued = false; renderNativeCanvasChartNow(); });
}
function renderNativeCanvasChartNow() {
  if (state.chartMode !== 'AI_CHART') return;
  if (chartShort && chartHistoryState !== 'loading' && chartView.startIdx < Math.min(200, activeRenderedBars.length - 160)) chartMore();   // scrolled back or zoomed out
  const canvas = $('main-native-chart-canvas');
  const stage = $('native-chart-stage');
  if (!canvas || !stage) return;
  const chip = $('chart-alert-chip'); if (chip?.__a && chip.__a.at !== cdKey()) chip.classList.add('hidden');   // offered on another token, unit or candle size

  const dpr = (window.devicePixelRatio || 1) * (window.bigtZoom || 1);
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  if (w <= 0 || h <= 0) return;

  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#07090e';
  ctx.fillRect(0, 0, w, h);

  const bars = activeRenderedBars;
  const n = bars.length;
  const newest = $('chart-newest'); if (newest) newest.hidden = !(n && chartView.endIdx < n - 1);   // scrolled back: one tap to today
  if (n === 0) {
    // no candles for this token yet: clear the legend so it never shows the previous token's prices (review 20 Dec)
    for (const id of ['hud-ohlc', 'hud-ema20', 'hud-ema9']) if ($(id)) $(id).textContent = id === 'hud-ohlc' ? 'O —  H —  L —  C —' : id === 'hud-ema20' ? 'EMA20 —' : 'EMA9 —';
    if ($('hud-rsi-top')) $('hud-rsi-top').textContent = 'RSI —';
    const msg = $('chart-source-badge')?.textContent || 'Loading candles…';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${getTokenMeta(state.selectedAddress).symbol} · ${state.timeframe}`, w / 2, h / 2 - 14);
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillStyle = /Couldn't load|isn't answering|No candle|interrupted|^Only |Hardly traded|only GeckoTerminal/i.test(msg) ? '#fbbf24' : '#94a3b8';
    // wrapped to the chart's width: on a phone a longer message ran off both edges
    const rows = ['']; for (const word of msg.split(' ')) { const k = rows.length - 1, next = rows[k] ? `${rows[k]} ${word}` : word; if (rows[k] && ctx.measureText(next).width > w - 28) rows.push(word); else rows[k] = next; }
    rows.slice(0, 5).forEach((r, i) => ctx.fillText(r, w / 2, h / 2 + 10 + i * 16));
    ctx.textAlign = 'left';
    return;
  }

  if (chartView.autoY) recomputeAutoYBounds(true);

  const axisW = 86;
  const topPad = 16;
  const bottomPad = 24;
  const plotW = Math.max(120, w - axisW);
  const fullH = Math.max(100, h - topPad - bottomPad);
  const panes = [state.showRsiPane ? 'RSI' : null, state.showMacdPane ? 'MACD' : null].filter(Boolean);
  const paneH = panes.length ? Math.round(fullH * (panes.length === 2 ? 0.16 : 0.2)) : 0;
  const plotH = fullH - panes.length * paneH;            // the price area
  chartView.mainPlotH = plotH;

  const visibleCount = Math.max(8, chartView.endIdx - chartView.startIdx);
  const xOfIdx = (idx) => ((idx - chartView.startIdx) / visibleCount) * plotW;
  const idxOfX = (x) => chartView.startIdx + (x / plotW) * visibleCount;
  const yOfPrice = (px) => topPad + ((chartView.yMax - px) / Math.max(1e-18, chartView.yMax - chartView.yMin)) * plotH;
  const priceOfY = (y) => chartView.yMax - ((y - topPad) / plotH) * (chartView.yMax - chartView.yMin);

  // Grid lines & right-axis price ticks
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.textBaseline = 'middle';

  const ySteps = 6;
  for (let g = 0; g <= ySteps; g++) {
    const y = Math.round(topPad + (g / ySteps) * plotH) + 0.5;
    const pVal = chartView.yMax - (g / ySteps) * (chartView.yMax - chartView.yMin);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(plotW, y);
    ctx.stroke();
    ctx.fillText(formatPrice(pVal), plotW + 8, y);
  }

  const xSteps = Math.min(6, Math.max(3, Math.floor(plotW / 140)));
  ctx.textBaseline = 'top';
  let lastLblRight = -Infinity;   // date labels never overlap: each is centred on its line, kept inside, or skipped
  for (let g = 1; g < xSteps; g++) {
    const x = Math.round((g / xSteps) * plotW) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, topPad);
    ctx.lineTo(x, topPad + fullH);
    ctx.stroke();

    const idx = Math.min(n - 1, Math.max(0, Math.round(idxOfX(x))));
    const d = new Date(bars[idx].time * 1000);
    const visSpanSec = Math.abs((bars[Math.min(n - 1, Math.max(0, Math.round(chartView.endIdx)))]?.time || 0) - (bars[Math.max(0, Math.round(chartView.startIdx))]?.time || 0));
    const lbl = (state.timeframe === '1D' || visSpanSec > 6 * 86400)
      ? d.toLocaleDateString([], { month: 'short', day: 'numeric', year: '2-digit' })
      : d.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });   // "18 Dec 18:15": short enough for 2–3 labels on a phone
    const lw = ctx.measureText(lbl).width, lx = Math.max(4, Math.min(plotW - lw - 4, x - lw / 2));
    if (lx < lastLblRight + 10) continue;
    ctx.fillText(lbl, lx, topPad + fullH + 6);
    lastLblRight = lx + lw;
  }

  // Shaded Profit & Stop-Loss Zones
  const tradeInfo = getActiveTradeLevels();
  if (state.showLevels && tradeInfo.levels.length >= 4) {
    const tp2Lv = tradeInfo.levels[0];
    const entryLv = tradeInfo.levels[2];
    const slLv = tradeInfo.levels[3];
    const yTp2 = Math.max(topPad, Math.min(topPad + plotH, yOfPrice(tp2Lv.price)));
    const yEntry = Math.max(topPad, Math.min(topPad + plotH, yOfPrice(entryLv.price)));
    const ySl = Math.max(topPad, Math.min(topPad + plotH, yOfPrice(slLv.price)));

    if (yEntry > yTp2) {
      ctx.fillStyle = 'rgba(0, 230, 138, 0.06)';
      ctx.fillRect(0, yTp2, plotW, yEntry - yTp2);
    }
    if (ySl > yEntry) {
      ctx.fillStyle = 'rgba(255, 59, 107, 0.07)';
      ctx.fillRect(0, yEntry, plotW, ySl - yEntry);
    }
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, topPad, plotW, plotH);
  ctx.clip();

  const iStart = Math.max(0, Math.floor(chartView.startIdx) - 1);
  const iEnd = Math.min(n - 1, Math.ceil(chartView.endIdx) + 1);

  // Volume Histogram
  if (state.showVolume) {
    let maxVol = 0;
    for (let i = iStart; i <= iEnd; i++) {
      if (bars[i].volume > maxVol) maxVol = bars[i].volume;
    }
    if (maxVol > 0) {
      const pxPerBar = plotW / visibleCount;
      if (pxPerBar < 1.5) {
        // dense view: one column per pixel (max volume in that column)
        const cols = Math.ceil(plotW) + 1;
        const colVol = new Float32Array(cols);
        const colUp = new Uint8Array(cols);
        for (let i = iStart; i <= iEnd; i++) {
          const cx = Math.round(xOfIdx(i));
          if (cx < 0 || cx >= cols) continue;
          if (bars[i].volume > colVol[cx]) { colVol[cx] = bars[i].volume; colUp[cx] = bars[i].close >= bars[i].open ? 1 : 0; }
        }
        for (let cx = 0; cx < cols; cx++) {
          if (colVol[cx] <= 0) continue;
          const vh = (colVol[cx] / maxVol) * (plotH * 0.18);
          ctx.fillStyle = colUp[cx] ? 'rgba(0, 230, 138, 0.22)' : 'rgba(255, 59, 107, 0.22)';
          ctx.fillRect(cx, topPad + plotH - vh, 1, vh);
        }
      } else {
        const barW = Math.max(1.4, pxPerBar * 0.68);
        for (let i = iStart; i <= iEnd; i++) {
          const b = bars[i];
          const vh = (b.volume / maxVol) * (plotH * 0.18);
          const x = xOfIdx(i);
          ctx.fillStyle = b.close >= b.open ? 'rgba(0, 230, 138, 0.22)' : 'rgba(255, 59, 107, 0.22)';
          ctx.fillRect(x - barW / 2, topPad + plotH - vh, barW, vh);
        }
      }
    }
  }

  // Candlesticks or Line
  if (state.chartType === 'LINE' || (plotW / visibleCount) < 0.6) {
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = iStart; i <= iEnd; i++) {
      const x = xOfIdx(i);
      const y = yOfPrice(bars[i].close);
      if (i === iStart) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else {
    const candleW = Math.max(1.6, Math.min(18, (plotW / visibleCount) * 0.72));
    for (let i = iStart; i <= iEnd; i++) {
      const b = bars[i];
      const x = xOfIdx(i);
      const isUp = b.close >= b.open;
      const col = isUp ? '#00e68a' : '#ff3b6b';
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = 1.1;

      ctx.beginPath();
      ctx.moveTo(x, yOfPrice(b.high));
      ctx.lineTo(x, yOfPrice(b.low));
      ctx.stroke();

      const yO = yOfPrice(b.open);
      const yC = yOfPrice(b.close);
      ctx.fillRect(x - candleW / 2, Math.min(yO, yC), candleW, Math.max(1.5, Math.abs(yC - yO)));
    }
  }

  // Indicators
  const drawSeriesLine = (arr, color, width = 1.5, dash = []) => {
    if (!Array.isArray(arr) || arr.length === 0) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    let started = false;
    for (let i = iStart; i <= iEnd; i++) {
      const val = arr[i];
      if (!Number.isFinite(val) || val <= 0) continue;
      const x = xOfIdx(i);
      const y = yOfPrice(val);
      if (!started) { ctx.moveTo(x, y); started = true; }
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  };

  const ind = getIndicators(bars);
  if (state.showEma20) drawSeriesLine(ind.ema20, '#00e5ff', 1.6);
  if (state.showEma9) drawSeriesLine(ind.ema9, '#ffb020', 1.4);
  if (state.showBB) {
    const bb = ind.bb;
    drawSeriesLine(bb.upper, 'rgba(168, 85, 247, 0.75)', 1.2, [4, 3]);
    drawSeriesLine(bb.lower, 'rgba(168, 85, 247, 0.75)', 1.2, [4, 3]);
  }
  if (state.showVwap) drawSeriesLine(ind.vwap, '#f472b6', 1.5);
  if (state.showEmaLong) { drawSeriesLine(ind.ema50, '#e879f9', 1.4); drawSeriesLine(ind.ema200, 'rgba(248,250,252,0.75)', 1.6); }
  if (state.showSupertrend) {
    const st = ind.st;
    ctx.save(); ctx.lineWidth = 1.8;
    for (let i = Math.max(iStart, 1); i <= iEnd; i++) {
      if (st.dir[i] !== st.dir[i - 1]) continue;                       // gap at each flip, like most charting apps
      ctx.strokeStyle = st.dir[i] === 1 ? 'rgba(0,230,138,0.9)' : 'rgba(255,59,107,0.9)';
      ctx.beginPath(); ctx.moveTo(xOfIdx(i - 1), yOfPrice(st.line[i - 1])); ctx.lineTo(xOfIdx(i), yOfPrice(st.line[i])); ctx.stroke();
    }
    ctx.restore();
  }

  if (state.showSR) {
    const lv = computeSRLevels(bars, bars[n - 1].close);
    ctx.save();
    ctx.font = '700 9px "JetBrains Mono", monospace';
    const zone = (z, col, tag) => {
      const y = Math.round(yOfPrice(z.price)) + 0.5;
      if (y < topPad || y > topPad + plotH) return;
      ctx.strokeStyle = col; ctx.globalAlpha = Math.min(0.95, 0.35 + z.touches * 0.12); ctx.lineWidth = z.touches >= 4 ? 2 : 1.2;
      ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(plotW, y); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = 0.9; ctx.fillStyle = col; ctx.fillText(`${tag}${'·'.repeat(Math.min(4, z.touches - 1))}`, 4, y - 3);
    };
    for (const z of lv.res) zone(z, '#ff5a6e', 'R');
    for (const z of lv.sup) zone(z, '#19e6ff', 'S');
    ctx.restore();
  }

  if (typeof cdPaint === 'function') cdPaint(ctx, bars, xOfIdx, yOfPrice, plotW, getTimeframeSeconds(state.timeframe));   // "Draw this chart for me" (js/05c)

  // this wallet's own buys (▲ green) and sells (▼ red) of the token on screen
  const marks = walletMarksFor(state.selectedAddress.toLowerCase());
  if (marks.length) {
    const times = bars.map(b => b.time);
    for (const m of marks) {
      let lo = 0, hi = n - 1;
      if (m.time < times[0] || m.time > times[n - 1] + getTimeframeSeconds(state.timeframe)) continue;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (times[mid] <= m.time) lo = mid; else hi = mid - 1; }
      if (lo < iStart || lo > iEnd) continue;
      const x = xOfIdx(lo), y = yOfPrice(m.px);
      ctx.fillStyle = m.side === 'BUY' ? '#00e68a' : '#ff3b6b';
      ctx.strokeStyle = '#06080d'; ctx.lineWidth = 1;
      ctx.beginPath();
      if (m.side === 'BUY') { ctx.moveTo(x, y + 3); ctx.lineTo(x - 6, y + 13); ctx.lineTo(x + 6, y + 13); }
      else { ctx.moveTo(x, y - 3); ctx.lineTo(x - 6, y - 13); ctx.lineTo(x + 6, y - 13); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }

  ctx.restore();

  // ---------- RSI / MACD panes under the price area ----------
  panes.forEach((kind, pi) => {
    const y0 = topPad + plotH + pi * paneH;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, y0 + 0.5); ctx.lineTo(plotW + axisW, y0 + 0.5); ctx.stroke();
    ctx.beginPath(); ctx.rect(0, y0 + 1, plotW, paneH - 2); ctx.clip();
    const iA = Math.max(iStart, 1), iB = iEnd;
    if (kind === 'RSI') {
      const r = ind.rsiS;
      const yv = (val) => y0 + 3 + (1 - val / 100) * (paneH - 6);
      ctx.fillStyle = 'rgba(168,85,247,0.07)'; ctx.fillRect(0, yv(70), plotW, yv(30) - yv(70));
      ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      for (const lv of [30, 70]) { ctx.beginPath(); ctx.moveTo(0, yv(lv)); ctx.lineTo(plotW, yv(lv)); ctx.stroke(); }
      ctx.setLineDash([]); ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 1.4; ctx.beginPath();
      for (let i = iA; i <= iB; i++) { const x = xOfIdx(i), y = yv(r[i]); if (i === iA) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#c084fc'; ctx.font = '600 10px "JetBrains Mono", monospace'; ctx.textBaseline = 'top';
      const hi = chartView.hoverX >= 0 && chartView.hoverX <= plotW ? Math.min(n - 1, Math.max(0, Math.round(idxOfX(chartView.hoverX)))) : n - 1;
      ctx.fillText(`RSI ${r[hi].toFixed(1)}`, plotW + 8, y0 + 4);
    } else {
      const m = ind.macd;
      let mx = 1e-18;
      for (let i = iA; i <= iB; i++) mx = Math.max(mx, Math.abs(m.line[i]), Math.abs(m.signal[i]), Math.abs(m.hist[i]));
      const yv = (val) => y0 + paneH / 2 - (val / mx) * (paneH / 2 - 4);
      const bw = Math.max(1, Math.min(8, (plotW / visibleCount) * 0.6));
      for (let i = iA; i <= iB; i++) {
        ctx.fillStyle = m.hist[i] >= 0 ? (m.hist[i] >= m.hist[i - 1] ? 'rgba(0,230,138,0.7)' : 'rgba(0,230,138,0.35)') : (m.hist[i] <= m.hist[i - 1] ? 'rgba(255,59,107,0.7)' : 'rgba(255,59,107,0.35)');
        const y = yv(m.hist[i]), yz = yv(0);
        ctx.fillRect(xOfIdx(i) - bw / 2, Math.min(y, yz), bw, Math.max(1, Math.abs(yz - y)));
      }
      const ln = (arr, col) => { ctx.strokeStyle = col; ctx.lineWidth = 1.3; ctx.beginPath(); for (let i = iA; i <= iB; i++) { const x = xOfIdx(i), y = yv(arr[i]); if (i === iA) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke(); };
      ln(m.line, '#38bdf8'); ln(m.signal, '#fb923c');
      ctx.restore();
      ctx.fillStyle = '#38bdf8'; ctx.font = '600 10px "JetBrains Mono", monospace'; ctx.textBaseline = 'top';
      ctx.fillText('MACD', plotW + 8, y0 + 4);
    }
  });

  // Right-Axis Border & Candle-Locked Price Levels
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.beginPath();
  ctx.moveTo(plotW + 0.5, 0);
  ctx.lineTo(plotW + 0.5, h);
  ctx.stroke();

  chartView.levelHitboxes = [];
  const drawPriceLevel = (lv, isSpot = false) => {
    if (!Number.isFinite(lv.price) || lv.price <= 0) return;
    const yRaw = yOfPrice(lv.price);
    if (yRaw < topPad - 8 || yRaw > topPad + plotH + 8) return;
    const y = Math.round(yRaw) + 0.5;

    ctx.save();
    ctx.strokeStyle = lv.color;
    ctx.lineWidth = isSpot ? 1.2 : 1.9;
    ctx.setLineDash(lv.dashed ? [6, 4] : []);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(plotW, y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '700 10px "JetBrains Mono", monospace';
    const boxW = axisW - 6;
    const boxH = 18;
    const boxX = plotW + 3;
    const boxY = y - boxH / 2;

    ctx.fillStyle = isSpot ? '#334155' : lv.color;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 4);
    ctx.fill();

    ctx.fillStyle = isSpot ? '#f8fafc' : '#06080d';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatPrice(lv.price), boxX + 6, y + 0.5);

    const tagW = ctx.measureText(lv.label).width + 12;
    const tagH = 18;
    const tagX = Math.max(6, plotW - tagW - 6);
    const tagY = y - tagH / 2;

    ctx.fillStyle = 'rgba(7, 11, 20, 0.94)';
    ctx.beginPath();
    ctx.roundRect(tagX, tagY, tagW, tagH, 4);
    ctx.fill();
    ctx.strokeStyle = lv.color;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = lv.color;
    ctx.fillText(lv.label, tagX + 6, y + 0.5);
    ctx.restore();

    if (!isSpot && lv.key) {
      chartView.levelHitboxes.push({ key: lv.key, yMin: y - 11, yMax: y + 11, xMin: tagX, xMax: plotW + axisW });
    }
  };

  if (Number.isFinite(tradeInfo.spot) && tradeInfo.spot > 0) {
    drawPriceLevel({ label: 'SPOT', price: tradeInfo.spot, color: '#94a3b8', dashed: true }, true);
  }
  if (state.showLevels) {
    for (const lv of tradeInfo.levels) {
      drawPriceLevel(lv, false);
    }
  }

  const onChart = (rows) => {                               // said on the chart itself: on a phone the line above it isn't shown
    ctx.save(); ctx.font = '600 12px Barlow, sans-serif'; ctx.fillStyle = '#cbd5e1'; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    rows((t) => ctx.measureText(t).width, plotW - 16).forEach((t, i) => ctx.fillText(t, 8, topPad + 6 + i * 15));
    ctx.restore();
  };
  if (chartOld && !chartRough) onChart((wide, room) => chartWords(chartOldSay(chartOld), wide, room));
  else if (chartRough || chartRoughTo >= bars[iStart].time) {
    onChart((wide, room) => chartRoughSay(getQuoteDisplaySymbol(state.tradeCurrency), !chartRough, wide, room));
  }

  // Crosshair & OHLCV HUD
  let inspectIdx = n - 1;
  if (chartView.hoverX >= 0 && chartView.hoverX <= plotW && chartView.hoverY >= topPad && chartView.hoverY <= topPad + plotH) {
    inspectIdx = Math.min(n - 1, Math.max(0, Math.round(idxOfX(chartView.hoverX))));
    const cx = Math.round(xOfIdx(inspectIdx)) + 0.5;
    const cy = Math.round(chartView.hoverY) + 0.5;

    ctx.save();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, topPad);
    ctx.lineTo(cx, topPad + fullH);
    ctx.moveTo(0, cy);
    ctx.lineTo(plotW, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    const hoverPx = priceOfY(cy);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(plotW + 3, cy - 9, axisW - 6, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatPrice(hoverPx), plotW + 9, cy + 0.5);
    ctx.restore();
  }

  const bHud = bars[inspectIdx] || bars[n - 1];
  const e20Arr = ind.ema20;
  const e9Arr = ind.ema9;
  if (bHud && $('hud-ohlc')) {
    $('hud-ohlc').textContent = `O ${formatPrice(bHud.open)}  H ${formatPrice(bHud.high)}  L ${formatPrice(bHud.low)}  C ${formatPrice(bHud.close)}`;
  }
  if ($('hud-ema20')) $('hud-ema20').textContent = `EMA20 ${chartRough ? '…' : formatPrice(e20Arr[inspectIdx])}`;
  if ($('hud-ema9')) $('hud-ema9').textContent = `EMA9 ${chartRough ? '…' : formatPrice(e9Arr[inspectIdx])}`;
  if ($('hud-rsi-top')) $('hud-rsi-top').textContent = chartRough ? 'RSI …' : n > 15 ? `RSI ${ind.rsiS[inspectIdx].toFixed(1)}` : 'RSI --';   // the same RSI as the panel under the chart and "Draw this chart"
}

// The words for that, broken over lines that fit. (pure)
function chartRoughSay(sym, part, width, room) {
  return chartWords(`Still loading ${sym}'s past prices. ${part ? 'Older candles' : 'These candles'} are rough until then`, width, room);
}
function chartWords(text, width, room) {
  const rows = ['']; for (const word of text.split(' ')) { const k = rows.length - 1, next = rows[k] ? `${rows[k]} ${word}` : word; if (rows[k] && width(next) > room) rows.push(word); else rows[k] = next; }
  return rows;
}
// Candles kept on this device are on screen and the newest aren't in yet: up to when they go.
const chartOldSay = (sec) => `Candles from your last visit, up to ${new Date(sec * 1000).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}. Newer ones aren't in yet`;
function fmtShortDate(sec) {
  return new Date(sec * 1000).toLocaleDateString([], { month: 'short', day: 'numeric', year: '2-digit' });
}

// ---------- chart <-> history store sync ----------
let chartWanted = new Set();
let chartJobToken = 0;
let chartHistoryState = 'loading';
let chartApprox = false, chartRoughTo = 0, chartRough = false, chartOld = 0;   // old: the newest candle kept on this device, while newer ones are on their way. rough: every candle is at today's price of the other coin, its own past isn't here yet
let lastTailSig = '';
let chartSyncTimer = null;
let wlRefreshTimer = null;

function updateGlobalHistoryReadinessBar() {
  const tLow = state.selectedAddress.toLowerCase();
  const qLow = state.tradeCurrency.toLowerCase();
  const tf = state.timeframe;
  const needQ = chartNeedsQuote(tLow, qLow, false);
  const targets = lightView() ? [] : state.tokens.filter(t => t.address.toLowerCase() !== qLow);   // the main view doesn't load the others

  let totalUnits = 1 + (needQ ? 1 : 0) + targets.length;
  let doneUnits = 0;

  const tH = state.candleCache[histKey(tLow, tf)];
  if (tH) {
    if (tH.exhausted || tH.gaveUp || chartHistoryState === 'done') doneUnits += 1;
    else if (tH.bars.length > 0) {
      doneUnits += Math.min(0.92, tH.bars.length / 300);
    }
  }

  if (needQ) {
    const qH = state.candleCache[histKey(qLow, tf)];
    if (qH) {
      if (qH.exhausted || qH.gaveUp || chartHistoryState === 'done') doneUnits += 1;
      else if (qH.bars.length > 0) {
        doneUnits += Math.min(0.92, qH.bars.length / 300);
      }
    }
  }

  let wlReadyCount = 0;
  for (const t of targets) {
    const low = t.address.toLowerCase();
    const h = state.candleCache[histKey(low, tf)];
    if (h && (h.bars.length >= (tf === '1D' ? 120 : 250) || h.exhausted || h.gaveUp)) {
      doneUnits += 1;
      wlReadyCount += 1;
    } else if (h && h.bars.length > 0) {
      doneUnits += Math.min(0.85, h.bars.length / 300);
    }
  }

  // "Ready" = enough real candles to trade on (indicators, levels, verdicts); deep history keeps loading behind
  const activeDone = chartHistoryState === 'done' || chartHistoryState === 'nodata' || (tH && tH.exhausted) || activeRenderedBars.length >= (state.timeframe === '1D' ? 120 : 300);
  const deepLoading = !(chartHistoryState === 'done' || chartHistoryState === 'nodata' || chartHistoryState === 'unreachable');
  const allWlDone = wlReadyCount >= targets.length;
  const isFullyReady = activeDone && allWlDone && activeRenderedBars.length >= 20 && !lastChartSynthetic;
  const pct = isFullyReady ? 100 : Math.min(99, Math.max(4, Math.round((doneUnits / Math.max(1, totalUnits)) * 100)));

  const fillEl = $('hist-bar-fill');
  const pctEl = $('hist-bar-pct');
  const statusEl = $('hist-bar-status');
  const dotEl = $('hist-bar-dot');
  const runBtn = $('hist-bar-run-bt-btn');
  const hdrPill = $('hdr-history-ready-pill');
  const hdrDot = $('hdr-ready-dot');
  const hdrText = $('hdr-ready-text');

  if (fillEl && fillEl.style.width !== `${pct}%`) fillEl.style.width = `${pct}%`;
  if (pctEl) {
    setText(pctEl, `${pct}%`);
    setCls(pctEl, isFullyReady ? 'text-thrustGreen font-extrabold tabular' : 'text-pulseCyan font-extrabold tabular');
  }

  if (isFullyReady) {
    if (statusEl) {
      setText(statusEl, deepLoading
        ? `✓ Ready · ${wlReadyCount}/${targets.length} pairs live · older history loading in background (${activeRenderedBars.length.toLocaleString()} bars, from ${fmtShortDate(activeRenderedBars[0].time)})…`
        : `✓ ${tH && /unavailable/.test(tH.note || '') ? 'Loaded all reachable data (older history source offline)' : 'All data loaded'} · ${activeRenderedBars.length.toLocaleString()} bars from ${fmtShortDate(activeRenderedBars[0].time)} · ${wlReadyCount}/${targets.length} pairs live`);
      setCls(statusEl, 'text-thrustGreen font-bold');
    }
    if (dotEl) setCls(dotEl, 'h-2 w-2 rounded-full bg-thrustGreen');
    if (runBtn) runBtn.classList.remove('hidden');
    if (hdrPill) setCls(hdrPill, 'hidden');   // loaded: nothing to say
    $('chart-history-progress-wrap')?.classList.add('hidden');
    if (hdrDot) setCls(hdrDot, 'h-2 w-2 rounded-full bg-thrustGreen');
    if (hdrText) setText(hdrText, '100% Loaded');

  } else {
    const barInfo = activeRenderedBars.length > 0 && !lastChartSynthetic
      ? `${activeRenderedBars.length.toLocaleString()} bars (from ${fmtShortDate(activeRenderedBars[0].time)})`
      : 'initial candles';
    const busy = marketBusy();
    if (statusEl && document.getElementById('net-blocked-banner')) {
      setText(statusEl, isPhoneLayout() ? 'No internet' : 'Blocked: this page cannot reach the internet (see message above)');
      setCls(statusEl, 'text-dangerRed font-bold');
    } else if (statusEl) {
      setText(statusEl, isPhoneLayout() ? (busy ? 'Price source busy' : 'Loading prices')   // one short line beside "Indicators" (css)
        : busy ? 'A data source is busy. Try again shortly.' : `Loading older prices: ${barInfo} · ${wlReadyCount} of ${targets.length} tokens ready…`);
      setCls(statusEl, 'text-slate-200 font-bold');
    }
    if (dotEl) setCls(dotEl, 'h-2 w-2 rounded-full bg-pulseCyan live-dot');
    if (runBtn) runBtn.classList.add('hidden');
    if (hdrPill) setCls(hdrPill, 'px-2.5 py-1.5 rounded-lg bg-solarAmber/15 border border-solarAmber/35 text-solarAmber font-bold flex items-center gap-1.5');
    $('chart-history-progress-wrap')?.classList.remove('hidden');
    if (hdrDot) setCls(hdrDot, 'h-2 w-2 rounded-full bg-solarAmber live-dot');
    if (hdrText) setText(hdrText, busy ? `Data busy · ${pct}%` : `Loading History ${pct}%`);
  }
}

function chartNeedsQuote(tLow, qLow, inUsd) {
  return !(inUsd || qLow === USDC_NATIVE.toLowerCase() || qLow === tLow);
}

// Default: full history. The page is usable as soon as the newest candles arrive; older history fills in behind.
// Starts with the last 5,000 candles (fast). "Full history" in the chart menu loads everything back to 2023.
const DEFAULT_CHART_DEPTH = 5000;
function getChartDepth() { try { const v = localStorage.getItem('pulsesignal_pro_depth_v2'); return v ? Number(v) : DEFAULT_CHART_DEPTH; } catch (_) { return DEFAULT_CHART_DEPTH; } }
let chartLoadT0 = 0, chartLoadN0 = 0;
// Main view: only the newest candles at first (the screen shows 140); the rest when someone scrolls back or tests a level (PUL-153).
const CHART_LIGHT = 300;
let chartShort = false;
function chartMore() {
  if (!chartShort) return;
  chartShort = false;
  const q = state.tradeCurrency.toLowerCase();
  for (const low of [state.selectedAddress.toLowerCase(), q]) ensureHist(low, state.timeframe).ease = true;
  startChartHistory(); setTimeout(getWplsUsdHourly, 4000);                     // the older dollar prices of PLS, after the candles being waited for
}
function startChartHistory() {
  const tLow = state.selectedAddress.toLowerCase();
  const qLow = state.tradeCurrency.toLowerCase();
  const tf = state.timeframe;
  const needQ = chartNeedsQuote(tLow, qLow, state.chartInUsd);
  chartWanted = new Set([histKey(tLow, tf)]);
  if (needQ) chartWanted.add(histKey(qLow, tf));
  chartHistoryState = 'loading';
  chartLoadT0 = Date.now(); chartLoadN0 = 0;
  updateGlobalHistoryReadinessBar();
  const token = ++chartJobToken;
  const job = addHistJob({
    tag: 'chart', tLow, qLow, tf, needQ,
    target: chartShort ? Math.min(CHART_LIGHT, getChartDepth()) : getChartDepth(), prio: 2, initPrio: 0,
    active: () => token === chartJobToken
  });
  job.promise.then((st) => {
    if (token !== chartJobToken) return;
    chartHistoryState = st;
    updateChartBadge();
    updateGlobalHistoryReadinessBar();
  });
}

const CHART_MIN_BARS = 20;
function updateChartBadge() {
  const bdg = $('chart-source-badge');
  if (!bdg) return;
  const tLow = state.selectedAddress.toLowerCase();
  const tH = state.candleCache[histKey(tLow, state.timeframe)];
  const n = activeRenderedBars.length;
  const amber = 'text-[10px] text-amber-400 font-bold';
  const cyan = 'text-[10px] text-pulseCyan';
  const dim = 'text-[10px] text-slate-400';
  let text;
  let cls = dim;
  if (lastChartSynthetic || !n) {
    if (tH && (tH.error === 'no-data' || tH.error === 'no-pool')) { text = 'No candle data found for this token'; cls = amber; }
    else if (tH && tH.gaveUp) { text = 'Couldn\'t load the candles. Tap Refresh to try again'; cls = amber; }
    else if (tH && tH.exhausted && tH.bars.length && tH.bars.length < CHART_MIN_BARS) {   // it won't fill up by waiting: say so instead of "Loading" for ever
      const c = tH.bars.length; text = `Only ${c} candle${c === 1 ? '' : 's'} so far: not enough for a chart` + (state.timeframe === '15m' ? '' : ' · try a shorter candle, like 15m'); cls = amber;
    }
    else if (tH && tH.dust) { text = 'Hardly traded: no recent trade worth even $0.01, so there\'s nothing to chart yet'; cls = amber; }
    else if (tH && tH.status === 'retry' && sgState.pairs[tH.poolAddr]?.none) { text = 'This pool isn\'t on PulseX, so only GeckoTerminal has its candles, and it\'s busy · retrying…'; cls = amber; }
    else if (tH && tH.status === 'retry' && tH.failStreak >= 2) { text = 'The price history isn\'t answering right now. Trying again…'; cls = amber; }
    else if (tH && tH.status === 'retry') { text = 'Feed busy · retrying…'; cls = cyan; }
    else if (priceFeedStatus === 'down') { text = 'Loading candles… (price feed not responding yet)'; cls = cyan; }
    else { text = 'Loading candles…'; cls = cyan; }
  } else {
    let tail;
    if (chartHistoryState === 'done') tail = tH && tH.capped ? 'history capped' : (tH && !tH.exhausted && isFinite(getChartDepth()) ? `last ${n.toLocaleString()} bars (${chartShort ? 'scroll back' : 'depth menu'} for more)` : (tH && tH.note ? `all available ✓ · ${tH.note}` : 'full history ✓'));
    else if (chartHistoryState === 'nodata') tail = 'no more data';
    else if (chartHistoryState === 'unreachable') { tail = 'feed interrupted · ↻ to retry'; cls = amber; }
    else if (tH && tH.status === 'retry') { tail = 'loading older history (retrying)…'; cls = cyan; }
    else if (chartOld) { tail = 'newer candles are not in yet'; cls = cyan; }
    else if (chartApprox) { tail = `still loading ${getQuoteDisplaySymbol(state.tradeCurrency)}'s past prices…`; cls = cyan; }
else {
      const secs = Math.max(0.5, (Date.now() - chartLoadT0) / 1000);
      if (!chartLoadN0) chartLoadN0 = n;
      const rate = Math.round((n - chartLoadN0) / secs);
      tail = 'loading older history…' + (rate > 0 ? ` ${rate.toLocaleString()} bars/s` : ''); cls = cyan;
    }
    text = `${n.toLocaleString()} bars · from ${fmtShortDate(activeRenderedBars[0].time)} · ${tail}`;
    if (tH && tH.srcs && tH.srcs.size) {
      const lbl = { gecko: 'GeckoTerminal', snapshots: 'PulseX hourly (older)', subgraph: 'PulseX swaps', chain: 'the blockchain' };
      text += ' · ' + [...tH.srcs].map(x => lbl[x] || x).join(' + ');
    }
  }
  const d15 = $('deep15-btn');
  if (d15) d15.classList.toggle('hidden', !(state.timeframe === '15m' && tH && /free data limit|goes back ~6 months/.test(tH.note || '') && !deep15Has(tLow)));
  const changed = bdg.textContent !== text;
  setText(bdg, text);
  setCls(bdg, cls);                        // only touch the page when something actually changed
  if (changed && !n) renderNativeCanvasChart();
  updateGlobalHistoryReadinessBar();
}

// Re-derive the active chart from the shared store. reset=true re-fits the view
// (token/timeframe/unit change); otherwise the view is kept stable while older
// candles are prepended or newer candles appended.
function syncChartFromStore(reset = false) {
  const tLow = state.selectedAddress.toLowerCase();
  const qLow = state.tradeCurrency.toLowerCase();
  const tf = state.timeframe;
  const inUsd = state.chartInUsd;
  const d = derivePairBars(tLow, qLow, tf, inUsd, true);

  if (!d || d.bars.length < CHART_MIN_BARS) {
    if (reset || lastChartSynthetic || !activeRenderedBars.length) {
      activeRenderedBars = [];            // no fake candles: the canvas shows a loading / status message instead
      lastChartSynthetic = true;
      renderNativeCanvasChart();
    }
    updateChartBadge();
    return false;
  }

  chartApprox = !!d.approx; chartRough = !!d.rough; chartRoughTo = d.roughTo || 0; chartOld = d.old || 0;
  const nb = d.bars;
  const old = activeRenderedBars;
  const hardFit = reset || lastChartSynthetic || !old.length;

  if (hardFit) {
    activeRenderedBars = nb;
    lastChartSynthetic = false;
    fitChartViewport(true);
  } else if (old !== nb) {
    const oldN = old.length;
    const width = chartView.endIdx - chartView.startIdx;
    const atTail = chartView.endIdx >= oldN - 1;
    const lowerBound = (arr, t) => { let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid].time < t) lo = mid + 1; else hi = mid; } return lo; };
    if (chartView.followAll) {
      chartView.startIdx = 0;
      chartView.endIdx = nb.length + 3;
    } else {
      let newStart;
      if (atTail) {
        const newEnd = nb.length + (chartView.endIdx - oldN);
        newStart = newEnd - width;
      } else {
        const a = Math.max(0, Math.min(oldN - 1, Math.floor(chartView.startIdx)));
        const frac = chartView.startIdx - a;
        newStart = lowerBound(nb, old[a].time) + frac;
      }
      const delta = newStart - chartView.startIdx;
      chartView.startIdx = newStart;
      chartView.endIdx = newStart + width;
      chartView.dragStartStartIdx += delta;
      chartView.dragStartEndIdx += delta;
    }
    activeRenderedBars = nb;
  }

  applyLiveTick();
  const bars = activeRenderedBars;
  const last = bars[bars.length - 1];
  const sig = `${tLow}_${qLow}_${tf}_${inUsd}_${last.time}_${last.close}`;
  if (hardFit || sig !== lastTailSig) {
    lastTailSig = sig;
    analyzeToken(tLow, qLow);
    renderSelectedCoinDetail();
    if (hardFit) renderWatchlist();
    if (hardFit && state.tradeMode === 'AUTO') setTimeout(() => applyAutoRecommendation(true), 0);
  }
  if ($('hud-dex-pool-label')) {
    $('hud-dex-pool-label').textContent = `${getTokenMeta(tLow).symbol}/${inUsd ? 'USD' : getQuoteDisplaySymbol(qLow)} (${tf}) · ${chartOld ? 'saved earlier' : chartBehind(chartGap(tLow)) ? 'behind the price' : priceAgeOk(tLow) && (inUsd || priceAgeOk(qLow)) ? 'Live' : 'last known'}`;
  }
  updateChartBadge();
  drawChartPriceLines();
  return true;
}

function scheduleChartSync() {
  if (chartSyncTimer) return;
  chartSyncTimer = setTimeout(() => {
    chartSyncTimer = null;
    if (state.chartMode === 'AI_CHART' || true) syncChartFromStore(false);
  }, activeRenderedBars.length ? 120 : 30);         // first paint as soon as candles land
}

function onChartHistNotify(h) {
  const tLow = state.selectedAddress.toLowerCase();
  const qLow = state.tradeCurrency.toLowerCase();
  const tf = state.timeframe;
  if (h.key === histKey(tLow, tf) || (chartNeedsQuote(tLow, qLow, state.chartInUsd) && h.key === histKey(qLow, tf))) {
    scheduleChartSync();
  }
}

function scheduleWatchlistRefresh() {
  if (wlRefreshTimer) return;
  wlRefreshTimer = setTimeout(() => {
    wlRefreshTimer = null;
    recomputeAllAnalyses();
    renderWatchlist();
  }, 700);
}

// Real candles for every watchlist token (low priority) so the READY / FORMING
// verdicts are computed from real data instead of placeholder bars.
function prefetchWatchlistRecent() {
  if (lightView()) return;                     // those verdicts only show with all tools
  const tf = state.timeframe;
  const qLow = state.tradeCurrency.toLowerCase();
  const sel = state.selectedAddress.toLowerCase();
  for (const t of state.tokens) {
    const low = t.address.toLowerCase();
    if (low === qLow || low === sel) continue;
    const needQ = chartNeedsQuote(low, qLow, false);
    const job = addHistJob({
      tag: `wl_${low}`, tLow: low, qLow, tf, needQ,
      target: 300, prio: 1.8, initPrio: 1.5,      // a watchlist token's newest page beats deep chart history
      active: () => state.timeframe === tf && state.tradeCurrency.toLowerCase() === qLow,
      onStep: (h) => { if (h.bars.length >= 30) scheduleWatchlistRefresh(); }   // verdicts as soon as candles land
    });
    job.promise.then((st) => { if (st === 'done') scheduleWatchlistRefresh(); updateGlobalHistoryReadinessBar(); });
  }
}

// Keep the newest candle(s) of the visible chart current.
async function refreshChartLatest() {
  if (document.hidden || state.chartMode !== 'AI_CHART' || geckoThrottled()) return;
  const tLow = state.selectedAddress.toLowerCase();
  const qLow = state.tradeCurrency.toLowerCase();
  const tf = state.timeframe;
  const lows = [tLow];
  if (chartNeedsQuote(tLow, qLow, state.chartInUsd)) lows.push(qLow);
  for (const low of lows) {
    const h = state.candleCache[histKey(low, tf)];
    if (!h || !h.initDone || !h.bars.length || !h.poolAddr || h.syncing) continue;
    const st = await syncLatest(h, 1, () => chartWanted.has(h.key));
    if (st === 'ok') notifyHist(h);
  }
}

function fitAllHistory() {
  const n = activeRenderedBars.length;
  if (n === 0) return;
  chartView.followAll = true;
  chartView.startIdx = 0;
  chartView.endIdx = n + 3;
  chartView.autoY = true;
  renderNativeCanvasChart();
  if (chartHistoryState === 'unreachable' || chartHistoryState === 'nodata') startChartHistory();
}

function applyLiveTick() {
  const n = activeRenderedBars.length;
  if (n === 0 || lastChartSynthetic || chartOld) return;      // a live price next to candles from an earlier visit would draw a jump nobody saw
  const tLow = state.selectedAddress.toLowerCase();
  const qLow = state.tradeCurrency.toLowerCase();
  const spot = state.chartInUsd
    ? Number(getMarketData(tLow)?.priceUsd || 0)
    : getPairSpotPrice(tLow, qLow);
  if (!(spot > 0)) return;
  const step = getTimeframeSeconds(state.timeframe);
  const nowSec = Math.floor(Date.now() / 1000);
  const bucket = nowSec - (nowSec % step);
  let last = activeRenderedBars[n - 1];
  const r = spot / last.close;
  if (!(r > 0.5 && r < 2)) return;
  if (bucket > last.time) {
    last = { time: bucket, open: last.close, high: Math.max(last.close, spot), low: Math.min(last.close, spot), close: spot, volume: 0 };
    activeRenderedBars.push(last);
    if (chartView.endIdx >= n + 2) { chartView.endIdx += 1; chartView.startIdx += 1; }
  } else {
    last.close = spot;
    last.high = Math.max(last.high, spot);
    last.low = Math.min(last.low, spot);
  }
}

function drawChartPriceLines() {
  applyLiveTick();
  const a = state.analysisByAddr[state.selectedAddress.toLowerCase()] || analyzeToken(state.selectedAddress, state.tradeCurrency);
  if ($('hud-rr-top')) $('hud-rr-top').textContent = a.buyZone > 0 ? `Target 2 before fees: ${a.rrRatio}× risk` : 'Target 2 before fees: --';
  renderNativeCanvasChart();
}

function syncDexScreenerIframeUrl() {
  const tLow = state.selectedAddress.toLowerCase();
  const poolAddr = getMarketData(tLow)?.pairAddress || KNOWN_PRIMARY_POOLS[tLow] || KNOWN_PRIMARY_POOLS[PLSX_ADDR.toLowerCase()];
  if ($('open-dexscreener-tab-link')) {
    $('open-dexscreener-tab-link').href = `https://dexscreener.com/pulsechain/${poolAddr}`;
  }
  const iframe = $('dexscreener-iframe');
  if (iframe && state.chartMode === 'DEXSCREENER') {
    const tfMap = { '15m': '15', '1h': '60', '4h': '240', '1D': '1D' };
    const interval = tfMap[state.timeframe] || '15';
    const chartType = state.chartType === 'LINE' ? '2' : '1';
    const quoteUnit = state.chartInUsd ? 'usd' : 'native';
    const targetUrl = `https://dexscreener.com/pulsechain/${poolAddr}?embed=1&theme=dark&trades=0&info=0&interval=${interval}&chartType=${chartType}&quote=${quoteUnit}`;
    if (iframe.src !== targetUrl) iframe.src = targetUrl;
  }
}

async function loadAndRenderSelectedChart(forceReload = false) {
  const seq = ++chartRequestSeq;
  const tLow = state.selectedAddress.toLowerCase();
  const qLow = state.tradeCurrency.toLowerCase();
  const tf = state.timeframe;
  const inUsd = state.chartInUsd;

  if (forceReload) {
    await resetHistory(tLow, tf);
    if (chartNeedsQuote(tLow, qLow, inUsd)) await resetHistory(qLow, tf);
    if (seq !== chartRequestSeq) return;
  }
  chartView.followAll = false;
  chartView.autoY = true;
  state.recommendation = null; lastAutoSig = '';
  try { renderRecommendation(); renderLearningCard(); } catch (_) {}
  syncDexScreenerIframeUrl();
  lastTailSig = '';
  lastChartSynthetic = true;
  chartHistoryState = 'loading';
  // instant: whatever is already in memory / IndexedDB, otherwise a placeholder
  syncChartFromStore(true);
  if ($('hud-dex-pool-label')) {
    $('hud-dex-pool-label').textContent = `${getTokenMeta(tLow).symbol}/${inUsd ? 'USD' : getQuoteDisplaySymbol(qLow)} (${tf}) · Syncing`;
  }
  // candles this device kept from an earlier visit: on screen at once, before any answer from outside
  const kept = (chartNeedsQuote(tLow, qLow, inUsd) ? [tLow, qLow] : [tLow]).map((low) => ensureHist(low, tf)).filter((h) => !h.dbTried);
  if (kept.length) Promise.all(kept.map(histFromDevice)).then((got) => { if (seq === chartRequestSeq && lastChartSynthetic && got.some(Boolean)) syncChartFromStore(true); }).catch(() => {});
  // background: newest candles first, then the entire history (shared store, resumable)
  chartShort = lightView() && !localStorage.getItem('pulsesignal_pro_depth_v2');
  startChartHistory();
  prefetchWatchlistRecent();
}

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
function showChartHint(text) {
  const stage = $('native-chart-stage'); if (!stage) return;
  let el = $('chart-hint');
  if (!el) {
    el = document.createElement('div'); el.id = 'chart-hint';
    el.style.cssText = 'position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:5;background:rgba(0,0,0,.82);color:#e2e8f0;border:1px solid rgba(255,255,255,.15);border-radius:8px;padding:6px 10px;font:600 11px Inter,sans-serif;pointer-events:none;transition:opacity .3s;white-space:nowrap';
    if (getComputedStyle(stage).position === 'static') stage.style.position = 'relative';
    stage.appendChild(el);
  }
  el.textContent = text; el.style.opacity = '1';
  clearTimeout(el._t); el._t = setTimeout(() => { el.style.opacity = '0'; }, 2600);
}

function initNativeCanvasInteractions() {
  const stage = $('native-chart-stage');
  if (!stage) return;

  const getStagePos = (clientX, clientY) => {
    const rect = stage.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top, w: rect.width, h: rect.height };
  };

  const applyDraggedLevelPrice = (levelKey, rawPrice) => {
    if (!Number.isFinite(rawPrice) || rawPrice <= 0) return;
    const tLow = state.selectedAddress.toLowerCase();
    const qLow = state.tradeCurrency.toLowerCase();
    const factor = chartLevelFactor(state.activePosition, qLow, state.chartInUsd);
    if (!factor) return;

    const info = getActiveTradeLevels();
    const dp = {};
    for (const l of info.levels) dp[l.key] = l.price;
    const entryKey = info.isLocked ? 'entry' : 'buyZone';
    const gap = 0.001;
    let newPrice = rawPrice;
    if (levelKey === entryKey) newPrice = Math.min(dp.tp1 * (1 - gap), Math.max(dp.stopLoss * (1 + gap), newPrice));
    else if (levelKey === 'stopLoss') newPrice = Math.min(dp[entryKey] * (1 - gap), newPrice);
    else if (levelKey === 'tp1') newPrice = Math.min(dp.tp2 * (1 - gap), Math.max(dp[entryKey] * (1 + gap), newPrice));
    else if (levelKey === 'tp2') newPrice = Math.max(dp.tp1 * (1 + gap), newPrice);
    if (!(newPrice > 0)) return;

    const storedPrice = newPrice / factor;
    if (!Number.isFinite(storedPrice)) return;

    if (state.activePosition && state.activePosition.address.toLowerCase() === tLow) {
      const posVal = storedPrice;
      if (levelKey === 'entry') state.activePosition.entryPrice = posVal;
      else if (levelKey === 'tp1') state.activePosition.tp1 = posVal;
      else if (levelKey === 'tp2') state.activePosition.tp2 = posVal;
      else if (levelKey === 'stopLoss') state.activePosition.stopLoss = posVal;
    } else {
      const plan = state.analysisByAddr[tLow] || analyzeToken(tLow, qLow);
      const ovKey = `${tLow}_${qLow}_${state.strategy}`;
      const cur = Object.assign({ buyZone: plan.buyZone, tp1: plan.tp1, tp2: plan.tp2, stopLoss: plan.stopLoss }, state.customPlanOverrides[ovKey] || {});
      cur[levelKey] = storedPrice;
      state.customPlanOverrides[ovKey] = cur;
      analyzeToken(tLow, qLow);
    }
  };

  let lineRefreshQueued = false;
  const scheduleLineRefresh = () => {
    if (lineRefreshQueued) return;
    lineRefreshQueued = true;
    requestAnimationFrame(() => {
      lineRefreshQueued = false;
      if (state.activePosition && state.activePosition.address.toLowerCase() === state.selectedAddress.toLowerCase()) renderActivePositionCard();
      renderSelectedCoinDetail();
      drawChartPriceLines();
    });
  };

  const beginLevelDrag = (key) => {
    if (state.tradeMode === 'AUTO') {
      const k = `${state.selectedAddress.toLowerCase()}_${state.tradeCurrency.toLowerCase()}_${state.strategy}`;
      if (state.customPlanOverrides[k]) delete state.customPlanOverrides[k].auto;   // keep the levels, now yours
      state.tradeMode = 'MANUAL'; renderModeControls(); showToast('Manual mode: you moved a line, so you are in control');
    }
    chartView.followAll = false;
    chartView.draggingLevelKey = key;
    chartView.autoYBeforeDrag = chartView.autoY;
    chartView.autoY = false;
  };

  const moveLevelDrag = (y, h) => {
    const topPad = 16;
    const plotH = chartView.mainPlotH || Math.max(100, h - topPad - 24);
    const px = chartView.yMax - ((y - topPad) / plotH) * (chartView.yMax - chartView.yMin);
    applyDraggedLevelPrice(chartView.draggingLevelKey, px);
    scheduleLineRefresh();
  };

  const endLevelDrag = () => {
    if (!chartView.draggingLevelKey) return;
    chartView.draggingLevelKey = null;
    if (chartView.autoYBeforeDrag) chartView.autoY = true;
    saveState();
    recomputeAllAnalyses();
    renderWatchlist();
    renderSelectedCoinDetail();
    drawChartPriceLines();
    showToast('Trade level updated');
  };

  const findLevelHit = (pos, touch) => {
    let best = null, bestD = 1e9;
    for (const hb of chartView.levelHitboxes) {
      const cy = (hb.yMin + hb.yMax) / 2;
      const d = Math.abs(pos.y - cy);
      const tol = touch ? 18 : 11;
      // touch: grab a line by its label (with a little slack for fingers), so swipes elsewhere on the chart scroll the page
      const xOk = touch ? (pos.x >= hb.xMin - 24 && pos.x <= hb.xMax + 24) : (pos.x >= hb.xMin && pos.x <= hb.xMax);
      if (xOk && d <= tol && d < bestD) { best = hb; bestD = d; }
    }
    return best;
  };

  stage.addEventListener('mousemove', (e) => {
    const pos = getStagePos(e.clientX, e.clientY);
    chartView.hoverX = pos.x;
    chartView.hoverY = pos.y;
    const plotW = Math.max(120, pos.w - 86);

    if (chartView.draggingLevelKey) {
      moveLevelDrag(pos.y, pos.h);
      return;
    }

    if (chartView.draggingYAxis) {
      const dy = pos.y - chartView.dragStartY;
      const factor = Math.exp(dy * 0.006);
      const mid = (chartView.dragStartYMin + chartView.dragStartYMax) / 2;
      const half = ((chartView.dragStartYMax - chartView.dragStartYMin) / 2) * factor;
      chartView.autoY = false;
      chartView.yMin = Math.max(1e-15, mid - half);
      chartView.yMax = mid + half;
      renderNativeCanvasChart();
      return;
    }

    if (chartView.draggingPan) {
      const dx = pos.x - chartView.dragStartX;
      const span = chartView.dragStartEndIdx - chartView.dragStartStartIdx;
      const shiftBars = (dx / plotW) * span;
      const n = activeRenderedBars.length;
      let nextStart = chartView.dragStartStartIdx - shiftBars;
      let nextEnd = chartView.dragStartEndIdx - shiftBars;
      if (nextStart < -2) { nextEnd += (-2 - nextStart); nextStart = -2; }
      if (nextEnd > n + 8) { nextStart -= (nextEnd - (n + 8)); nextEnd = n + 8; }
      chartView.startIdx = nextStart;
      chartView.endIdx = nextEnd;
      renderNativeCanvasChart();
      return;
    }

    const hit = findLevelHit(pos, false);
    if (hit || pos.x > plotW) stage.style.cursor = 'ns-resize';
    else stage.style.cursor = 'crosshair';

    renderNativeCanvasChart();
  });

  stage.addEventListener('mousedown', (e) => {
    const pos = getStagePos(e.clientX, e.clientY);
    const plotW = Math.max(120, pos.w - 86);
    const hit = findLevelHit(pos, false);
    if (hit) {
      beginLevelDrag(hit.key);
      return;
    }
    chartView.followAll = false;
    if (pos.x > plotW) {
      chartView.draggingYAxis = true;
      chartView.dragStartY = pos.y;
      chartView.dragStartYMin = chartView.yMin;
      chartView.dragStartYMax = chartView.yMax;
      return;
    }
    chartView.draggingPan = true;
    chartView.dragStartX = pos.x;
    chartView.dragStartStartIdx = chartView.startIdx;
    chartView.dragStartEndIdx = chartView.endIdx;
  });

  window.addEventListener('mouseup', () => {
    endLevelDrag();
    chartView.draggingPan = false;
    chartView.draggingYAxis = false;
    chartView.draggingLevelKey = null;
  });

  stage.addEventListener('mouseleave', () => {
    if (chartView.draggingPan || chartView.draggingYAxis || chartView.draggingLevelKey) return;
    chartView.hoverX = -1;
    chartView.hoverY = -1;
    renderNativeCanvasChart();
  });

  // Scrolling the page must never get stuck on the chart. The wheel zooms the chart only when you mean it:
  // Ctrl/⌘ held (trackpad pinch sends this too), or after clicking the chart (until the mouse leaves it).
  let chartWheelHintShown = false;
  stage.addEventListener('mousedown', () => { chartView.wheelArmed = true; });
  stage.addEventListener('mouseleave', () => { chartView.wheelArmed = false; });
  stage.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey && !chartView.wheelArmed && !cfs.on) {
      if (!chartWheelHintShown) { chartWheelHintShown = true; showChartHint(isMac() ? 'Hold ⌘ and scroll (or pinch) to zoom the chart · or click it first' : 'Hold Ctrl and scroll to zoom the chart · or click it first'); }
      return;                                   // let the page scroll
    }
    e.preventDefault();
    chartView.followAll = false;
    const pos = getStagePos(e.clientX, e.clientY);
    const plotW = Math.max(120, pos.w - 86);
    const n = activeRenderedBars.length;
    if (n < 5) return;

    const zoomFactor = e.deltaY > 0 ? 1.14 : 0.86;
    const anchorRatio = Math.max(0, Math.min(1, pos.x / plotW));
    const curSpan = chartView.endIdx - chartView.startIdx;
    const nextSpan = Math.max(12, Math.min(n + 15, curSpan * zoomFactor));
    const anchorIdx = chartView.startIdx + anchorRatio * curSpan;
    chartView.startIdx = Math.max(-2, anchorIdx - anchorRatio * nextSpan);
    chartView.endIdx = Math.min(n + 8, chartView.startIdx + nextSpan);
    renderNativeCanvasChart();
  }, { passive: false });

  stage.addEventListener('dblclick', () => fitChartViewport(true));
  const newest = $('chart-newest'); ['mousedown', 'touchstart', 'dblclick'].forEach((ev) => newest?.addEventListener(ev, (x) => x.stopPropagation(), { passive: true }));
  newest?.addEventListener('click', (ev) => { ev.stopPropagation(); fitChartViewport(true); });

  // Touch: a finger that moves mostly up/down scrolls the PAGE (never stuck on the chart). Sideways moves the
  // chart, two fingers zoom it, and a finger that lands on a trade line drags the line.
  stage.addEventListener('touchstart', (e) => {
    chartView.touchMode = '';
    if (e.touches.length === 1) {
      const pos = getStagePos(e.touches[0].clientX, e.touches[0].clientY);
      chartView.touchX0 = e.touches[0].clientX;
      chartView.touchY0 = e.touches[0].clientY;
      chartView.hoverX = pos.x;
      chartView.hoverY = pos.y;
      const hit = findLevelHit(pos, true);
      if (hit) {
        beginLevelDrag(hit.key);
        chartView.touchMode = 'line';
        e.preventDefault();
        return;
      }
      if (cfs.on && pos.x > Math.max(120, pos.w - 86)) {      // full screen: a finger on the price scale stretches it, like the mouse does
        chartView.followAll = false; chartView.touchMode = 'axis'; chartView.draggingYAxis = true;
        chartView.dragStartY = pos.y; chartView.dragStartYMin = chartView.yMin; chartView.dragStartYMax = chartView.yMax;
        return;
      }
      chartView.touchMode = 'undecided';
      chartView.draggingPan = true;
      chartView.dragStartX = pos.x;
      chartView.dragStartStartIdx = chartView.startIdx;
      chartView.dragStartEndIdx = chartView.endIdx;
    } else if (e.touches.length === 2) {
      chartView.followAll = false;
      chartView.draggingPan = false;
      chartView.draggingYAxis = false;
      if (chartView.draggingLevelKey) endLevelDrag();
      chartView.pinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
    }
  }, { passive: false });

  stage.addEventListener('touchmove', (e) => {
    if (e.touches.length === 1 && chartView.touchMode === 'undecided') {
      const dx = Math.abs(e.touches[0].clientX - chartView.touchX0), dy = Math.abs(e.touches[0].clientY - chartView.touchY0);
      if (dy > dx + 3 && !cfs.on) { chartView.touchMode = 'page'; chartView.draggingPan = false; chartView.hoverX = -1; renderNativeCanvasChart(); }
      else if (dx > 6 || (cfs.on && dy > 6)) { chartView.touchMode = 'pan'; chartView.followAll = false; }
      else return;                              // not sure yet: don't block the page
    }
    if (chartView.touchMode === 'page' && e.touches.length === 1) return;   // the page scrolls
    e.preventDefault();
    if (e.touches.length === 1 && chartView.draggingLevelKey) {
      const pos = getStagePos(e.touches[0].clientX, e.touches[0].clientY);
      moveLevelDrag(pos.y, pos.h);
    } else if (e.touches.length === 1 && chartView.draggingYAxis) {
      const pos = getStagePos(e.touches[0].clientX, e.touches[0].clientY);
      const factor = Math.exp((pos.y - chartView.dragStartY) * 0.006);
      const mid = (chartView.dragStartYMin + chartView.dragStartYMax) / 2;
      const half = ((chartView.dragStartYMax - chartView.dragStartYMin) / 2) * factor;
      chartView.autoY = false;
      chartView.yMin = Math.max(1e-15, mid - half);
      chartView.yMax = mid + half;
      renderNativeCanvasChart();
    } else if (e.touches.length === 1 && chartView.draggingPan) {
      const pos = getStagePos(e.touches[0].clientX, e.touches[0].clientY);
      const plotW = Math.max(120, pos.w - 86);
      const n = activeRenderedBars.length;
      const span = chartView.dragStartEndIdx - chartView.dragStartStartIdx;
      const shift = ((pos.x - chartView.dragStartX) / plotW) * span;
      let nextStart = chartView.dragStartStartIdx - shift;
      let nextEnd = chartView.dragStartEndIdx - shift;
      if (nextStart < -2) { nextEnd += (-2 - nextStart); nextStart = -2; }
      if (nextEnd > n + 8) { nextStart -= (nextEnd - (n + 8)); nextEnd = n + 8; }
      chartView.startIdx = nextStart;
      chartView.endIdx = nextEnd;
      renderNativeCanvasChart();
    } else if (e.touches.length === 2 && chartView.pinchDist > 0) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const n = activeRenderedBars.length;
      const ratio = chartView.pinchDist / Math.max(10, dist);
      chartView.pinchDist = dist;
      const mid = (chartView.startIdx + chartView.endIdx) / 2;
      const half = Math.min((n + 15) / 2, Math.max(6, ((chartView.endIdx - chartView.startIdx) / 2) * ratio));
      chartView.startIdx = Math.max(-2, mid - half);
      chartView.endIdx = Math.min(n + 8, mid + half);
      renderNativeCanvasChart();
    }
  }, { passive: false });

  const touchDone = () => {
    endLevelDrag();
    chartView.draggingPan = false;
    chartView.draggingYAxis = false;
    chartView.pinchDist = 0;
    chartView.hoverX = -1;
    chartView.hoverY = -1;
    renderNativeCanvasChart();
  };
  stage.addEventListener('touchend', touchDone);
  stage.addEventListener('touchcancel', touchDone);

  // A quick tap or click on the chart (not a swipe, and not on a trade line) offers a price alert at that level (PUL-15).
  // Phones send a click after a tap too, so this one path covers both.
  let tapDown = null;
  stage.addEventListener('mousedown', (e) => { const p = getStagePos(e.clientX, e.clientY); tapDown = { x: p.x, y: p.y, at: Date.now(), line: !!findLevelHit(p, false) || !!findLevelHit(p, true) }; });
  stage.addEventListener('click', (e) => {
    const p = getStagePos(e.clientX, e.clientY);
    if (!tapDown || tapDown.line || Math.hypot(p.x - tapDown.x, p.y - tapDown.y) > 6 || Date.now() - tapDown.at > 600) return;
    offerChartAlert(p);
  });
}

// The price at a height on the chart (the same scale the trade lines use), and the alert it would make.
// Price alerts are kept in US dollars, so a level on a pair chart (e.g. PLSX in PLS) is turned into dollars at today's
// PLS price. Pure: tested in test/chart-alert.test.js.
function chartAlertAt(y, view, nowUsd, quoteUsd, inUsd) {
  const topPad = 16, plotH = view.plotH;
  if (!(plotH > 0) || y < topPad || y > topPad + plotH) return null;
  const px = view.yMax - ((y - topPad) / plotH) * (view.yMax - view.yMin);
  const usd = inUsd ? px : px * quoteUsd;
  if (!(px > 0) || !(usd > 0) || !(nowUsd > 0)) return null;
  return { px, usd, dir: usd > nowUsd ? 'above' : 'below' };
}
function offerChartAlert(pos) {
  const plotW = Math.max(120, pos.w - 86);
  if (pos.x > plotW) return;                                         // the price scale on the right zooms instead
  if (!activeRenderedBars.length || !(chartView.yMax > chartView.yMin)) return;   // no candles on screen yet: no price scale to read
  const tLow = state.selectedAddress.toLowerCase(), qLow = state.tradeCurrency.toLowerCase();
  if (tLow === qLow) return;
  const a = chartAlertAt(pos.y, { plotH: chartView.mainPlotH || Math.max(100, pos.h - 40), yMin: chartView.yMin, yMax: chartView.yMax },
    getLivePriceUsd(tLow), getQuoteUsdPrice(qLow), state.chartInUsd);
  if (!a) return;
  const stage = $('native-chart-stage'); if (!stage) return;
  let chip = $('chart-alert-chip');
  if (!chip) {
    chip = document.createElement('div'); chip.id = 'chart-alert-chip'; stage.appendChild(chip);
    ['mousedown', 'touchstart'].forEach(ev => chip.addEventListener(ev, (x) => x.stopPropagation(), { passive: true }));
    chip.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.go && typeof paAdd === 'function') paAdd(chip.__a.t, chip.__a.dir, chip.__a.usd);
      chip.classList.add('hidden');
    });
  }
  chip.__a = { t: tLow, dir: a.dir, usd: a.usd, at: cdKey() };
  const shown = state.chartInUsd ? `$${formatPrice(a.px)}` : `${formatPrice(a.px)} ${getQuoteDisplaySymbol(qLow)}`;
  const usd = state.chartInUsd ? '' : `<small>that is $${formatPrice(a.usd)} today</small>`;   // alerts are kept in dollars: said here, not in a title no phone shows
  chip.innerHTML = `<button data-go="1">${typeof ico === 'function' ? ico('bell') : ''} Alert me ${a.dir} ${shown}${usd}</button><button aria-label="Close">✕</button>`;
  chip.style.top = `${Math.round(pos.y)}px`;
  chip.classList.remove('hidden');
  clearTimeout(chip.__tm); chip.__tm = setTimeout(() => chip.classList.add('hidden'), 5000);
}
