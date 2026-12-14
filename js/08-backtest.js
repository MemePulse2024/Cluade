// =========================================================================
// 7. WALK-FORWARD BACKTEST LAB
//    - four genuinely different entry rules (pullback, reclaim, mean-reversion, breakout)
//    - signals use bar i, fills happen at the OPEN of bar i+1 (no look-ahead)
//    - PulseX fee + slippage on every fill, 50% off at TP1 then break-even stop, runner to TP2
//    - ambiguous bars (stop and target both inside one candle) always resolve against us
//    - risk-based sizing (2% of equity at risk, max 50% allocation)
//    - anchored walk-forward: genomes are optimised on the past and judged ONLY on the
//      unseen segment that follows; stitched out-of-sample results are the headline numbers
// =========================================================================
const BT_RULES = {
  PULLBACK: 'EMA Pullback Sniper',
  RECLAIM: 'Trend Momentum Reclaim',
  SNAPBACK: 'Volatility Snapback',
  BREAKOUT: 'Liquidity Breakout',
  MACD: 'MACD Momentum Cross',
  SUPERTREND: 'Supertrend Flip',
  STOCH: 'Stoch RSI Dip Buy',
  SQUEEZE: 'Squeeze Breakout'
};
const BT_RULE_KEYS = Object.keys(BT_RULES);
// the same strategies in everyday words (used in the AI tab)
const PLAIN_RULES = {
  PULLBACK: 'buys the dip in an uptrend', RECLAIM: 'buys when price climbs back above its trend', SNAPBACK: 'buys a sharp oversold drop',
  BREAKOUT: 'buys a breakout to new highs', MACD: 'buys when momentum turns up', SUPERTREND: 'buys when the trend flips up',
  STOCH: 'buys an oversold bounce', SQUEEZE: 'buys when a quiet market breaks out'
};
// R → money: "+0.30R" becomes "+$3.00" for every $10 risked
const per10 = (r) => `${r >= 0 ? '+' : '−'}$${Math.abs(r * 10).toFixed(2)}`;
const BT_SPACE = {
  fast: [5, 6, 7, 8, 9, 10, 12, 14],
  slow: [15, 18, 20, 24, 26, 30, 40, 50],
  pullTol: [0.002, 0.004, 0.006, 0.01, 0.015],
  atrMult: [1, 1.25, 1.5, 2, 2.5],
  tp1R: [0.75, 1, 1.25, 1.5],
  tp2R: [1.5, 2, 2.5, 3],
  maxHold: [12, 24, 48, 96],
  look: [12, 16, 20, 30, 40],
  bbK: [1.8, 2, 2.2, 2.5],
  rsiHi: [55, 60, 65, 70, 75, 80],
  rsiLo: [25, 30, 35, 40],
  rsiMin: [40, 45, 50, 55],
  volMult: [0, 1, 1.3, 1.6],
  trendLen: [0, 0, 100, 200],         // optional long-term trend filter (0 = off; listed twice so "off" stays common)
  adxMin: [0, 0, 20, 25],             // optional: only trade when ADX says there is a real trend
  stLo: [15, 20, 30],                 // Stoch RSI: how oversold the dip must have been
  htf: [0, 0, 1],                     // optional: next timeframe up must be trending up
  regime: [0, 0, 1, 2],               // optional: PLS market filter (1 = PLS above 7d avg, 2 = 7d avg above 30d avg)
  volF: [0, 0, 1.2, 1.5],             // optional: signal candle's volume must beat its average by this much
  breadth: [0, 0, 1],                 // optional: at least half the core tokens trending up (market breadth)
  trail: [0, 0, 1, 1.5],              // exit: after TP1, trail the stop this many R below the high (0 = break-even only)
  srRoom: [0, 0, 1, 1.5],             // optional: need this many R of room before the nearest resistance (swing high) above
  flow: [0, 0, 1, 2],                 // optional: money flow — 1 = buyers in control (CMF > 0), 2 = strong (CMF > 0.1)
  tp1Frac: [0.33, 0.5, 0.5, 0.66]     // exit: how much to sell at TP1
};
const BT_BASE = { fast: 9, slow: 20, pullTol: 0.004, atrMult: 1.75, tp1R: 1, tp2R: 2.5, maxHold: 96, look: 20, bbK: 2, rsiHi: 70, rsiLo: 35, rsiMin: 45, volMult: 0, trendLen: 0, htf: 0, regime: 0, adxMin: 0, stLo: 20, volF: 0, breadth: 0, trail: 0, tp1Frac: 0.5, srRoom: 0, flow: 0 };
const BT_DEFAULTS = {
  PULLBACK: { ...BT_BASE, rule: 'PULLBACK' },
  RECLAIM: { ...BT_BASE, rule: 'RECLAIM', slow: 26, tp2R: 3, rsiMin: 50 },
  SNAPBACK: { ...BT_BASE, rule: 'SNAPBACK', atrMult: 2, tp1R: 1, tp2R: 2, maxHold: 48, bbK: 2.2, rsiLo: 30 },
  BREAKOUT: { ...BT_BASE, rule: 'BREAKOUT', atrMult: 2, tp1R: 1.25, tp2R: 3, volMult: 1.3, rsiHi: 80 },
  MACD: { ...BT_BASE, rule: 'MACD', slow: 26, atrMult: 1.5, tp1R: 1, tp2R: 2.5, rsiHi: 70 },
  SUPERTREND: { ...BT_BASE, rule: 'SUPERTREND', atrMult: 2, tp1R: 1.25, tp2R: 3, rsiHi: 75 },
  STOCH: { ...BT_BASE, rule: 'STOCH', atrMult: 1.5, tp1R: 1, tp2R: 2, stLo: 20 },
  SQUEEZE: { ...BT_BASE, rule: 'SQUEEZE', atrMult: 1.5, tp1R: 1, tp2R: 3, look: 30, bbK: 2, rsiHi: 80, trail: 1 }
};
const BT_EMBARGO = 24;   // candles left out between each learning period and the test that follows (no leakage)
const BT_COSTS = {
  realistic: { fee: 0.0029, slip: 0.003, label: 'PulseX 0.29% fee + 0.3% slippage' },
  optimistic: { fee: 0.0029, slip: 0.001, label: 'PulseX 0.29% fee + 0.1% slippage' },
  harsh: { fee: 0.0029, slip: 0.01, label: 'PulseX 0.29% fee + 1% slippage (thin pools)' }
};
const BT_CFG = { startEquity: 10000, riskPct: 0.02, maxAlloc: 0.5, cooldown: 2 };
const BT_MAX_BARS = 60000;
const BT_WARMUP = 100;

let btRunId = 0;
let btLastYield = 0;
let btView = { key: null, start: 0, end: 1, drag: null };

function btRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function btHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
async function btMaybeYield(alive) {
  if (alive && !alive()) throw new Error('bt-cancelled');
  const now = performance.now();
  if (now - btLastYield > 25) {
    btLastYield = performance.now();
    await new Promise(r => setTimeout(r, 0));
    if (alive && !alive()) throw new Error('bt-cancelled');
  }
}

// ---------- indicators (computed once per series, shared by every candidate) ----------
// ---------- shared indicator maths (used by the chart AND the trading engine, so both always agree) ----------
function seriesEma(arr, p) {
  const n = arr.length, out = new Float64Array(n), k = 2 / (p + 1);
  if (!n) return out;
  out[0] = arr[0];
  for (let i = 1; i < n; i++) out[i] = arr[i] * k + out[i - 1] * (1 - k);
  return out;
}
function seriesMacd(c, fast = 12, slow = 26, sig = 9) {
  const ef = seriesEma(c, fast), es = seriesEma(c, slow);
  const n = c.length, line = new Float64Array(n);
  for (let i = 0; i < n; i++) line[i] = ef[i] - es[i];
  const signal = seriesEma(line, sig);
  const hist = new Float64Array(n);
  for (let i = 0; i < n; i++) hist[i] = line[i] - signal[i];
  return { line, signal, hist };
}
function seriesRsi(c, p = 14) {
  const n = c.length, out = new Float64Array(n).fill(50);
  let g = 0, l = 0;
  for (let i = 1; i < n; i++) {
    const ch = c[i] - c[i - 1], up = ch > 0 ? ch : 0, dn = ch < 0 ? -ch : 0;
    if (i <= p) { g += up / p; l += dn / p; if (i === p) out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
    else { g = (g * (p - 1) + up) / p; l = (l * (p - 1) + dn) / p; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
  }
  return out;
}
function seriesAtr(h, l, c, p = 14) {
  const n = c.length, out = new Float64Array(n);
  let a = n ? h[0] - l[0] : 0;
  for (let i = 0; i < n; i++) {
    const tr = i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : h[i] - l[i];
    a = i < p ? (a * i + tr) / (i + 1) : (a * (p - 1) + tr) / p;
    out[i] = a;
  }
  return out;
}
// Supertrend (ATR 10, x3): dir 1 = uptrend, -1 = downtrend; line = the trailing stop it draws
function seriesSupertrend(h, l, c, p = 10, mult = 3) {
  const n = c.length, atr = seriesAtr(h, l, c, p);
  const line = new Float64Array(n), dir = new Int8Array(n);
  let up = 0, dn = 0, d = 1;
  for (let i = 0; i < n; i++) {
    const mid = (h[i] + l[i]) / 2;
    let bu = mid - mult * atr[i], bd = mid + mult * atr[i];
    if (i > 0) {
      if (c[i - 1] > up) bu = Math.max(bu, up);
      if (c[i - 1] < dn) bd = Math.min(bd, dn);
      if (d === 1 && c[i] < bu) d = -1; else if (d === -1 && c[i] > bd) d = 1;
    }
    up = bu; dn = bd;
    dir[i] = d; line[i] = d === 1 ? up : dn;
  }
  return { line, dir };
}
// Stochastic RSI (14,14,3,3): K and D from 0 to 100
function seriesStochRsi(c, p = 14, kS = 3, dS = 3) {
  const r = seriesRsi(c, p), n = c.length, raw = new Float64Array(n).fill(50);
  for (let i = p; i < n; i++) {
    let mn = Infinity, mx = -Infinity;
    for (let j = i - p + 1; j <= i; j++) { if (r[j] < mn) mn = r[j]; if (r[j] > mx) mx = r[j]; }
    raw[i] = mx > mn ? ((r[i] - mn) / (mx - mn)) * 100 : 50;
  }
  const sma = (a, w) => { const o = new Float64Array(n); let s = 0; for (let i = 0; i < n; i++) { s += a[i]; if (i >= w) s -= a[i - w]; o[i] = s / Math.min(i + 1, w); } return o; };
  const k = sma(raw, kS);
  return { k, d: sma(k, dS) };
}
// ADX (14): trend strength, regardless of direction (above ~20-25 = a real trend)
function seriesAdx(h, l, c, p = 14) {
  const n = c.length, out = new Float64Array(n);
  let tr = 0, pdm = 0, ndm = 0, adx = 0;
  for (let i = 1; i < n; i++) {
    const upM = h[i] - h[i - 1], dnM = l[i - 1] - l[i];
    const t = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    tr = tr - tr / p + t;
    pdm = pdm - pdm / p + (upM > dnM && upM > 0 ? upM : 0);
    ndm = ndm - ndm / p + (dnM > upM && dnM > 0 ? dnM : 0);
    const pdi = tr > 0 ? (100 * pdm) / tr : 0, ndi = tr > 0 ? (100 * ndm) / tr : 0;
    const dx = pdi + ndi > 0 ? (100 * Math.abs(pdi - ndi)) / (pdi + ndi) : 0;
    adx = i < 2 * p ? (adx * (i - 1) + dx) / i : (adx * (p - 1) + dx) / p;
    out[i] = adx;
  }
  return out;
}

const indMemo = new Map();
function btBuildIndicators(bars, tf) {
  const n0 = bars.length;
  if (n0 > 0 && n0 <= 6000) {
    const lb = bars[n0 - 1];
    const key = `${tf}|${n0}|${bars[0].time}|${lb.time}|${lb.open}|${lb.high}|${lb.low}|${lb.close}|${typeof wplsHourlyVer === 'undefined' ? 0 : wplsHourlyVer}|${typeof breadthVer === 'undefined' ? 0 : breadthVer}`;
    const hit = indMemo.get(key);
    if (hit) { indMemo.delete(key); indMemo.set(key, hit); return hit; }
    const ind = btBuildIndicatorsRaw(bars, tf);
    indMemo.set(key, ind);
    if (indMemo.size > 40) indMemo.delete(indMemo.keys().next().value);
    return ind;
  }
  return btBuildIndicatorsRaw(bars, tf);
}
function btBuildIndicatorsRaw(bars, tf) {
  const n = bars.length;
  const t = new Float64Array(n), o = new Float64Array(n), h = new Float64Array(n), l = new Float64Array(n), c = new Float64Array(n), v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const b = bars[i];
    t[i] = b.time; o[i] = b.open; h[i] = b.high; l[i] = b.low; c[i] = b.close; v[i] = b.volume || 0;
  }
  // Candles older than ~6 months come from hourly prices and have NO wicks. Testing stops on wickless candles
  // undercounts stop-outs (too optimistic, stops tuned too tight). Give those candles the typical wick size
  // measured on this token's real candles, so the backtest sees realistic highs and lows.
  {
    const up = [], dn = [];
    const wickless = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const bodyHi = Math.max(o[i], c[i]), bodyLo = Math.min(o[i], c[i]);
      if (v[i] === 0 && o[i] === c[i]) continue;          // a filled no-trade candle: no trades, so no wicks either
      if (h[i] <= bodyHi * (1 + 1e-12) && l[i] >= bodyLo * (1 - 1e-12)) { wickless[i] = 1; continue; }
      up.push((h[i] - bodyHi) / c[i]); dn.push((bodyLo - l[i]) / c[i]);
    }
    const med = (a) => { if (!a.length) return 0; const x = Float64Array.from(a).sort(); return x[Math.floor(x.length / 2)]; };
    const traded = n - Array.prototype.filter.call(v, (x, i) => x === 0 && o[i] === c[i]).length;
    const realShare = up.length / Math.max(1, traded);
    const uw = up.length >= 200 ? med(up) : 0.004, dw = dn.length >= 200 ? med(dn) : 0.004;
    if (realShare < 0.97) {
      for (let i = 0; i < n; i++) if (wickless[i]) { h[i] = Math.max(o[i], c[i]) * (1 + uw); l[i] = Math.min(o[i], c[i]) * (1 - dw); }
    }
  }
  const memo = new Map();
  const ema = (p) => {
    const key = 'e' + p;
    let a = memo.get(key);
    if (!a) {
      a = new Float64Array(n);
      const k = 2 / (p + 1);
      a[0] = c[0];
      for (let i = 1; i < n; i++) a[i] = c[i] * k + a[i - 1] * (1 - k);
      memo.set(key, a);
    }
    return a;
  };
  const atr = new Float64Array(n);
  let a14 = h[0] - l[0];
  for (let i = 1; i < n; i++) {
    const tr = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    a14 = i < 14 ? (a14 * i + tr) / (i + 1) : (a14 * 13 + tr) / 14;
    atr[i] = a14;
  }
  atr[0] = atr[1] || (h[0] - l[0]);
  const rsi = new Float64Array(n).fill(50);
  let avgG = 0, avgL = 0;
  for (let i = 1; i < n; i++) {
    const ch = c[i] - c[i - 1];
    const g = ch > 0 ? ch : 0;
    const ls = ch < 0 ? -ch : 0;
    if (i <= 14) {
      avgG += g / 14; avgL += ls / 14;
      if (i === 14) rsi[i] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
    } else {
      avgG = (avgG * 13 + g) / 14; avgL = (avgL * 13 + ls) / 14;
      rsi[i] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
    }
  }
  // Bollinger(20) mid & std on scaled closes (avoids precision loss at 1e-5 prices)
  const bbMid = new Float64Array(n), bbStd = new Float64Array(n);
  const scale = c[0] || 1;
  let s1 = 0, s2 = 0;
  for (let i = 0; i < n; i++) {
    const x = c[i] / scale;
    s1 += x; s2 += x * x;
    if (i >= 20) { const y = c[i - 20] / scale; s1 -= y; s2 -= y * y; }
    const cnt = Math.min(i + 1, 20);
    const mean = s1 / cnt;
    const variance = Math.max(0, s2 / cnt - mean * mean);
    bbMid[i] = mean * scale;
    bbStd[i] = Math.sqrt(variance) * scale;
  }
  const volSma = new Float64Array(n);
  let vs = 0;
  for (let i = 0; i < n; i++) {
    vs += v[i];
    if (i >= 20) vs -= v[i - 20];
    volSma[i] = vs / Math.min(i + 1, 20);
  }
  const hh = (N) => {
    const key = 'h' + N;
    let a = memo.get(key);
    if (!a) {
      a = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        let m = 0;
        const s = Math.max(0, i - N);
        for (let j = s; j < i; j++) if (h[j] > m) m = h[j];
        a[i] = m || h[i];
      }
      memo.set(key, a);
    }
    return a;
  };
  const step = getTimeframeSeconds(tf);
  // Higher-timeframe trend (4x this timeframe; 1D uses weekly): for each candle, was the LAST COMPLETED
  // higher-timeframe candle closed above its EMA20? Only finished candles are used, so no peeking ahead.
  const htfUp = () => {
    let a = memo.get('htf');
    if (a) return a;
    const hStep = tf === '1D' ? 7 * 86400 : step * 4;
    const bucketOf = new Int32Array(n);
    const hc = [];
    let lastB = null;
    for (let i = 0; i < n; i++) {
      const b = Math.floor(t[i] / hStep);
      if (b !== lastB) { hc.push(c[i]); lastB = b; } else hc[hc.length - 1] = c[i];
      bucketOf[i] = hc.length - 1;
    }
    const he = new Float64Array(hc.length);
    const k = 2 / 21;
    for (let j = 0; j < hc.length; j++) he[j] = j ? hc[j] * k + he[j - 1] * (1 - k) : hc[j];
    a = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const j = bucketOf[i] - 1; a[i] = j >= 1 && hc[j] > he[j] ? 1 : 0; }
    memo.set('htf', a);
    return a;
  };
  // Market regime from the PLS price itself (hourly, from launch). mode 1: PLS above its 7-day average;
  // mode 2: 7-day average above the 30-day average. Uses only hours that had finished.
  const regime = (mode) => {
    const key = 'rg' + mode;
    let a = memo.get(key);
    if (a) return a;
    a = new Uint8Array(n).fill(1);
    const rg = getMarketRegime();
    if (rg) {
      let k = 0;
      for (let i = 0; i < n; i++) {
        const tc = t[i] + step - 3600;
        while (k + 1 < rg.t.length && rg.t[k + 1] <= tc) k++;
        if (rg.t[k] > tc) continue;
        a[i] = mode === 1 ? rg.up1[k] : rg.up2[k];
      }
    }
    memo.set(key, a);
    return a;
  };
  const lazy = (key, fn) => () => { let x = memo.get(key); if (!x) { x = fn(); memo.set(key, x); } return x; };
  const macd = lazy('macd', () => seriesMacd(c));
  const st = lazy('st', () => seriesSupertrend(h, l, c));
  const stoch = lazy('stoch', () => seriesStochRsi(c));
  const adx = lazy('adx', () => seriesAdx(h, l, c));
  // Bollinger bandwidth's lowest value over the last `look` candles (volatility squeeze)
  const bwLow = (look) => {
    const key = 'bw' + look;
    let a = memo.get(key);
    if (a) return a;
    a = new Float64Array(n);
    const bw = new Float64Array(n);
    for (let i = 0; i < n; i++) bw[i] = bbMid[i] > 0 ? bbStd[i] / bbMid[i] : 0;
    for (let i = 0; i < n; i++) { let m = Infinity; for (let j = Math.max(0, i - look + 1); j <= i; j++) if (bw[j] < m) m = bw[j]; a[i] = m; }
    memo.set(key, a);
    return a;
  };
  // Market breadth: share of core tokens above their 50 EMA (hourly), 1 when at least half are
  const breadth = () => {
    let a = memo.get('breadth');
    if (a) return a;
    a = new Uint8Array(n).fill(1);
    const bd = getBreadth();
    if (bd) {
      let k = 0;
      for (let i = 0; i < n; i++) {
        const tc = t[i] + step - 3600;
        while (k + 1 < bd.t.length && bd.t[k + 1] <= tc) k++;
        if (bd.t[k] > tc) continue;
        a[i] = bd.up[k];
      }
    }
    memo.set('breadth', a);
    return a;
  };
  // distance from the close up to the nearest swing high (confirmed 3 candles later) within the last 300 candles
  const resRoom = () => {
    let a = memo.get('res');
    if (a) return a;
    a = new Float64Array(n).fill(Infinity);
    const K = 3, piv = [];
    for (let i = 0; i < n; i++) {
      const j = i - K;
      if (j >= K) { let ok = true; for (let q = 1; q <= K; q++) if (h[j - q] >= h[j] || h[j + q] > h[j]) { ok = false; break; } if (ok) piv.push(j); }
      while (piv.length && piv[0] < i - 300) piv.shift();
      let best = Infinity;
      for (let k = piv.length - 1; k >= 0; k--) { const pv = h[piv[k]]; if (pv > c[i] && pv - c[i] < best) best = pv - c[i]; }
      a[i] = best;
    }
    memo.set('res', a);
    return a;
  };
  // Chaikin money flow (20): volume-weighted buying vs selling pressure, -1..1
  const cmf = () => {
    let a = memo.get('cmf');
    if (a) return a;
    a = new Float64Array(n);
    const P = 20, mfv = new Float64Array(n);
    for (let i = 0; i < n; i++) { const rg = h[i] - l[i]; mfv[i] = rg > 0 ? v[i] * ((c[i] - l[i]) - (h[i] - c[i])) / rg : 0; }
    let sm = 0, sv = 0;
    for (let i = 0; i < n; i++) {
      sm += mfv[i]; sv += v[i];
      if (i >= P) { sm -= mfv[i - P]; sv -= v[i - P]; }
      a[i] = sv > 0 ? sm / sv : 0;
    }
    memo.set('cmf', a);
    return a;
  };
  return { n, t, o, h, l, c, v, ema, atr, rsi, bbMid, bbStd, volSma, hh, htfUp, regime, macd, st, stoch, adx, bwLow, breadth, resRoom, cmf, step, tf, barsPerYear: (365 * 86400) / step };
}

// Market breadth series (built on the page from every core token's hourly candles, passed to the worker).
let breadthCache = null;
function getBreadth() {
  const rows = breadthRows;
  if (!rows || rows.length < 500) return null;
  if (breadthCache && breadthCache.ver === breadthVer) return breadthCache;
  const n = rows.length, t = new Float64Array(n), up = new Uint8Array(n);
  for (let i = 0; i < n; i++) { t[i] = rows[i].t; up[i] = rows[i].b >= 0.5 ? 1 : 0; }
  breadthCache = { ver: breadthVer, t, up, now: rows[n - 1].b };
  return breadthCache;
}
// PLS market regime series, rebuilt whenever new PLS hourly prices arrive.
let regimeCache = null;
function getMarketRegime() {
  const rows = wplsHourlyRows;
  if (!rows || rows.length < 800) return null;
  if (regimeCache && regimeCache.ver === wplsHourlyVer) return regimeCache;
  const n = rows.length;
  const t = new Float64Array(n), up1 = new Uint8Array(n), up2 = new Uint8Array(n);
  let e7 = rows[0].px, e30 = rows[0].px;
  const k7 = 2 / 169, k30 = 2 / 721;
  for (let i = 0; i < n; i++) {
    const px = rows[i].px;
    e7 = px * k7 + e7 * (1 - k7); e30 = px * k30 + e30 * (1 - k30);
    t[i] = rows[i].t; up1[i] = px > e7 ? 1 : 0; up2[i] = e7 > e30 ? 1 : 0;
  }
  regimeCache = { ver: wplsHourlyVer, t, up1, up2, now1: up1[n - 1], now2: up2[n - 1] };
  return regimeCache;
}

// ONE place that decides stop and targets, used by the backtest, the learner, paper trades and live
// recommendations alike. Volatility (ATR) sets the size, but never beyond what is sensible for the timeframe.
// Longest a trade is held, in candles: 15m 1 day · 1h 4 days · 4h 8 days · 1D 3 weeks
const HOLD_CAP = { '15m': 96, '1h': 96, '4h': 48, '1D': 21 };
function holdBars(g, tf) { return Math.min(g.maxHold, HOLD_CAP[tf] || 96); }
const TF_CAPS = { '15m': { risk: 0.03, tp: 0.06 }, '1h': { risk: 0.04, tp: 0.10 }, '4h': { risk: 0.06, tp: 0.15 }, '1D': { risk: 0.08, tp: 0.20 } };
function tradeLevels(entry, atrAbs, tp1R, tp2R, tf) {
  const cap = TF_CAPS[tf] || TF_CAPS['1h'];
  let R = atrAbs;
  if (!(R >= entry * 0.006)) R = entry * 0.006;
  if (R > entry * cap.risk) R = entry * cap.risk;
  const tp2 = entry + Math.min(tp2R * R, entry * cap.tp);
  let tp1 = entry + Math.min(tp1R * R, entry * cap.tp * 0.6);
  if (tp1 >= tp2) tp1 = entry + (tp2 - entry) * 0.5;
  return { R, sl: entry - R, tp1, tp2 };
}

function btMakeSignal(ind, g) {
  let sig = btMakeBaseSignal(ind, g);
  if (g.trendLen > 0) { const et = ind.ema(g.trendLen), c = ind.c, s0 = sig; sig = (i) => c[i] > et[i] && s0(i); }   // long-term trend
  if (g.htf > 0) { const hu = ind.htfUp(), s1 = sig; sig = (i) => hu[i] === 1 && s1(i); }                            // next timeframe up
  if (g.regime > 0) { const rg = ind.regime(g.regime), s2 = sig; sig = (i) => rg[i] === 1 && s2(i); }                // PLS market
  if (g.adxMin > 0) { const ax = ind.adx(), s3 = sig; sig = (i) => ax[i] >= g.adxMin && s3(i); }                      // trend strength
  if (g.volF > 0) { const vs = ind.volSma, v = ind.v, s4 = sig; sig = (i) => v[i] > g.volF * vs[i - 1] && s4(i); }       // volume confirms
  if (g.breadth > 0) { const bd = ind.breadth(), s5 = sig; sig = (i) => bd[i] === 1 && s5(i); }                         // market breadth
  if (g.srRoom > 0) { const rr = ind.resRoom(), at = ind.atr, c = ind.c, s6 = sig; sig = (i) => rr[i] >= g.srRoom * tradeLevels(c[i], g.atrMult * at[i], 1, 2, ind.tf).R && s6(i); }   // room before resistance
  if (g.flow > 0) { const cf = ind.cmf(), s7 = sig, th = g.flow >= 2 ? 0.1 : 0; sig = (i) => cf[i] > th && s7(i); }   // money flowing in
  return sig;
}
function btMakeBaseSignal(ind, g) {
  const { c, o, l, v, rsi } = ind;
  const ef = ind.ema(g.fast), es = ind.ema(g.slow);
  switch (g.rule) {
    case 'PULLBACK':
      return (i) => ef[i] > es[i] && es[i] > es[i - 3] && l[i] <= ef[i] * (1 + g.pullTol) && c[i] > ef[i] && c[i] > o[i] && rsi[i] < g.rsiHi;
    case 'RECLAIM':
      return (i) => ef[i] > es[i] && c[i - 1] < ef[i - 1] && c[i] > ef[i] && c[i] > o[i] && rsi[i] > g.rsiMin;
    case 'SNAPBACK': {
      const mid = ind.bbMid, sd = ind.bbStd, hi = ind.h;
      return (i) => c[i] < mid[i] - g.bbK * sd[i] && rsi[i] < g.rsiLo && (c[i] - l[i]) > 0.5 * (hi[i] - l[i]);
    }
    case 'BREAKOUT': {
      const hh = ind.hh(g.look), vs = ind.volSma;
      return (i) => c[i] > hh[i] && ef[i] > es[i] && rsi[i] < g.rsiHi && (g.volMult <= 0 || v[i] > g.volMult * vs[i - 1]);
    }
    case 'MACD': {                                     // MACD line crosses up through its signal line, above the slow EMA
      const m = ind.macd();
      return (i) => m.line[i - 1] <= m.signal[i - 1] && m.line[i] > m.signal[i] && c[i] > es[i] && rsi[i] < g.rsiHi;
    }
    case 'SUPERTREND': {                               // Supertrend flips from down to up
      const st = ind.st();
      return (i) => st.dir[i] === 1 && st.dir[i - 1] === -1 && rsi[i] < g.rsiHi && (g.volMult <= 0 || v[i] > g.volMult * ind.volSma[i - 1]);
    }
    case 'STOCH': {                                    // oversold Stoch RSI turns back up, inside an uptrend
      const sr = ind.stoch();
      return (i) => sr.k[i - 1] < sr.d[i - 1] && sr.k[i] > sr.d[i] && Math.min(sr.k[i - 1], sr.d[i - 1]) < g.stLo && ef[i] > es[i];
    }
    case 'SQUEEZE': {                                  // volatility squeeze, then a close above the upper band, in an uptrend
      const mid = ind.bbMid, sd = ind.bbStd, bl = ind.bwLow(g.look);
      return (i) => mid[i - 1] > 0 && sd[i - 1] / mid[i - 1] <= bl[i - 1] * 1.1 && c[i] > mid[i] + g.bbK * sd[i] && ef[i] > es[i] && rsi[i] < g.rsiHi;
    }
    default:
      return () => false;
  }
}

// ---------- simulation ----------
function btSimulate(ind, g, costs, cfg, i0, i1, detail) {
  const { o, h, l, c, t, atr } = ind;
  const sig = btMakeSignal(ind, g);
  const fee = costs.fee, slip = costs.slip;
  let equity = cfg.startEquity;
  let peak = equity, maxDd = 0;
  let pos = null;
  let cooldownUntil = i0 - 1;
  let nTr = 0, wins = 0, grossWin = 0, grossLoss = 0, sumR = 0, sumR2 = 0, barsHeld = 0, inPosBars = 0;
  let retN = 0, retSum = 0, retSq = 0, prevMtm = equity;
  const trades = detail ? [] : null;
  const curve = detail ? new Float32Array(i1 - i0) : null;

  const sell = (px, part) => {
    const fill = px * (1 - slip);
    const pieceNotional = pos.notional * part;
    const ratio = fill / pos.entry;
    const pnl = pieceNotional * (ratio - 1) - pieceNotional * ratio * fee;
    equity += pnl; pos.pnl += pnl; pos.frac -= part; pos.lastFill = fill;
  };

  for (let i = i0; i < i1; i++) {
    // entry: signal on the previous (closed) bar, fill at this bar's open
    if (!pos && i - 1 >= cooldownUntil && i > 0 && sig(i - 1)) {
      const entry = o[i] * (1 + slip);
      const lvl = tradeLevels(entry, g.atrMult * atr[i - 1], g.tp1R, g.tp2R, ind.tf);
      const R = lvl.R;
      const riskFrac = R / entry;
      const notional = Math.min(cfg.maxAlloc * equity, (cfg.riskPct * equity) / riskFrac);
      const entryFee = notional * fee;
      equity -= entryFee;
      pos = { i, entry, sl: lvl.sl, tp1: lvl.tp1, tp2: lvl.tp2, R, notional, frac: 1, tp1Hit: false, tp1Bar: -1, pnl: -entryFee, lastFill: entry, hi: entry };
    }

    if (pos) {
      inPosBars++;
      let reason = '';
      const stopWhy = pos.tp1Hit && pos.sl > pos.entry * 1.0001 ? 'TRAIL' : pos.tp1Hit && pos.sl >= pos.entry ? 'BE' : 'SL';
      if (o[i] <= pos.sl) { sell(o[i], pos.frac); reason = stopWhy; }
      else if (l[i] <= pos.sl) { sell(pos.sl, pos.frac); reason = stopWhy; }
      else {
        if (!pos.tp1Hit && h[i] >= pos.tp1) {
          sell(Math.max(pos.tp1, o[i]), g.tp1Frac || 0.5);
          pos.tp1Hit = true; pos.tp1Bar = i; pos.sl = pos.entry;
          // the same candle also dipped back to the entry: we can't know which came first, so assume the worst
          // (price fell after target 1 and took out the break-even stop)
          if (l[i] <= pos.sl && pos.frac > 1e-9) { sell(pos.sl, pos.frac); reason = 'BE'; }
        }
        if (pos.tp1Hit && pos.tp1Bar < i && h[i] >= pos.tp2) { sell(Math.max(pos.tp2, o[i]), pos.frac); reason = 'TP2'; }
      }
      // trailing stop: after TP1 the stop follows the highest high (applies from the next candle)
      if (pos.frac > 1e-9) {
        if (h[i] > pos.hi) pos.hi = h[i];
        if (pos.tp1Hit && g.trail > 0) { const ts = pos.hi - g.trail * pos.R; if (ts > pos.sl) pos.sl = ts; }
      }
      if (pos.frac > 1e-9) {
        if (i - pos.i >= holdBars(g, ind.tf)) { sell(c[i], pos.frac); reason = 'TIME'; }
        else if (i === i1 - 1) { sell(c[i], pos.frac); reason = 'OPEN'; }
      }
      if (pos.frac <= 1e-9) {
        const risk$ = pos.notional * pos.R / pos.entry;
        const r = pos.pnl / risk$;
        nTr++;
        if (pos.pnl > 0) { wins++; grossWin += pos.pnl; } else grossLoss += -pos.pnl;
        sumR += r; sumR2 += r * r; barsHeld += i - pos.i + 1;
        if (trades) {
          trades.push({
            entryIdx: pos.i, exitIdx: i, entryTime: t[pos.i], exitTime: t[i],
            entryPrice: pos.entry, exitPrice: pos.lastFill, retPct: (pos.pnl / pos.notional) * 100,
            r, pnl: pos.pnl, reason, tp1: pos.tp1Hit, bars: i - pos.i + 1
          });
        }
        pos = null;
        cooldownUntil = i + cfg.cooldown;
      }
    }

    let mtm = equity;
    if (pos) mtm += pos.notional * pos.frac * (c[i] / pos.entry - 1);
    if (mtm > peak) peak = mtm;
    const dd = ((peak - mtm) / peak) * 100;
    if (dd > maxDd) maxDd = dd;
    const rr = mtm / prevMtm - 1;
    retSum += rr; retSq += rr * rr; retN++; prevMtm = mtm;
    if (curve) curve[i - i0] = mtm;
  }

  const expR = nTr ? sumR / nTr : 0;
  const stdR = nTr > 1 ? Math.sqrt(Math.max(0, sumR2 / nTr - expR * expR)) : 0;
  const meanBar = retN ? retSum / retN : 0;
  const sdBar = retN > 1 ? Math.sqrt(Math.max(0, retSq / retN - meanBar * meanBar)) : 0;
  return {
    trades: nTr, wins,
    winRate: nTr ? (wins / nTr) * 100 : 0,
    pf: grossLoss > 0 ? Math.min(99, grossWin / grossLoss) : (grossWin > 0 ? 99 : 0),
    netRet: (equity / cfg.startEquity - 1) * 100,
    maxDd, expR, stdR,
    sqn: stdR > 0 ? (expR / stdR) * Math.sqrt(Math.min(nTr, 100)) : 0,
    sharpe: sdBar > 0 ? (meanBar / sdBar) * Math.sqrt(ind.barsPerYear) : 0,
    exposure: (inPosBars / Math.max(1, i1 - i0)) * 100,
    avgBars: nTr ? barsHeld / nTr : 0,
    equity, grossWin, grossLoss,
    buyHold: (c[i1 - 1] / c[Math.max(0, i0 - 1)] - 1) * 100,
    tradeList: trades, curve
  };
}

function btFitness(m, minTrades) {
  if (m.trades < minTrades) return -10 + m.trades / minTrades;
  const sqn = (m.expR / Math.max(0.25, m.stdR)) * Math.sqrt(Math.min(m.trades, 120));
  if (sqn <= 0) return sqn;
  return sqn / (1 + m.maxDd / 35);
}

// ---------- genetic search ----------
const btPick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
function btNormalize(g) {
  if (!getMarketRegime()) g.regime = 0;          // never learn a market filter without the PLS history behind it
  if (!getBreadth()) g.breadth = 0;              // ... or a breadth filter without every token's history
  if (g.fast >= g.slow) g.slow = BT_SPACE.slow.find(s => s > g.fast) || 50;
  if (g.tp1R >= g.tp2R) g.tp2R = BT_SPACE.tp2R.find(x => x > g.tp1R * 1.4) || 5;
  return g;
}
function btRandomGenome(rng, rule) {
  const g = { rule: rule || btPick(rng, BT_RULE_KEYS) };
  for (const k of Object.keys(BT_SPACE)) g[k] = btPick(rng, BT_SPACE[k]);
  return btNormalize(g);
}
function btMutate(rng, g) {
  const c = { ...g };
  const keys = Object.keys(BT_SPACE);
  let changed = false;
  for (const k of keys) {
    if (rng() < 0.22) {
      const arr = BT_SPACE[k];
      const idx = arr.indexOf(c[k]);
      if (rng() < 0.65 && idx >= 0) c[k] = arr[Math.max(0, Math.min(arr.length - 1, idx + (rng() < 0.5 ? -1 : 1)))];
      else c[k] = btPick(rng, arr);
      changed = true;
    }
  }
  if (rng() < 0.12) { c.rule = btPick(rng, BT_RULE_KEYS); changed = true; }
  if (!changed) { const k = btPick(rng, keys); c[k] = btPick(rng, BT_SPACE[k]); }
  return btNormalize(c);
}
function btCrossover(rng, a, b) {
  const c = {};
  for (const k of ['rule', ...Object.keys(BT_SPACE)]) c[k] = rng() < 0.5 ? a[k] : b[k];
  return btNormalize(c);
}
function btValidGenome(g) {
  if (g && BT_RULES[g.rule]) for (const k of Object.keys(BT_BASE)) if (!Number.isFinite(g[k])) g[k] = BT_BASE[k];   // upgrade older saved genomes
  return !!g && BT_RULES[g.rule] && Object.keys(BT_SPACE).every(k => Number.isFinite(g[k]));
}

// adj: per-rule score adjustment learned from the strategy's own live (paper) trades on this pair
// order-independent genome key, so the same settings are never evaluated (or kept as an elite) twice
const BT_SPACE_KEYS = Object.keys(BT_SPACE);
function btKey(g) { let s = g.rule; for (const k of BT_SPACE_KEYS) s += '|' + g[k]; return s; }
async function btOptimize(ind, i0, i1, costs, cfg, rng, seeds, gens, alive, adj = null) {
  const minTrades = Math.max(8, Math.min(25, Math.floor((i1 - i0) / 400)));
  const POP = 40;
  const cache = new Map();
  const evalG = (g) => {
    const key = btKey(g);
    let rec = cache.get(key);
    if (!rec) {
      const m = btSimulate(ind, g, costs, cfg, i0, i1, false);
      rec = { g, m, f: btFitness(m, minTrades) + ((adj && adj[g.rule]) || 0) };
      cache.set(key, rec);
    }
    return rec;
  };
  let pop = [];
  let seen = new Set();
  const push = (g) => {
    const gg = btNormalize({ ...g });
    const k = btKey(gg);
    if (seen.has(k)) return;
    seen.add(k); pop.push(gg);
  };
  for (const s of seeds) if (btValidGenome(s)) push(s);
  for (const r of BT_RULE_KEYS) push(BT_DEFAULTS[r]);
  let guard = 0;
  while (pop.length < POP && guard++ < 1000) push(btRandomGenome(rng));

  let ranked = [];
  for (let gen = 0; gen <= gens; gen++) {
    for (const g of pop) { evalG(g); await btMaybeYield(alive); }
    ranked = [...cache.values()].sort((a, b) => b.f - a.f);
    if (gen === gens) break;
    const elites = ranked.slice(0, 8);
    pop = []; seen = new Set();
    for (const e of elites) push(e.g);
    guard = 0;
    while (pop.length < POP && guard++ < 600) {
      const r = rng();
      if (r < 0.15) push(btRandomGenome(rng));
      else if (r < 0.5) push(btCrossover(rng, btPick(rng, elites).g, btPick(rng, elites).g));
      else push(btMutate(rng, btPick(rng, elites).g));
    }
  }
  return { top: ranked.slice(0, 5), minTrades };
}

// ---------- per-pair walk-forward analysis ----------
function btStitch(foldRuns, cfg) {
  let scale = 1;
  const curve = [], curveIdx = [];   // curveIdx[k] = bar index of curve[k] (the embargo gaps are skipped)
  let grossWin = 0, grossLoss = 0, nTr = 0, wins = 0, sumR = 0, sumR2 = 0, posFolds = 0, exposure = 0, barsHeld = 0, inBars = 0;
  const allTrades = [];
  for (let f = 0; f < foldRuns.length; f++) {
    const m = foldRuns[f].test;
    const s = scale;
    for (let k = 0; k < m.curve.length; k++) { curve.push((m.curve[k] / cfg.startEquity) * s * 100); curveIdx.push(foldRuns[f].trainEnd + k); }
    grossWin += m.grossWin * s; grossLoss += m.grossLoss * s;
    nTr += m.trades; wins += m.wins;
    sumR += m.expR * m.trades; sumR2 += (m.stdR * m.stdR + m.expR * m.expR) * m.trades;
    barsHeld += m.avgBars * m.trades;
    inBars += (m.exposure / 100) * m.curve.length;
    if (m.netRet > 0) posFolds++;
    for (const tr of m.tradeList) allTrades.push({ ...tr, fold: f + 1 });
    scale = s * (m.equity / cfg.startEquity);
  }
  let peak = -Infinity, maxDd = 0;
  let rs = 0, rq = 0, rn = 0;
  for (let k = 0; k < curve.length; k++) {
    if (curve[k] > peak) peak = curve[k];
    const dd = ((peak - curve[k]) / peak) * 100;
    if (dd > maxDd) maxDd = dd;
    if (k > 0) { const r = curve[k] / curve[k - 1] - 1; rs += r; rq += r * r; rn++; }
  }
  const expR = nTr ? sumR / nTr : 0;
  const stdR = nTr > 1 ? Math.sqrt(Math.max(0, sumR2 / nTr - expR * expR)) : 0;
  return {
    trades: nTr, wins,
    winRate: nTr ? (wins / nTr) * 100 : 0,
    pf: grossLoss > 0 ? Math.min(99, grossWin / grossLoss) : (grossWin > 0 ? 99 : 0),
    netRet: (scale - 1) * 100,
    maxDd, expR, stdR, posFolds, folds: foldRuns.length,
    exposure: curve.length ? (inBars / curve.length) * 100 : 0,
    avgBars: nTr ? barsHeld / nTr : 0,
    rn, rs, rq,
    curve: Float32Array.from(curve),
    curveIdx: Int32Array.from(curveIdx),
    tradeList: allTrades
  };
}

// ---------- how sure can we be? statistics on the out-of-sample trades ----------
function normCdf(x) {                                    // Abramowitz-Stegun erf approximation
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}
// Chance an average this good is NOT luck, for a small number of trades: Student's t (Hill's approximation),
// instead of the normal curve, which overstates confidence when there are only 15-30 trades.
function tConfidence(t, df) {
  if (!(df >= 1) || !isFinite(t)) return t > 0 ? 1 : 0.5;
  const z = t * (1 - 1 / (4 * df)) / Math.sqrt(1 + (t * t) / (2 * df));
  return normCdf(z);
}
function btTradeStats(rs, seed) {
  const n = rs.length;
  if (!n) return { n: 0, mean: 0, sd: 0, t: 0, pEdge: 0.5, ddR95: 0, streak95: 0 };
  const mean = rs.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(rs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  const t = sd > 0 ? mean / (sd / Math.sqrt(n)) : 0;
  // Monte Carlo: reshuffle the trade order 1,000 times -> how deep could the drawdown / losing streak get?
  const rng = btRng(seed || 12345);
  const dds = [], streaks = [];
  const arr = rs.slice();
  for (let k = 0; k < 1000; k++) {
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const x = arr[i]; arr[i] = arr[j]; arr[j] = x; }
    let eq = 0, peak = 0, dd = 0, run = 0, maxRun = 0;
    for (const r of arr) { eq += r; if (eq > peak) peak = eq; if (peak - eq > dd) dd = peak - eq; run = r < 0 ? run + 1 : 0; if (run > maxRun) maxRun = run; }
    dds.push(dd); streaks.push(maxRun);
  }
  dds.sort((a, b) => a - b); streaks.sort((a, b) => a - b);
  return { n, mean, sd, t, pEdge: tConfidence(t, n - 1), ddR95: dds[949], streak95: streaks[949] };
}

function btVerdict(oos, full, bh, st) {
  if (oos.trades < 8) return 'LOW SAMPLE';
  if (oos.netRet <= 0 || oos.pf < 1) return 'FAILS OOS';
  const consistent = oos.folds ? oos.posFolds / oos.folds >= 0.6 : true;
  const degraded = full.pf > 0 && oos.pf < 0.5 * full.pf;
  // ROBUST also needs the same statistical evidence the live engine demands (enough trades, unlikely to be
  // luck, survives nearby settings) — otherwise a lucky 8-trade streak could be labelled robust.
  // 0.97: the lab tests ~6 pairs at once, so each needs ~97% confidence for the set to stay ~80% sure overall
  const evidence = !st || (st.n >= 15 && st.pEdge >= 0.97 && (st.stability || 0) >= 0.5);
  if (oos.pf >= 1.25 && oos.expR >= 0.1 && oos.maxDd < 40 && consistent && !degraded && evidence) return 'ROBUST';
  return 'MARGINAL';
}

async function btAnalysePair(bars, meta, lab, costs, cfg, alive, progress) {
  const n = bars.length;
  const ind = btBuildIndicators(bars, meta.tf);
  const usable = n - BT_WARMUP;
  const K = usable >= 3000 ? 4 : 3;
  const trainFrac = 0.4;
  const testSeg = Math.floor((usable * (1 - trainFrac)) / K);
  const ep = meta.epoch ?? lab.epoch;               // each re-training is a new generation for this pair
  const baseSeed = btHash(meta.key) + ep * 7919;
  const gens = Math.min(10, 3 + ep) + (meta.deep ? 6 : 0);   // "Evolve" button: a deeper search (still judged only on unseen data)
  const adj = meta.adj || null;
  const prior = lab.genomesByPair[meta.key];
  const hall = (lab.hallByPair[meta.key] || []).filter(btValidGenome);
  const seedList = [prior, ...hall].filter(btValidGenome);

  const foldRuns = [];
  let carry = null;
  for (let f = 0; f < K; f++) {
    progress(`${meta.symbol} · walk-forward fold ${f + 1}/${K}`, f / (K + 1));
    const trainEnd = BT_WARMUP + Math.floor(usable * trainFrac) + f * testSeg;
    const testEnd = f === K - 1 ? n : trainEnd + testSeg;
    const rng = btRng(baseSeed + f * 131);
    // NO look-ahead: folds are seeded only with the previous fold's champion (learned on earlier candles).
    // Saved champions/hall-of-fame were chosen on the FULL history (incl. these test periods), and the
    // live paper-trade adjustment comes from recent candles, so both are used only for the final champion.
    const { top } = await btOptimize(ind, BT_WARMUP, trainEnd, costs, cfg, rng, carry ? [carry] : [], gens, alive, null);
    const champ = top[0].g;
    carry = champ;
    const testStart = Math.min(testEnd - 30, trainEnd + BT_EMBARGO);      // gap between learning and testing
    const test = btSimulate(ind, champ, costs, cfg, testStart, testEnd, true);
    foldRuns.push({ genome: champ, train: top[0].m, test, trainEnd: testStart, testEnd });
  }

  progress(`${meta.symbol} · final champion on full history`, K / (K + 1));
  const rngF = btRng(baseSeed + 99991);
  const { top: finalTop } = await btOptimize(ind, BT_WARMUP, n, costs, cfg, rngF, [carry, ...seedList], gens + 1, alive, adj);
  const champion = finalTop[0].g;
  const full = btSimulate(ind, champion, costs, cfg, BT_WARMUP, n, true);

  const oos = btStitch(foldRuns, cfg);
  const oosStart = foldRuns[0].trainEnd;
  oos.buyHold = (ind.c[n - 1] / ind.c[oosStart - 1] - 1) * 100;
  const meanB = oos.rn ? oos.rs / oos.rn : 0;
  const sdB = oos.rn > 1 ? Math.sqrt(Math.max(0, oos.rq / oos.rn - meanB * meanB)) : 0;
  oos.sharpe = sdB > 0 ? (meanB / sdB) * Math.sqrt(ind.barsPerYear) : 0;
  oos.sqn = oos.stdR > 0 ? (oos.expR / oos.stdR) * Math.sqrt(Math.min(oos.trades, 100)) : 0;

  const oosStats = btTradeStats(oos.tradeList.map(t => t.r), baseSeed);
  // How did the winning setup do when PLS was rising vs falling? (unseen-data trades only)
  let regimeSplit = null;
  const rgm = getMarketRegime();
  if (rgm) {
    const up = [], dn = [];
    for (const tr of oos.tradeList) {
      const tc = tr.entryTime - 3600;
      let lo = 0, hi = rgm.t.length - 1;
      if (rgm.t[0] > tc) continue;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (rgm.t[mid] <= tc) lo = mid; else hi = mid - 1; }
      (rgm.up1[lo] ? up : dn).push(tr.r);
    }
    const sm = (a) => ({ n: a.length, r: a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0 });
    regimeSplit = { up: sm(up), down: sm(dn) };
  }
  // Stability: nudge each setting one step either way. A real edge survives small changes; a fluke doesn't.
  // Measured out-of-sample: each fold's champion is nudged and re-run on THAT fold's unseen test period,
  // and the results for the same nudge are pooled across folds. (The final champion has learned from every
  // candle, so testing its neighbours on any part of the history would be in-sample.)
  const nbAgg = new Map();
  for (const fr of foldRuns) {
    const fc = fr.genome;
    const fcKey = JSON.stringify(btNormalize({ ...fc }));
    for (const k of Object.keys(BT_SPACE)) {
      const arr = BT_SPACE[k];
      const idx = arr.indexOf(fc[k]);
      if (idx < 0) continue;
      for (const d of [-1, 1]) {
        const v = arr[idx + d];
        if (v === undefined || v === fc[k]) continue;
        const g2 = btNormalize({ ...fc, [k]: v });
        if (JSON.stringify(g2) === fcKey) continue;
        const m = btSimulate(ind, g2, costs, cfg, fr.trainEnd, fr.testEnd, false);
        const nk = `${k}${d}`;
        const a = nbAgg.get(nk) || { n: 0, sumR: 0, gw: 0, gl: 0 };
        a.n += m.trades; a.sumR += m.expR * m.trades; a.gw += m.grossWin; a.gl += m.grossLoss;
        nbAgg.set(nk, a);
      }
      await btMaybeYield(alive);
    }
  }
  let nb = 0, nbOk = 0;
  for (const a of nbAgg.values()) { nb++; if (a.n >= 5 && a.sumR > 0 && a.gw > a.gl) nbOk++; }
  oosStats.stability = nb ? nbOk / nb : 0;
  oosStats.stabilityN = nb;
  // Portability: does the same setup also work on the other core tokens? Real edges usually travel; flukes don't.
  let port = null;
  if (meta.peers && meta.peers.length) {
    const res = [];
    for (const pe of meta.peers) {
      if (!pe.bars || pe.bars.length < 400) continue;
      const ind2 = btBuildIndicators(pe.bars, meta.tf);
      const m2 = btSimulate(ind2, champion, costs, cfg, BT_WARMUP, pe.bars.length, false);
      res.push({ sym: pe.sym, trades: m2.trades, expR: m2.expR });
      await btMaybeYield(alive);
    }
    const valid = res.filter(r => r.trades >= 5);
    port = { n: valid.length, ok: valid.filter(r => r.expR > 0).length, avgR: valid.length ? valid.reduce((a, r) => a + r.expR, 0) / valid.length : 0, list: res };
  }
  const sigFn = btMakeSignal(ind, champion);
  const nowSec = Math.floor(Date.now() / 1000);
  const lastClosed = bars[n - 1].time + ind.step > nowSec ? n - 2 : n - 1;
  const signalNow = lastClosed >= BT_WARMUP ? !!sigFn(lastClosed) : false;

  return {
    pairKey: meta.key, symbol: meta.symbol, targetAddr: meta.tLow, quoteAddr: meta.qLow, tf: meta.tf,
    genome: champion, hall: finalTop.map(r => r.g),
    bars, barCount: n, from: bars[0].time, to: bars[n - 1].time,
    folds: foldRuns.map((fr, idx) => ({
      idx: idx + 1, genome: fr.genome, trainEnd: fr.trainEnd, testEnd: fr.testEnd,
      fromTime: bars[fr.trainEnd].time, toTime: bars[Math.min(n - 1, fr.testEnd - 1)].time,
      test: { trades: fr.test.trades, netRet: fr.test.netRet, pf: fr.test.pf, maxDd: fr.test.maxDd, winRate: fr.test.winRate },
      trainFit: fr.train.trades
    })),
    full: { ...full, curve: null, tradeList: null },
    trades: full.tradeList,
    oos: { ...oos, tradeList: null, curve: null, curveIdx: null },
    oosTrades: oos.tradeList,                     // the real out-of-sample trades (each fold's champion on its unseen period)
    oosCurve: oos.curve, oosCurveIdx: oos.curveIdx, oosStartIdx: oosStart,
    verdict: btVerdict(oos, full, oos.buyHold, oosStats),
    oosStats, costs, port, regimeSplit,
    signalNow,
    // legacy-shaped aliases so older helpers keep working
    totalTrades: oos.trades, winRate: oos.winRate, profitFactor: oos.pf, netReturnPct: oos.netRet, maxDdPct: oos.maxDd
  };
}
