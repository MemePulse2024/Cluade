// Strategy families that HOLD while a condition lasts (rather than taking small fixed profits), each with settings
// the tuner can turn. All decisions use only finished candles: decided at candle i's close, acted on at candle i+1's
// open. Costs on every buy and every sell. Optional ATR trailing stop, checked against each candle's low.
//
//   TREND  hold while a trend measure is up: price vs SMA/EMA, EMA crossover, Supertrend, or Donchian channel
//   DIP    in an uptrend (price above its long average), buy an RSI dip; sell on RSI recovery or when the trend breaks
//   MOM    hold while the return over the last L candles is above a threshold (time-series momentum)
// Every family can add: confirm (k closes in a row before acting), regime (PLS itself in an uptrend), trail (stop).
const sma = (a, n) => { const o = new Float64Array(a.length).fill(NaN); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
const ema = (a, n) => { const o = new Float64Array(a.length), k = 2 / (n + 1); o[0] = a[0]; for (let i = 1; i < a.length; i++) o[i] = a[i] * k + o[i - 1] * (1 - k); return o; };
function rsi(c, p) { const n = c.length, o = new Float64Array(n).fill(50); let g = 0, l = 0; for (let i = 1; i < n; i++) { const d = c[i] - c[i - 1], gg = d > 0 ? d : 0, ll = d < 0 ? -d : 0; if (i <= p) { g += gg / p; l += ll / p; if (i === p) o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } else { g = (g * (p - 1) + gg) / p; l = (l * (p - 1) + ll) / p; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } return o; }
function atr(h, l, c, p = 14) { const n = c.length, o = new Float64Array(n); let a = h[0] - l[0]; for (let i = 0; i < n; i++) { const tr = i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : h[i] - l[i]; a = i < p ? (a * i + tr) / (i + 1) : (a * (p - 1) + tr) / p; o[i] = a; } return o; }
function supertrendDir(h, l, c, p, m) {
  const n = c.length, dir = new Int8Array(n).fill(1), A = atr(h, l, c, p); let up = 0, dn = 0;
  for (let i = 0; i < n; i++) {
    const mid = (h[i] + l[i]) / 2, bu = mid + m * A[i], bd = mid - m * A[i];
    up = i && (bu < up || c[i - 1] > up) ? bu : i ? up : bu;
    dn = i && (bd > dn || c[i - 1] < dn) ? bd : i ? dn : bd;
    dir[i] = i ? (dir[i - 1] === 1 ? (c[i] < dn ? -1 : 1) : (c[i] > up ? 1 : -1)) : 1;
  }
  return dir;
}
const hiN = (h, n) => { const o = new Float64Array(h.length).fill(Infinity); for (let i = n; i < h.length; i++) { let m = -Infinity; for (let j = i - n; j < i; j++) if (h[j] > m) m = h[j]; o[i] = m; } return o; };   // highest high of the n candles BEFORE i
const loN = (l, n) => { const o = new Float64Array(l.length).fill(-Infinity); for (let i = n; i < l.length; i++) { let m = Infinity; for (let j = i - n; j < i; j++) if (l[j] < m) m = l[j]; o[i] = m; } return o; };

// Series view of candles + memoised indicators
function view(bars) {
  const n = bars.length, f = (k) => Float64Array.from(bars, (x) => x[k]);
  const b = { n, t: f("time"), o: f("open"), h: f("high"), l: f("low"), c: f("close") };
  const memo = new Map(), m = (k, fn) => { if (!memo.has(k)) memo.set(k, fn()); return memo.get(k); };
  b.sma = (p) => m("s" + p, () => sma(b.c, p)); b.ema = (p) => m("e" + p, () => ema(b.c, p));
  b.rsi = (p) => m("r" + p, () => rsi(b.c, p)); b.atr = () => m("atr", () => atr(b.h, b.l, b.c));
  b.st = (p, x) => m(`st${p}_${x}`, () => supertrendDir(b.h, b.l, b.c, p, x));
  b.hi = (p) => m("hi" + p, () => hiN(b.h, p)); b.lo = (p) => m("lo" + p, () => loN(b.l, p));
  return b;
}
// PLS's own trend, lined up with a token's candles: 1 when PLS's last finished hourly close (at or before candle i's
// close) is above its EMA of `days` days. Built only from earlier hours.
function regimeFor(b, plsHourly, days, step) {
  const out = new Uint8Array(b.n).fill(1);
  if (!days) return out;
  const pt = plsHourly.t, pc = plsHourly.c, e = ema(pc, days * 24);
  let k = -1;
  for (let i = 0; i < b.n; i++) {
    const closeAt = b.t[i] + step;                       // candle i is finished at this time
    while (k + 1 < pt.length && pt[k + 1] + 3600 <= closeAt) k++;
    out[i] = k >= 0 && pc[k] > e[k] ? 1 : 0;
  }
  return out;
}

// cfg -> want[i] (1 = hold after candle i closes)
function wantOf(b, cfg, reg) {
  const n = b.n, c = b.c, w = new Uint8Array(n);
  let raw;
  if (cfg.fam === "TREND") {
    const k = cfg.kind;
    if (k === "sma" || k === "ema") { const a = k === "sma" ? b.sma(cfg.p) : b.ema(cfg.p); raw = Uint8Array.from(c, (x, i) => (i >= cfg.p && x > a[i] ? 1 : 0)); }
    else if (k === "emax") { const f = b.ema(cfg.f), s = b.ema(cfg.s); raw = Uint8Array.from(c, (_, i) => (i >= cfg.s && f[i] > s[i] ? 1 : 0)); }
    else if (k === "st") { const d = b.st(cfg.p, cfg.m); raw = Uint8Array.from(d, (x, i) => (i > cfg.p && x === 1 ? 1 : 0)); }
    else if (k === "don") {                              // in on a close above the n-candle high, out on a close below the m-candle low
      const H = b.hi(cfg.p), L = b.lo(cfg.q); raw = new Uint8Array(n); let on = 0;
      for (let i = 0; i < n; i++) { if (!on && c[i] > H[i]) on = 1; else if (on && c[i] < L[i]) on = 0; raw[i] = on; }
    }
  } else if (cfg.fam === "DIP") {
    const tr = b.sma(cfg.L), r = b.rsi(cfg.rp); raw = new Uint8Array(n); let on = 0;
    for (let i = 0; i < n; i++) {
      const up = i >= cfg.L && c[i] > tr[i];
      if (!on && up && r[i] < cfg.lo) on = 1;
      else if (on && (r[i] > cfg.hi || (cfg.brk && !up))) on = 0;
      raw[i] = on;
    }
  } else if (cfg.fam === "MOM") {
    raw = Uint8Array.from(c, (x, i) => (i >= cfg.L && x / c[i - cfg.L] - 1 > cfg.th ? 1 : 0));
  }
  // confirm: act only after k candles agree
  const K = cfg.confirm || 1; let held = 0, run = 0, last = -1;
  for (let i = 0; i < n; i++) {
    const r = raw[i] && reg[i] ? 1 : 0;              // regime: only hold while PLS itself is in an uptrend
    run = r === last ? run + 1 : 1; last = r;
    if (r !== held && run >= K) held = r;
    w[i] = held;
  }
  return w;
}

// Simulate holding per `want` on candles [i0, i1): enter at the next open, exit at the next open, or at the trailing
// stop if a candle's low reaches it (at the stop, or the open if it gaps through). The last candle of the window is
// valued at its own close (never a later price). cost = fee + slippage per side.
function simulate(b, want, i0, i1, cost, trail = 0) {
  const A = trail ? b.atr() : null;
  let eq = 1, held = 0, entryEq = 1, stop = 0, hiC = 0, trades = 0, wins = 0, inBars = 0, peak = 1, dd = 0, blocked = false;
  const rets = [];
  const exit = (px, ref) => { eq *= (px / ref) * (1 - cost); trades++; const r = eq / entryEq - 1; rets.push(r); if (r > 0) wins++; held = 0; };
  for (let i = i0; i < i1; i++) {
    const w = i > 0 ? want[i - 1] : 0;
    if (!w) blocked = false;                              // after a stop-out, wait for the signal to reset before buying again
    if (held && !w) { exit(b.o[i], b.o[i]); }
    else if (!held && w && !blocked) { held = 1; eq *= 1 - cost; entryEq = eq; hiC = b.c[i - 1] || b.o[i]; stop = trail ? b.o[i] - trail * A[i - 1] : 0; }
    if (held) {
      inBars++;
      if (trail && b.l[i] <= stop) { const px = Math.min(b.o[i], stop); exit(px, b.o[i]); blocked = true; }
      else {
        const nx = i + 1 < i1 ? b.o[i + 1] : b.c[i];
        eq *= nx / b.o[i];
        if (trail) { if (b.c[i] > hiC) hiC = b.c[i]; stop = Math.max(stop, hiC - trail * A[i]); }
        if (i === i1 - 1) { eq *= 1 - cost; trades++; const r = eq / entryEq - 1; rets.push(r); if (r > 0) wins++; held = 0; }
      }
    }
    if (eq > peak) peak = eq; dd = Math.max(dd, 1 - eq / peak);
  }
  return { ret: eq - 1, trades, wins, dd, exposure: inBars / Math.max(1, i1 - i0), rets };
}

// every setting each family is tried with
function grid() {
  const out = [];
  const add = (cfg) => { for (const confirm of [1, 2, 3]) for (const regime of [0, 7, 30, 100]) for (const trail of [0, 3, 5]) out.push({ ...cfg, confirm, regime, trail }); };
  for (const p of [10, 20, 30, 50, 100, 150, 200]) { add({ fam: "TREND", kind: "sma", p }); add({ fam: "TREND", kind: "ema", p }); }
  for (const [f, s] of [[5, 20], [9, 21], [12, 26], [20, 50], [50, 100], [50, 200]]) add({ fam: "TREND", kind: "emax", f, s });
  for (const [p, m] of [[10, 2], [10, 3], [10, 4], [20, 3], [20, 5]]) add({ fam: "TREND", kind: "st", p, m });
  for (const [p, q] of [[20, 10], [55, 20], [100, 50]]) add({ fam: "TREND", kind: "don", p, q });
  for (const L of [50, 100, 200]) for (const rp of [2, 7, 14]) for (const lo of [10, 20, 30]) for (const hi of [55, 70]) for (const brk of [0, 1]) for (const regime of [0, 30]) for (const trail of [0, 3]) out.push({ fam: "DIP", L, rp, lo, hi, brk, confirm: 1, regime, trail });
  for (const L of [10, 20, 50, 100, 200]) for (const th of [0, 0.05, 0.15]) add({ fam: "MOM", L, th });
  return out.map((c) => ({ ...c, id: idOf(c) }));
}
// round 2: a finer search around what worked in round 1 (slow trend-holding, PLS's own trend as a filter, confirmation)
function gridRefine() {
  const out = [];
  const add = (cfg) => { for (const confirm of [1, 2, 3, 4]) for (const regime of [14, 21, 30, 45, 60]) for (const trail of [0, 5, 8]) out.push({ ...cfg, confirm, regime, trail }); };
  for (const p of [20, 30, 40, 50, 75, 100, 125, 150, 200]) { add({ fam: "TREND", kind: "sma", p }); add({ fam: "TREND", kind: "ema", p }); }
  for (const [p, q] of [[20, 10], [30, 15], [55, 20], [55, 30], [80, 40]]) add({ fam: "TREND", kind: "don", p, q });
  for (const [f, s] of [[9, 21], [12, 26], [20, 50]]) add({ fam: "TREND", kind: "emax", f, s });
  for (const [p, m] of [[10, 3], [20, 3], [20, 5]]) add({ fam: "TREND", kind: "st", p, m });
  for (const L of [10, 20, 50, 100, 200]) for (const th of [0, 0.05, 0.1]) add({ fam: "MOM", L, th });
  return out.map((c) => ({ ...c, id: idOf(c) }));
}
const idOf = (c) => Object.entries(c).filter(([k]) => k !== "id").map(([k, v]) => `${k}=${v}`).join(",");
function describe(c) {
  const parts = [];
  if (c.fam === "TREND") parts.push(c.kind === "sma" ? `hold while price is above its ${c.p}-candle average` : c.kind === "ema" ? `hold while price is above its ${c.p}-candle EMA` : c.kind === "emax" ? `hold while EMA ${c.f} is above EMA ${c.s}` : c.kind === "st" ? `hold while Supertrend (${c.p}, ${c.m}) is up` : `buy a close above the ${c.p}-candle high, sell a close below the ${c.q}-candle low`);
  if (c.fam === "DIP") parts.push(`in an uptrend (above its ${c.L}-candle average), buy when RSI(${c.rp}) < ${c.lo}, sell when it's > ${c.hi}${c.brk ? " or the trend breaks" : ""}`);
  if (c.fam === "MOM") parts.push(`hold while up more than ${c.th * 100}% over the last ${c.L} candles`);
  if (c.confirm > 1) parts.push(`after ${c.confirm} candles in a row agree`);
  if (c.regime) parts.push(`only while PLS is above its ${c.regime}-day average`);
  if (c.trail) parts.push(`stop ${c.trail}× ATR under the highest close`);
  return parts.join(", ");
}
module.exports = { view, regimeFor, wantOf, simulate, grid, gridRefine, describe, idOf, ema };
