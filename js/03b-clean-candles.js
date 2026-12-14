// =========================================================================
// 3a. CANDLE CLEANING — removes bad prints without touching real moves
//     PulseChain pools are often thin: one odd swap can print a candle at half the price (or double) that
//     snaps straight back. Those fake spikes wreck indicators, trigger fake stop-losses in the backtest and
//     make charts unreadable. Each candle is judged against how much THIS token normally moves around then:
//       1. a close that jumps far away and straight back next candle  -> replaced by the in-between price
//       2. a wick far beyond anything nearby                            -> trimmed to a believable length
//     A real crash or pump that stays put is never changed.
//     Written for speed (it runs on every page of candles): no per-candle arrays, a tiny in-place sort.
// =========================================================================
const despikeBuf = { a: new Float64Array(12), b: new Float64Array(12) };
// median of the first k values in buf (k <= 12): insertion sort in place, no allocation
function despikeMedian(buf, k) {
  for (let i = 1; i < k; i++) { const v = buf[i]; let j = i - 1; while (j >= 0 && buf[j] > v) { buf[j + 1] = buf[j]; j--; } buf[j + 1] = v; }
  return buf[k >> 1];
}
// `from`: only check candles from this index on (earlier ones were already cleaned when they arrived).
function despikeBars(bars, from = 0) {
  const n = bars.length;
  if (n < 7) return bars;
  const rel = new Float64Array(n), close = new Float64Array(n);
  for (let i = 0; i < n; i++) { const b = bars[i]; close[i] = b.close; rel[i] = b.close > 0 ? (b.high - b.low) / b.close : 0; }
  const A = despikeBuf.a, B = despikeBuf.b;
  let out = null;                               // copied only if something needs fixing
  let fixed = 0;
  for (let i = Math.max(0, from); i < n; i++) {
    const lo = i < 6 ? 0 : i - 6, hi = i + 7 > n ? n : i + 7;
    let k = 0;
    for (let j = lo; j < hi; j++) if (j !== i) { A[k] = rel[j]; B[k] = close[j]; k++; }
    const scale = Math.max(despikeMedian(A, k), 0.002);    // typical candle size here
    const ref = despikeMedian(B, k);                        // typical price here
    let b = out ? out[i] : bars[i], changed = false;
    // 1. one-candle spike in the close
    if (i > 0 && i < n - 1) {
      const p = (out ? out[i - 1] : bars[i - 1]).close, nx = bars[i + 1];
      const away = Math.log(b.close / p), back = Math.log(nx.close / b.close);
      const T = Math.max(12 * scale, 0.12);
      if (Math.abs(away) > T && Math.abs(back) > T && Math.sign(away) !== Math.sign(back) && Math.abs(Math.log(nx.close / p)) < T / 2) {
        const c = Math.sqrt(p * nx.close);
        if (!out) out = bars.slice();
        // the next candle usually opens at the same bad price: move its open too, so its wick gets checked
        if (Math.abs(Math.log(nx.open / b.close)) < 0.02) out[i + 1] = { ...nx, open: c };
        b = { ...b, open: p, close: c, high: Math.max(p, c), low: Math.min(p, c) };
        changed = true;
      }
    }
    // 2. wick far longer than anything nearby
    const bodyHi = Math.max(b.open, b.close), bodyLo = Math.min(b.open, b.close);
    const lim = Math.max(10 * scale, 0.08);
    if (b.high > bodyHi * (1 + lim) && b.high > ref * (1 + lim)) { b = changed ? b : { ...b }; b.high = bodyHi * (1 + lim); changed = true; }
    if (b.low < bodyLo / (1 + lim) && b.low < ref / (1 + lim)) { b = changed ? b : { ...b }; b.low = bodyLo / (1 + lim); changed = true; }
    if (changed) { if (!out) out = bars.slice(); out[i] = b; fixed++; }
  }
  const res = out || bars.slice();
  res.repaired = fixed;
  return res;
}
// GeckoTerminal leaves out candles in which nobody traded. Missing candles make "the last 20 candles" mean
// different lengths of time and stretch "close after 96 candles" over days. No trades = the price didn't move,
// so each missing candle is filled with a flat one at the last price, volume 0, marked `filled`.
// Gaps longer than maxFill candles are left alone: those are data outages, not quiet markets.
function fillGaps(bars, step, maxFill = 96) {
  if (!bars || bars.length < 2 || !(step > 0)) return bars;
  let need = false;
  for (let i = 1; i < bars.length; i++) { const d = bars[i].time - bars[i - 1].time; if (d > step && d / step - 1 <= maxFill) { need = true; break; } }
  if (!need) return bars;
  const out = [bars[0]];
  for (let i = 1; i < bars.length; i++) {
    const prev = bars[i - 1], d = bars[i].time - prev.time, miss = Math.round(d / step) - 1;
    if (d > step && miss <= maxFill) {
      const p = prev.close;
      for (let k = 1; k <= miss; k++) out.push({ time: prev.time + k * step, open: p, high: p, low: p, close: p, volume: 0, filled: true });
    }
    out.push(bars[i]);
  }
  if (bars.repaired) out.repaired = bars.repaired;
  return out;
}
if (typeof module !== 'undefined') module.exports = { despikeBars, fillGaps };
