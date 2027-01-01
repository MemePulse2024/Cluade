// =========================================================================
// 6b. BACKTEST MACHINE: a proper candle-by-candle replay.
//   • The chart is replayed one candle at a time; candles after "now" are hidden.
//   • At each candle's CLOSE the strategy decides, using only candles already shown (nothing from the future).
//   • Its order fills at the NEXT candle's OPEN, with fees + slippage taken off (like a real swap).
//   • Stop-loss / take-profit are checked inside each later candle (if both could have been hit in the same
//     candle we assume the stop came first: the cautious answer).
//   • Or trade it yourself: press Buy / Sell while it plays, without knowing what comes next.
// The engine below is pure (no page state) and tested in test/backtest-machine.test.js, including a check that
// changing future candles never changes a decision made before them.
// =========================================================================
const RP_START = 1000;     // pretend dollars

// ---- indicators: each value at candle i uses candles 0..i only ----
function rpSma(c, n) { const o = new Array(c.length).fill(NaN); let s = 0; for (let i = 0; i < c.length; i++) { s += c[i]; if (i >= n) s -= c[i - n]; if (i >= n - 1) o[i] = s / n; } return o; }
function rpEma(c, n) { const o = new Array(c.length).fill(NaN), k = 2 / (n + 1); let e = NaN; for (let i = 0; i < c.length; i++) { e = i === 0 ? c[0] : c[i] * k + e * (1 - k); if (i >= n - 1) o[i] = e; } return o; }
function rpRsi(c, n = 14) {
  const o = new Array(c.length).fill(NaN); let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up / n; l += dn / n; if (i === n) o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
    else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
  }
  return o;
}
function rpSupertrend(h, l, c, p = 10, mult = 3) {
  const n = c.length, line = new Array(n).fill(NaN), dir = new Array(n).fill(0);
  let atr = 0, up = 0, dn = 0, d = 1;
  for (let i = 0; i < n; i++) {
    const tr = i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : h[i] - l[i];
    atr = i < p ? (atr * i + tr) / (i + 1) : (atr * (p - 1) + tr) / p;
    const mid = (h[i] + l[i]) / 2; let bu = mid - mult * atr, bd = mid + mult * atr;
    if (i > 0) { if (c[i - 1] > up) bu = Math.max(bu, up); if (c[i - 1] < dn) bd = Math.min(bd, dn); if (d === 1 && c[i] < bu) d = -1; else if (d === -1 && c[i] > bd) d = 1; }
    up = bu; dn = bd;
    if (i >= p) { dir[i] = d; line[i] = d === 1 ? up : dn; }
  }
  return { line, dir };
}

// ---- strategies: plain rules, settings fixed BEFORE the replay starts ----
const RP_STRATS = {
  shield: {
    name: 'Trend Shield (price vs its average)', params: { n: 50 },
    help: 'Hold while the candle closes ABOVE its {n}-candle average; sell when it closes below. Garage369\'s Trend Shield uses this rule on daily dollar candles, with a 20 to 150 day average picked per token.',
    tested: ['part', 'Without the PLS filter, price-vs-average made money on few charts in the Strategy Lab; adding the PLS filter (see "Slow trend + PLS filter") roughly doubled that. Costs eat it on 15m and 1h candles.'],
    prep: (b, p) => ({ ma: rpSma(b.c, p.n) }), warm: (p) => p.n,
    lines: (x, p) => [{ v: x.ma, col: '#facc15', label: `Average (${p.n})` }],
    decide: (x, i, inPos, b) => (!inPos && b.c[i] > x.ma[i] ? ['buy', `closed above its average (${rpFmt(x.ma[i])})`] : inPos && b.c[i] < x.ma[i] ? ['sell', `closed below its average (${rpFmt(x.ma[i])})`] : null),
  },
  ema: {
    name: 'EMA crossover (fast vs slow)', params: { fast: 9, slow: 21 },
    help: 'Buy when the fast {fast} EMA crosses above the slow {slow} EMA; sell when it crosses back below.',
    tested: ['part', 'Part of the tested trend family on slow candles (with the PLS filter). On its own and on fast candles, crossovers mostly lost to costs in the Strategy Lab.'],
    prep: (b, p) => ({ f: rpEma(b.c, p.fast), s: rpEma(b.c, p.slow) }), warm: (p) => Math.max(p.fast, p.slow) + 1,
    lines: (x, p) => [{ v: x.f, col: '#19e6ff', label: `EMA ${p.fast}` }, { v: x.s, col: '#f472b6', label: `EMA ${p.slow}` }],
    decide: (x, i, inPos) => {
      const up = x.f[i] > x.s[i], was = x.f[i - 1] > x.s[i - 1];
      return !inPos && up && !was ? ['buy', 'fast EMA crossed above slow EMA'] : inPos && !up && was ? ['sell', 'fast EMA crossed below slow EMA'] : null;
    },
  },
  rsi: {
    name: 'RSI dip-buy (oversold / overbought)', params: { low: 30, high: 70 },
    help: 'Buy when RSI(14) drops below {low} (sold off hard); sell when it rises above {high} (overheated).',
    tested: ['weak', 'Dip-buying was weak everywhere in the Strategy Lab, even inside an uptrend.'],
    prep: (b) => ({ r: rpRsi(b.c, 14) }), warm: () => 15,
    lines: () => [],
    decide: (x, i, inPos, b, p) => (!inPos && x.r[i] < p.low ? ['buy', `RSI ${x.r[i].toFixed(0)} is under ${p.low}`] : inPos && x.r[i] > p.high ? ['sell', `RSI ${x.r[i].toFixed(0)} is over ${p.high}`] : null),
  },
  supertrend: {
    name: 'Supertrend (ATR 10 × 3)', params: {},
    help: 'Buy when Supertrend flips to an uptrend; sell when it flips down.',
    tested: ['part', 'Part of the tested trend family on slow candles (with the PLS filter). On its own and on fast candles it mostly lost to costs.'],
    prep: (b) => rpSupertrend(b.h, b.l, b.c), warm: () => 11,
    lines: (x) => [{ v: x.line, col: '#a78bfa', label: 'Supertrend' }],
    decide: (x, i, inPos) => (!inPos && x.dir[i] === 1 && x.dir[i - 1] === -1 ? ['buy', 'Supertrend turned up'] : inPos && x.dir[i] === -1 && x.dir[i - 1] === 1 ? ['sell', 'Supertrend turned down'] : null),
  },
  // The Strategy Lab's slow trend family (research/TUNING.md, js/13c-trend-score.js): hold while a trend lasts AND
  // PLS itself is above its average. Signals come from the token's DOLLAR chart, as tested (in PLS mode too).
  tscore: {
    name: 'Trend Score (split across 2,640 slow trend settings)', split: true, tfs: ['1D'], params: {},
    help: 'Splits your money evenly across 2,640 versions of one idea: hold the token only while its price is trending up and PLS is too. Each version measures the trend a little differently. The more of them agree, the more of your money is in the token. Daily candles only, as tested.',
    tested: ['cut', 'Held up in the Strategy Lab on data no tuning had seen (the last 25% of each chart, in dollars): made money on 8 of 11 charts, median +4.5% while holding lost 38%, and beat random timing. It mostly avoided losses in a falling market; in PLS terms it did not beat holding HEX, INC or eHEX.', 'Our most tested: mostly cut losses, not proven to win'],
    prep: (b, p, C, was) => rpTrendSteps(b, null, C, was), warm: () => 30, lines: () => [], decide: () => null,
  },
  trend: {
    name: 'Slow trend + PLS filter (one setting)', split: true, params: { p: 50, confirm: 1, regime: 30, trail: 0 },
    help: 'Hold while the close is above its {p}-candle average, confirmed by {confirm} candle(s), and only while PLS is above its {regime}-day average (0 = no PLS filter). Trailing stop: {trail} × ATR below the highest close (0 = none). One setting from the family the Trend Score splits across.',
    tested: ['part', 'From the family that held up (daily and 4h candles, with the PLS filter). But one hand-picked setting did NOT beat random timing on unseen data in the Strategy Lab: the split across all of them (Trend Score) did. On 15m and 1h candles costs ate every trend setting.'],
    prep: (b, p, C, was) => rpTrendSteps(b, [{ fam: 'TREND', kind: 'sma', p: p.p, confirm: p.confirm, regime: p.regime, trail: p.trail }], C, was),
    warm: (p) => Math.min(p.p, 30), lines: (x, p) => (x.ma ? [{ v: x.ma, col: '#facc15', label: `Average (${p.p})` }] : []), decide: () => null,
  },
  // Strategy Lab 2's one new strategy that held up (research/lab2/): always hold HEX, in whichever form is cheap against
  // the other. Two assets, so it has its own step (rpPairStep) and its own prep (rpPairPrep, the Lab's exact code).
  pair: {
    name: 'HEX ⇄ eHEX switching (always hold HEX, the cheaper form)', pair: true, tfs: ['1D'], only: { syms: ['HEX', 'EHEX'], unit: 'pls' }, params: {},
    help: 'Always holds HEX, in whichever form is cheap against the other: PulseChain HEX or eHEX (HEX bridged from Ethereum). It watches the gap between their prices (in PLS) against its own recent range. When HEX gets unusually dear compared with eHEX it swaps into eHEX, and back when HEX gets unusually cheap. How far back it looks (20, 40 or 80 days) and how wide counts as unusual (1, 1.5 or 2 standard deviations) is re-picked every 91 days using only earlier days, exactly as tested. Each switch is two real swaps (sell into PLS, buy the other), priced through both pools. Daily candles, in PLS, HEX or eHEX only.',
    tested: ['held', 'Held up in Strategy Lab 2 (plan written before any results): from Nov 2023 it ended with 4.4× the HEX of just holding at test costs, beat 98% of time-shifted copies and beat holding HEX in every year. With real pool slippage it depends on size: 4.9× at 1M PLS, 4.2× at 10M, 1.7× at 100M, and it LOST at 1B PLS (the eHEX pool is thin). Only 21 switches in 3 years, and nothing forces the gap to keep behaving: it can stop working.'],
    prep: (b, p, C) => rpPairPrep(b, C), warm: () => 30, lines: (x) => x.lines, decide: () => null,
  },
  manual: { name: 'You trade (manual replay)', params: {}, help: 'Press Buy or Sell while it plays. You only see candles up to "now", just like live.', tested: ['none', 'Your own decisions: nothing to test in advance.'], prep: () => ({}), warm: () => 1, lines: () => [], decide: () => null },
};
// The trend family's settings, worked out on the token's dollar candles (C.ext.usdBars, or the candles themselves)
// with PLS's hourly dollar closes for the PLS filter (C.ext.plsHourly), lined up with the candles traded.
// Uses exactly the Strategy Lab's code (js/13c-trend-score.js = research/lib/families.js).
// tsView(bars) filled by hand: the same numbers, without the half second its own way of reading 126,000 candles takes on a phone (js/13c is shared
// with the server, so it stays as it is). Everything else in the view reads these lists when asked.
function rpTrendView(v, bars) {
  const n = v.n = bars.length;
  for (const [k, name] of [['t', 'time'], ['o', 'open'], ['h', 'high'], ['l', 'low'], ['c', 'close']]) { const a = v[k] = new Float64Array(n); for (let i = 0; i < n; i++) a[i] = bars[i][name]; }
  return v;
}
// was: what this worked out before for the same candles with other numbers, so the parts that don't depend on them aren't done again.
const rpTrendPrep = (b, grid, C) => rpWhole(rpTrendSteps(b, grid, C));
function* rpTrendSteps(b, grid, C, was) {
  const T = typeof tsGrid === 'function' ? { tsGrid, tsView, tsWant, tsRegime } : require('./13c-trend-score.js');
  const ext = (C && C.ext) || {};
  const ubars = was ? was.ubars : ext.usdBars || b.t.map((t, i) => ({ time: t, open: b.o[i], high: b.h[i], low: b.l[i], close: b.c[i] }));
  const v = was ? was.v : rpTrendView(T.tsView([]), ubars), step = (C && C.tfSec) || (b.t.length > 1 ? b.t[1] - b.t[0] : 86400);
  yield;
  const G = grid || T.tsGrid(), reg = was ? was.reg : {};
  const R = (d) => (reg[d] = reg[d] || (d && !ext.plsHourly ? new Uint8Array(v.n).fill(1) : T.tsRegime(v, ext.plsHourly, d, step)));
  const wants = []; for (const cfg of G) { const r = R(cfg.regime); if (G.length === 1) yield; wants.push(T.tsWant(v, cfg, r)); if (G.length === 1 || wants.length % 16 === 0) yield; }
  let ix = was && was.ix;                                       // the dollar candle at the same time
  if (!ix) { ix = new Int32Array(b.t.length); for (let i = 0, k = 0; i < ix.length; i++) { while (k + 1 < v.n && v.t[k + 1] <= b.t[i]) k++; ix[i] = v.t[k] === b.t[i] ? k : -1; } }   // both lists run oldest first
  const A = G.some((g) => g.trail) ? v.atr() : null;
  const out = { grid: G, wants, ix, v, A, ubars, reg, noPls: !ext.plsHourly };
  if (G.length === 1 && G[0].kind === 'sma' && ub(ubars, b)) { const m = v.sma(G[0].p); out.ma = Float64Array.from(ix, (k) => (k >= 0 ? m[k] : NaN)); }   // drawn in dollar mode only (it's a dollar average)
  return out;
}
const ub = (ubars, b) => ubars.length === b.t.length && ubars[0] && ubars[0].close === b.c[0];   // same candles (dollar mode): the average can be drawn
// One candle of a split strategy: K small accounts, each following one setting exactly like the Strategy Lab
// (buy / sell at the open after its signal, trailing stop inside the candle, wait for the signal to reset after a
// stop). Their swaps at the same open are added up: with real costs only the NET amount is swapped (you'd never
// buy and sell the same token at the same moment), the cost shared by the accounts that traded. With a flat cost
// every account pays it on its own trade: exactly the Strategy Lab's sums.
function rpSplitStep(s, i) {
  const X = s.ind, K = X.grid.length, sb = s.sub, b = s.b, v = X.v, u = X.ix[i], up = i > 0 ? X.ix[i - 1] : -1;
  if (u < 0) return;
  const flat = !s.cfg.market, c = s.cfg.cost, o = b.o[i];
  const buyers = [], sellers = [];
  for (let k = 0; k < K; k++) {
    const w = up >= 0 ? X.wants[k][up] : 0;
    if (!w) sb.blocked[k] = 0;
    if (sb.held[k] && !w) sellers.push(k);
    else if (!sb.held[k] && w && !sb.blocked[k]) buyers.push(k);
  }
  const flows = { buy: 0, sell: 0, qtyIn: 0, qtyOut: 0, fee: 0, slip: 0, stops: 0 };
  // Keep the opening rebalance and a later trailing stop separate in the receipts.
  // The accounts below still use the Strategy Lab's original allocation and rounding.
  let opening, stop;
  if (buyers.length || sellers.length) {
    let valB = 0, valS = 0, quote;
    for (const k of buyers) valB += sb.cash[k];
    for (const k of sellers) valS += sb.qty[k] * o;
    let keepB = 1 - c, keepS = 1 - c;
    if (flat) { flows.fee = (valB + valS) * c; }
    else {
      const net = valB - valS, q = net >= 0 ? rpSwap(s, 'buy', net, b.t[i]) : rpSwap(s, 'sell', -net / o, b.t[i]), loss = Math.abs(net) * (1 - q.m);
      keepB = keepS = valB + valS > 0 ? 1 - loss / (valB + valS) : 1;
      flows.fee = Math.abs(net) * q.feeFrac; flows.slip = Math.abs(net) * q.slipFrac; quote = q;
    }
    if (sellers.length) flows.px = o;
    for (const k of sellers) { const got = sb.qty[k] * o * keepS; flows.sell += got; flows.qtyOut += sb.qty[k]; sb.cash[k] += got; sb.qty[k] = 0; sb.held[k] = 0; }
    for (const k of buyers) {
      const q = sb.cash[k] * keepB / o; flows.buy += sb.cash[k]; flows.qtyIn += q; sb.qty[k] += q; sb.cash[k] = 0; sb.held[k] = 1;
      const tr = X.grid[k].trail; sb.hiC[k] = up >= 0 ? v.c[up] : v.o[u]; sb.stop[k] = tr ? v.o[u] - tr * X.A[up] : 0;
    }
    // The pool only sees the difference. Use the change in actual cash and tokens
    // after the settings have shared the cost, never one side of the internal transfers.
    const paid = flows.buy - flows.sell, added = flows.qtyIn - flows.qtyOut;
    if (quote && valB !== valS) {
      opening = { buy: Math.max(0, paid), sell: Math.max(0, -paid), qtyIn: Math.max(0, added), qtyOut: Math.max(0, -added),
        fee: flows.fee, slip: flows.slip, px: o, quote, netted: !!(buyers.length && sellers.length) };
    } else if (flat) opening = { ...flows, px: o };
  }
  if (s.track) { let c0 = 0, q0 = 0; for (let k = 0; k < K; k++) { c0 += sb.cash[k]; q0 += sb.qty[k]; } s.track[i] = q0 * o / Math.max(1e-300, c0 + q0 * o); }   // share held from this open, for the luck check
  // trailing stops inside this candle (checked on the dollar chart the signals come from)
  const stopped = [];
  for (let k = 0; k < K; k++) {
    const tr = X.grid[k].trail; if (!sb.held[k] || !tr) continue;
    if (v.l[u] <= sb.stop[k]) stopped.push(k);
    else { if (v.c[u] > sb.hiC[k]) sb.hiC[k] = v.c[u]; sb.stop[k] = Math.max(sb.stop[k], sb.hiC[k] - tr * X.A[u]); }
  }
  if (stopped.length) {
    let qT = 0, vT = 0; const worth = stopped.map((k) => {
      const m = Math.min(v.o[u], sb.stop[k]), px = o * m / v.o[u], at = rpStopFill(s, px, i), w = at === px ? sb.qty[k] * o * m / v.o[u] : sb.qty[k] * at;   // px: the dollar stop, in the unit you trade in
      qT += sb.qty[k]; vT += w; return w;
    });
    const q = flat ? null : rpSwap(s, 'sell', qT, b.t[i]), keep = flat ? 1 - c : q.m;
    const alreadySold = flows.sell;
    stopped.forEach((k, j) => { const got = worth[j] * keep; flows.sell += got; flows.qtyOut += sb.qty[k]; sb.cash[k] += got; sb.qty[k] = 0; sb.held[k] = 0; sb.blocked[k] = 1; });
    stop = { buy: 0, sell: flows.sell - alreadySold, qtyIn: 0, qtyOut: qT, px: vT / qT,
      fee: flat ? vT * c : vT * q.feeFrac, slip: flat ? 0 : vT * q.slipFrac, quote: q };
    flows.fee += stop.fee; flows.slip += stop.slip; flows.stops = stopped.length; flows.px = stop.px;
  }
  if (!flows.buy && !flows.sell) return;
  // add up the accounts: your cash, your tokens, and the "trade" (from holding none to holding none again)
  let cash = 0, qty = 0, nHeld = 0; for (let k = 0; k < K; k++) { cash += sb.cash[k]; qty += sb.qty[k]; nHeld += sb.held[k]; }
  const before = s.cash + (s.pos ? s.pos.qty * o : 0);
  s.fees += flows.fee; s.slip += flows.slip;
  if (!s.ep && flows.buy) s.ep = { i, entry: o, spent: 0, got: 0, fees: 0, slip: 0, val0: before, maxQty: 0, why: K === 1 ? (s.params.regime ? 'the trend turned up with the PLS filter on' : 'the trend turned up') : `${buyers.length.toLocaleString('en-GB')} of ${K.toLocaleString('en-GB')} versions turned on` };
  const ep = s.ep;
  const openedQty = qty + (stop?.qtyOut || 0);
  if (ep) { ep.spent += flows.buy; ep.got += flows.sell; ep.fees += flows.fee; ep.slip += flows.slip; ep.maxQty = Math.max(ep.maxQty, openedQty); }
  const share = qty * o / Math.max(1e-300, cash + qty * o);
  const why = K === 1 ? (flows.stops ? 'trailing stop hit' : flows.buy ? ep.why : 'the trend turned down (or PLS fell below its average)') : `${nHeld.toLocaleString('en-GB')} of ${K.toLocaleString('en-GB')} versions in`;
  s.cash = cash;
  if (qty > 0) s.pos = { i: ep.i, entry: ep.entry, qty, spent: ep.spent - ep.got, feeIn: ep.fees, slipIn: ep.slip, split: true, share, nHeld, stop: 0, tp: 0, why: ep.why };
  else {
    s.pos = null;
    const px = flows.px || o, pnl = ep.got - ep.spent;   // the market price it sold at (before costs)
    s.trades.push({ entryI: ep.i, exitI: i, entry: ep.entry, exit: px, qty: ep.maxQty, spent: ep.spent, got: ep.got, pnl, fees: ep.fees, slip: ep.slip, pct: pnl / ep.val0 * 100, why: ep.why, exitWhy: why, split: K > 1, known: true });
    s.ep = null;
  }
  function receipt(f, reason, fraction, last) {
    const side = f.buy >= f.sell ? 'buy' : 'sell', closed = last && !s.pos ? s.trades.at(-1) : null;
    s.swaps = (s.swaps || 0) + 1;
    s.events.push({ i, side, px: f.px, why: reason, split: K > 1, share: fraction,
      qty: side === 'buy' ? f.qtyIn : f.qtyOut, qtyIn: f.qtyIn, qtyOut: f.qtyOut, spent: f.buy, got: f.sell,
      fee: f.fee, slip: f.slip, impact: f.quote?.impact ?? 0, known: f.quote?.known !== false, legs: f.quote?.legs,
      pct: closed ? closed.pct : 0, pnl: closed ? closed.pnl : 0, u: rpUsdFill(s, i) });
  }
  if (opening) {
    const atOpen = openedQty * o / Math.max(1e-300, cash - (stop?.sell || 0) + openedQty * o);
    const reason = K === 1 ? (opening.buy ? ep.why : why) : `${(nHeld + stopped.length).toLocaleString('en-GB')} of ${K.toLocaleString('en-GB')} versions in`;
    receipt(opening, reason + (opening.netted ? ' (opposite orders offset, only the difference was swapped)' : ''), atOpen, !stop);
  }
  if (stop) receipt(stop, K === 1 ? why : `trailing stops hit, ${why}`, share, true);
}
// ---- HEX ⇄ eHEX: the Strategy Lab 2 code (research/lab2/lab2.js: FAM.PAIR, sim, evaluate's walk-forward) ----
// z = (log(HEX/eHEX close) − its N-day average) ÷ its N-day standard deviation. Above +Z: HEX is dear, hold eHEX;
// below −Z: back to HEX; in between: keep what you hold. Each setting (N, Z) gives its own holdings from the start;
// every 91 days (from 180 days after both have prices) the setting with the best result on everything before is picked
// (the Lab's flat 0.59% cost), and its holdings are followed until the next pick. Only earlier closes are used.
const RP_PAIR = { WARM: 180, WIN: 91, COST: 0.0059, GRID: [20, 40, 80].flatMap((N) => [1, 1.5, 2].map((Z) => ({ N, Z }))),
  // what Strategy Lab 2 found with real slippage (HEX held at the end vs just holding HEX), by trade size
  SIZES: [[1e6, '4.9×'], [1e7, '4.2×'], [1e8, '1.7×'], [1e9, '0.25× (lost)']] };
function rpPairSma(a, p) { const o = new Float64Array(a.length).fill(NaN); let s = 0, m = 0; for (let i = 0; i < a.length; i++) { if (!isFinite(a[i])) { s = 0; m = 0; continue; } s += a[i]; m++; if (m > p) { s -= a[i - p]; m--; } if (m === p) o[i] = s / p; } return o; }
function rpPairSim(assets, W, i0, i1, cost) {
  const K = assets.length, w = new Float64Array(K); let eq = 1;
  for (let i = i0; i < i1; i++) {
    let tv = 0; for (let k = 0; k < K; k++) { const tg = i > 0 && isFinite(W[k][i - 1]) ? W[k][i - 1] : 0; tv += Math.abs(tg - w[k]); w[k] = tg; }
    eq *= 1 - cost * tv;
    let G = 1; for (let k = 0; k < K; k++) if (w[k]) { const a = assets[k], nx = i + 1 < i1 && isFinite(a.o[i + 1]) ? a.o[i + 1] : a.c[i]; G += w[k] * (nx / a.o[i] - 1); }
    eq *= G; for (let k = 0; k < K; k++) if (w[k]) { const a = assets[k], nx = i + 1 < i1 && isFinite(a.o[i + 1]) ? a.o[i + 1] : a.c[i]; w[k] = w[k] * (nx / a.o[i]) / G; }
  }
  let tv = 0; for (let k = 0; k < K; k++) tv += w[k]; eq *= 1 - cost * tv;
  return eq - 1;
}
function rpPairPrep(b, C) {
  const ext = (C && C.ext) || {}, n = b.c.length, mainSym = ext.mainSym || 'HEX', altSym = ext.alt ? ext.alt.sym : (mainSym === 'HEX' ? 'EHEX' : 'HEX');
  const A = { o: new Float64Array(n).fill(NaN), h: new Float64Array(n).fill(NaN), l: new Float64Array(n).fill(NaN), c: new Float64Array(n).fill(NaN) };
  if (ext.alt) { const m = new Map(ext.alt.bars.map((x) => [x.time, x])); for (let i = 0; i < n; i++) { const x = m.get(b.t[i]); if (x) { A.o[i] = x.open; A.h[i] = x.high; A.l[i] = x.low; A.c[i] = x.close; } } }
  const mainIsHex = mainSym !== 'EHEX', M = { o: b.o, c: b.c }, H = mainIsHex ? M : A, E = mainIsHex ? A : M, sg = mainIsHex ? 1 : -1;
  let start = 0; while (start < n && !(H.c[start] > 0 && E.c[start] > 0)) start++;
  const first = start + RP_PAIR.WARM, side = new Int8Array(n).fill(-1), pick = new Int8Array(n).fill(-1);
  const lr = Float64Array.from(H.c, (x, i) => (x > 0 && E.c[i] > 0 ? Math.log(x / E.c[i]) : NaN)), lr2 = Float64Array.from(lr, (x) => x * x);
  const S = RP_PAIR.GRID.map((p) => {
    const m = rpPairSma(lr, p.N), sq = rpPairSma(lr2, p.N), sd = Float64Array.from(m, (v, i) => Math.sqrt(Math.max(0, sq[i] - v * v))), wh = new Float64Array(n), we = new Float64Array(n);
    let inE = 0;
    for (let i = start; i < n; i++) { const z = sd[i] > 0 ? (lr[i] - m[i]) / sd[i] : 0; if (isFinite(z)) { if (z > p.Z) inE = 1; else if (z < -p.Z) inE = 0; } wh[i] = inE ? 0 : 1; we[i] = inE ? 1 : 0; }
    return { p, m, sd, W: [wh, we] };
  });
  const picks = [];
  for (let ws = first; ws < n; ws += RP_PAIR.WIN) {
    let best = -1, bestR = -Infinity;
    S.forEach((x, g) => { const r = rpPairSim([H, E], x.W, start + 30, ws, RP_PAIR.COST); if (r > bestR) { bestR = r; best = g; } });
    picks.push({ i: ws - 1, g: best });
    for (let i = ws - 1; i < Math.min(n, ws + RP_PAIR.WIN) - 1; i++) { pick[i] = best; const inE = S[best].W[1][i]; side[i] = mainIsHex ? inE : 1 - inE; }
  }
  // the band on the chart, in the chart token's price: where the gap would be usual, and where it counts as unusual
  const fair = new Float64Array(n).fill(NaN), hi = fair.slice(), lo = fair.slice(), z = fair.slice();
  for (let i = 0; i < n; i++) {
    const g = pick[i]; if (g < 0) continue; const x = S[g], m = x.m[i], sd = x.sd[i], ac = A.c[i]; if (!(ac > 0) || !isFinite(m)) continue;
    fair[i] = ac * Math.exp(sg * m); hi[i] = ac * Math.exp(sg * m + x.p.Z * sd); lo[i] = ac * Math.exp(sg * m - x.p.Z * sd);
    z[i] = sd > 0 ? sg * (lr[i] - m) / sd : 0;
  }
  const nm = (k) => (k === 'EHEX' ? 'eHEX' : k), mn = nm(mainSym), an = nm(altSym);
  const lines = [{ v: hi, col: '#f472b6', label: `→ ${an} above`, band: 'hi', thin: true }, { v: fair, col: '#64748b', label: 'usual gap', thin: true, dash: true }, { v: lo, col: '#19e6ff', label: `→ ${mn} below`, band: 'lo', thin: true }];
  return { A, start, first, side, pick, picks, grid: S.map((x) => x.p), z, lines, mainSym, altSym, mn, an };
}
// One candle of HEX ⇄ eHEX: if the holding wanted after the last close differs from what you hold, switch at this open:
// sell what you hold into PLS (its own pool) and buy the other with all of it (its pool), both with real slippage.
function rpPairStep(s, i) {
  const X = s.ind, want = i > 0 ? X.side[i - 1] : -1; if (want < 0) return;
  const cur = s.pos ? (s.pos.alt ? 1 : 0) : -1; if (cur === want) return;
  const P = want ? X.A : s.b, sym = want ? X.altSym : X.mainSym, nm = want ? X.an : X.mn, other = want ? X.mn : X.an;
  if (!(P.o[i] > 0)) return;   // no price for it at this open: stay put
  const g = X.pick[i - 1], st = g >= 0 ? X.grid[g] : null, zz = X.z[i - 1];
  const why = !s.pos ? `starting in ${nm}, the cheaper of the two against its usual gap` : `${other} was ${want ? 'dear' : 'cheap'} against ${nm}: ${isFinite(zz) ? `${Math.abs(zz).toFixed(1)} standard deviations ${zz > 0 ? 'above' : 'below'} its usual gap` : 'outside its usual gap'}${st ? ` (last ${st.N} days, switch beyond ${st.Z})` : ''}`;
  let from = null;
  if (s.pos) { rpExit(s, rpPosPx(s, i, 'o'), why, i); from = s.events.length - 1; s.events[from].sw = true; }
  const spent = s.cash; if (!(spent > 0)) return;
  const q = rpSwap(s, 'buy', spent, s.b.t[i], !!want), fee = spent * q.feeFrac, slip = spent * q.slipFrac, qty = spent * q.m / P.o[i];
  s.pos = { i, entry: P.o[i], qty, maxQty: qty, bought: qty, spent, trimmed: 0, val0: spent, share0: 1, adjusts: 0, feeIn: fee, slipIn: slip, impactIn: q.impact, known: q.known, why, stop: 0, tp: 0, alt: !!want, sym };
  s.cash = 0; s.fees += fee; s.slip += slip;
  s.events.push({ i, side: 'buy', px: P.o[i], why, qty, spent, fee, slip, impact: q.impact, known: q.known, frac: 1, legs: q.legs, u: rpUsdFill(s, i), sym, alt: !!want, swFrom: from });
}
function rpFmt(v) { const n = Math.abs(v); return !isFinite(v) ? '–' : n >= 1000 ? v.toLocaleString('en-GB', { maximumFractionDigits: 2 }) : n >= 1 ? v.toFixed(4) : n >= 0.01 ? v.toFixed(5) : n >= 0.0001 ? v.toFixed(7) : v.toPrecision(4); }

// ---- the simulator ----
// Everything is in ONE unit, the one you trade in (cfg.unit): 'pls' or 'usd'. The candles are priced in it, your
// balance starts in it, a buy spends it on the token, a sell turns the token back into it, and when you're not in
// a trade you simply hold it: PLS in PLS mode (its dollar value keeps moving with PLS's price), stablecoins in
// dollar mode (flat). cfg.usdPerUnit[i] (PLS mode only): one PLS in dollars at candle i's close, for showing the
// dollar value alongside; never used for decisions.
// cfg: { strat, params, unit, startBal, stopPct, tpPct (0 = none), startIdx, usdPerUnit,
//        market: { buy: route, sell: route, res, plsRes } (real costs, below) or, without it, cost: a flat fraction }
//
// Real costs: every swap goes through PulseX pools, x·y = k with the 0.29% fee, sized by the pool's reserves at
// the END of the last hour that had finished before the trade (known then, never after). A route is a list of
// hops: { pool: 'own' (the token's main pool) or 'pls' (PLS's WPLS/DAI pool), in: 'quo' or 'tok' (which reserve
// the amount goes into) }. E.g. dollars -> HEX: DAI -> WPLS in the PLS pool, then WPLS -> HEX. Checked against
// real swaps in test/bt-slippage.test.js. The trade still fills at the candle's open price: the reserves only say
// how much worse than that price a trade of this size gets (price impact), on top of the fee.
const RP_FEE = 0.0029;
// M.fee: the token's own pool is on another exchange (js/08h). M.cut: the token keeps a share of every buy and sale itself (js/11b).
const rpHopFee = (M, h) => { const f = (h.pool === 'own' && M.fee) || RP_FEE, c = h.pool === 'own' && M.cut ? (h.in === 'quo' ? M.cut.buy : M.cut.sell) || 0 : 0; return c ? 1 - (1 - f) * (1 - c) : f; };
// route for a token whose main pool is quoted in `quote` ('pls' or 'usd'), when you trade in `unit`
function rpRoute(quote, unit) {
  if (quote === unit) return { buy: [{ pool: 'own', in: 'quo' }], sell: [{ pool: 'own', in: 'tok' }] };
  if (unit === 'usd') return { buy: [{ pool: 'pls', in: 'quo' }, { pool: 'own', in: 'quo' }], sell: [{ pool: 'own', in: 'tok' }, { pool: 'pls', in: 'tok' }] };
  return { buy: [{ pool: 'pls', in: 'tok' }, { pool: 'own', in: 'quo' }], sell: [{ pool: 'own', in: 'tok' }, { pool: 'pls', in: 'quo' }] };
}
// What a swap of `amt` costs at time t: m = what's left after fees and price impact (as a fraction of the amount at
// the candle's price), split into feeFrac + slipFrac (= 1 - m), and impact (% lost to price impact alone).
// amt is in what goes in first: your unit for a buy, tokens for a sell.
function rpSwap(s, side, amt, t, alt) {
  const M = s.cfg.market;
  if (!M) { const c = s.cfg.cost; return { m: 1 - c, feeFrac: c, slipFrac: 0, impact: 0, known: true, hops: 1 }; }
  const resAt = typeof btReservesAt === 'function' ? btReservesAt : require('./08c-bt-data.js').btReservesAt;
  let a = amt, P = 1, known = true;
  const hops = M[side], legs = [];
  for (const h of hops) {
    const r = resAt(h.pool === 'pls' ? M.plsRes : alt ? M.altRes : M.res, t);
    if (!r || !(a > 0)) { known = false; legs.push({ pool: h.pool, in: h.in, aIn: a, aOut: NaN, impact: NaN }); a = NaN; continue; }   // no reserves yet (the pool's first hour): fee only
    const net = 1 - rpHopFee(M, h), rIn = r[h.in], rOut = r[h.in === 'tok' ? 'quo' : 'tok'], k = rIn / (rIn + a * net), aIn = a;
    P *= k; a = a * net * k * rOut / rIn;                // what comes out goes into the next hop
    legs.push({ pool: h.pool, in: h.in, aIn, aOut: a, impact: (1 - k) * 100 });   // each swap of the route, for the receipt
  }
  const f = hops.reduce((x, h) => x * (1 - rpHopFee(M, h)), 1);
  return { m: f * P, feeFrac: 1 - f, slipFrac: f * (1 - P), impact: (1 - P) * 100, known, hops: hops.length, legs };
}
// ---- position sizing: how much of your balance goes into a trade ----
// Each rule gives a target share (0-1) at a candle's CLOSE, from that candle and earlier ones only; a buy placed then
// uses it. With "adjust while in the trade", the position is topped up or trimmed at the next open whenever the
// target has moved 10 points or more from what you hold. Fixed before any results were looked at:
//   fixed: always pct%.  trend: 20% per check passed (close above its 20/50/100/200-candle averages, EMA 9 above
//   EMA 21), at least 20%.  vol: average swing of the last 200 candles ÷ swing of the last 20 (standard deviation of
//   candle-to-candle moves), between 25% and 100%.  pls: 100% while PLS (in dollars) is above its 30-day average, 50%
//   below. Split strategies size themselves (they're split across many settings) and ignore this.
const RP_SIZING = {
  all: { name: 'All of it (100%)' },
  fixed: { name: 'A fixed share', help: 'The same share of your balance every trade; the rest stays out.', tested: 'Smaller drops (in 84 of 88 test runs), simply because less is at risk; also less gain in a rising market.' },
  trend: { name: 'More when the trend is strong', dyn: true, help: '20% for each of 5 trend checks passed (close above its 20, 50, 100 and 200-candle averages; EMA 9 above EMA 21), at least 20%.', tested: 'No better than a fixed size of the same average (better in 41 of 88 runs; 36 of 88 on the unseen last quarter). It mostly just trades smaller.' },
  vol: { name: 'Less when it\'s wild (volatility)', dyn: true, help: 'Smaller when the last 20 candles swing more than the last 200 did on average: 25% to 100%.', tested: 'No better than a fixed size of the same average (39 of 88 runs; worse with adjusting).' },
  pls: { name: 'Less when PLS is falling', dyn: true, help: '100% while PLS (in dollars) is above its 30-day average, 50% while it\'s below.', tested: 'With "adjust" the best of these, but only slightly: beat a fixed size of the same average in 54 of 88 runs, and 47 of 88 on the unseen last quarter (close to a coin flip).' },
};
const RP_ADJUST_STEP = 0.1;
function rpSizePrep(b, Z, C) {
  const n = b.c.length, mode = Z.mode || 'all', f = new Float64Array(n);
  if (mode === 'all' || mode === 'fixed') { f.fill(mode === 'fixed' ? Math.min(1, Math.max(0.01, (Z.pct || 50) / 100)) : 1); return f; }
  if (mode === 'trend') {
    const ma = [20, 50, 100, 200].map((p) => rpSma(b.c, p)), e9 = rpEma(b.c, 9), e21 = rpEma(b.c, 21);
    for (let i = 0; i < n; i++) { let k = 0; for (const m of ma) if (b.c[i] > m[i]) k++; if (e9[i] > e21[i]) k++; f[i] = Math.max(0.2, k / 5); }
    return f;
  }
  if (mode === 'vol') {
    const r = new Float64Array(n); for (let i = 1; i < n; i++) r[i] = b.c[i - 1] > 0 ? Math.log(b.c[i] / b.c[i - 1]) : 0;
    const sd = new Float64Array(n).fill(NaN); let s1 = 0, s2 = 0;
    for (let i = 1; i < n; i++) { s1 += r[i]; s2 += r[i] * r[i]; if (i > 20) { s1 -= r[i - 20]; s2 -= r[i - 20] * r[i - 20]; } if (i >= 20) sd[i] = Math.sqrt(Math.max(0, s2 / 20 - (s1 / 20) ** 2)); }
    let sum = 0, cnt = 0;
    for (let i = 0; i < n; i++) {
      if (isFinite(sd[i])) { sum += sd[i]; cnt++; } if (i >= 220 && isFinite(sd[i - 200])) { sum -= sd[i - 200]; cnt--; }
      f[i] = cnt >= 50 && sd[i] > 0 ? Math.min(1, Math.max(0.25, (sum / cnt) / sd[i])) : 1;
    }
    return f;
  }
  if (mode === 'pls') {
    const pc = C.plsClose || (C.unit === 'pls' ? C.usdPerUnit : null); if (!pc) { f.fill(1); return f; }
    const step = C.tfSec || (b.t.length > 1 ? b.t[1] - b.t[0] : 86400), N = Math.max(2, Math.round(30 * 86400 / step)), k = 2 / (N + 1);
    let e = NaN, seen = 0;
    for (let i = 0; i < n; i++) { const x = pc[i]; if (x > 0) { e = isFinite(e) ? x * k + e * (1 - k) : x; seen++; } f[i] = seen >= Math.min(N, 30) && x > 0 ? (x > e ? 1 : 0.5) : 1; }
    return f;
  }
  f.fill(1); return f;
}
const RP_SIZES = { usd: [100, 1000, 10000, 100000], pls: [1e5, 1e6, 1e7, 1e8, 1e9] };
const RP_DEFAULT_SIZE = { usd: 1000, pls: 1e8 };
// like: an account already made on these same candles and settings but for the strategy's own numbers; what they share isn't made twice.
const rpNew = (bars, cfg, like) => rpWhole(rpNewSteps(bars, cfg, like));
function* rpNewSteps(bars, cfg, like) {
  const S = RP_STRATS[cfg.strat] || RP_STRATS.manual, params = { ...S.params, ...(cfg.params || {}) };
  const same = like && like.bars === bars ? like : null;
  const b = same ? same.b : { o: [], h: [], l: [], c: [], t: [], v: [] };
  if (!same) for (let i = 0; i < bars.length; i++) { const x = bars[i]; b.o.push(x.open); b.h.push(x.high); b.l.push(x.low); b.c.push(x.close); b.t.push(x.time); b.v.push(x.volume || 0); if (i % 4096 === 4095) yield; }
  const C = { cost: 0.0059, stopPct: 0, tpPct: 0, unit: 'usd', usdPerUnit: null, ...cfg };
  C.startBal = cfg.startBal > 0 ? cfg.startBal : C.unit === 'usd' ? RP_START : RP_DEFAULT_SIZE.pls;
  let ind = cfg.ind || S.prep(b, params, C, same && S.split && same.S === S ? same.ind : null);   // ind: worked out before for these same candles and settings
  if (typeof ind.next === 'function') ind = yield* ind;           // the trend family's own sums are long enough to need slices too
  yield;
  const start = Math.max(cfg.startIdx || 0, S.warm(params) + 1, 1, S.pair ? ind.first : 0);   // HEX ⇄ eHEX: from its first pick
  const s = { bars, b, S, params, cfg: C, ind, start, i: start - 1,
    cash: C.startBal, pos: null, pending: null, trades: [], events: [], equity: [], done: start >= bars.length, peak: C.startBal, maxDd: 0, fees: 0, slip: 0 };
  // "just holding": the whole starting balance bought at the first replayed candle's open, with the same real costs
  if (start < bars.length) { const q = rpSwap(s, 'buy', C.startBal, b.t[start]); s.hold = { qty: C.startBal * q.m / b.o[start], buy: q }; }
  s.bhPeak = C.startBal; s.bhDd = 0;   // holding's worst drop, measured the same way as yours (at each close)
  s.size = S.split || S.pair ? null : rpSizePrep(b, C.sizing || { mode: 'all' }, C); s.adjust = !!(C.sizing && C.sizing.adjust && RP_SIZING[C.sizing.mode] && RP_SIZING[C.sizing.mode].dyn);
  s.shareSum = 0; s.shareN = 0;
  if (S.split) { const K = s.ind.grid.length; s.sub = { cash: new Float64Array(K).fill(C.startBal / K), qty: new Float64Array(K), held: new Uint8Array(K), blocked: new Uint8Array(K), stop: new Float64Array(K), hiC: new Float64Array(K) }; }
  return s;
}
// the price of what you hold (the chart token, or the other one for HEX ⇄ eHEX) at candle i ('o', 'h', 'l' or 'c')
const rpPosPx = (s, i, k = 'c') => (s.pos && s.pos.alt ? s.ind.A[k][i] : s.b[k][i]);
const rpValue = (s, i) => s.cash + (s.pos ? s.pos.qty * rpPosPx(s, i) : 0);
// dollars per unit at candle i (1 in dollar mode; PLS's dollar price in PLS mode; null where unknown)
const rpUsdAt = (s, i) => (s.cfg.unit === 'usd' ? 1 : s.cfg.usdPerUnit && s.cfg.usdPerUnit[i] > 0 ? s.cfg.usdPerUnit[i] : null);
// dollars per unit when a trade fills at candle i's open (the close just before it)
const rpUsdFill = (s, i) => rpUsdAt(s, Math.max(0, i - 1)) || rpUsdAt(s, i);
// value of `qty` tokens sold at price px at candle i (after the fee and price impact), and the swap's details
function rpSellValue(s, qty, px, i, alt) { const q = rpSwap(s, 'sell', qty, s.b.t[i], alt); return { got: qty * px * q.m, q }; }
// Keep risk and sizing on historical market marks. The account line and result share one sale estimate.
function rpCashOut(s, i) {
  return s.cash + (s.pos ? rpSellValue(s, s.pos.qty, rpPosPx(s, i), i, s.pos.alt).got : 0);
}
// just holding the token, valued as if sold at candle i's close
function rpHoldValue(s, i) { return s.hold ? rpSellValue(s, s.hold.qty, s.b.c[i], i).got : NaN; }
function rpExit(s, px, why, i) {
  const p = s.pos, gross = p.qty * px, { got: gotNow, q } = rpSellValue(s, p.qty, px, i, p.alt), fee = gross * q.feeFrac, slip = gross * q.slipFrac;
  s.cash += gotNow; s.fees += fee; s.slip += slip;
  const got = gotNow + (p.trimmed || 0), pnl = got - p.spent;   // everything that came back (trims too) minus everything put in
  const t = { entryI: p.i, exitI: i, entry: p.entry, exit: px, qty: p.bought || p.qty, exitQty: p.qty, trimmedGot: p.trimmed || 0, spent: p.spent, got, pnl, fees: p.feeIn + fee, slip: p.slipIn + slip,
    impactIn: p.impactIn, impactOut: q.impact, known: p.known && q.known, pct: pnl / p.spent * 100, acct: pnl / p.val0 * 100, share0: p.share0, adjusts: p.adjusts || 0, why: p.why, exitWhy: why, sym: p.sym, alt: p.alt };
  s.trades.push(t); s.pos = null;
  s.events.push({ i, side: 'sell', px, why, pct: t.pct, qty: p.qty, got: gotNow, pnl: t.pnl, fee, slip, impact: q.impact, known: q.known, legs: q.legs, u: rpUsdFill(s, i), spent: p.spent, entryI: p.i, sym: p.sym, alt: p.alt });
}
// Place an order now (manual mode, or the strategy): it fills at the next candle's open.
function rpOrder(s, side, why) {
  if (s.done || s.i >= s.bars.length - 1) return false;            // no next candle left to fill it
  if (side === 'buy' && s.pos) return false;
  if (side === 'sell' && !s.pos) return false;
  s.pending = { side, why: why || (side === 'buy' ? 'you pressed Buy' : 'you pressed Sell'), at: s.i, frac: s.size && s.i >= 0 ? s.size[s.i] : 1 };
  return true;
}
// What a stop sells at: the stop price, or the open when the candle opened below it (px). Only the candle's low is known, not how fast it
// got there, so in a crash that is the kind answer. cfg.lateStops asks the harder question: sold at the END of that candle, where that is lower.
function rpStopFill(s, px, i) {
  if (s.b.c[i] < px) { s.stopsLow = (s.stopsLow || 0) + 1; if (s.cfg.lateStops) return s.b.c[i]; }
  return px;
}
// The same finished test run again through the same engine with those later sales. Everything else is unchanged: same candles, signals, sizes,
// costs, and your own Buy and Sell presses in a practice round. null when no stop was hit in a candle that ended lower: nothing would differ.
function rpLateRun(s) {
  if (!s.done || !s.stopsLow) return null;
  const z = rpNew(s.bars, { ...s.cfg, ind: s.ind, lateStops: true }, s), mine = new Map();
  if (s.cfg.strat === 'manual') for (const e of s.events) if (!/^(stop-loss|take-profit)/.test(e.why)) mine.set(e.i - 1, e);   // pressed on the candle before it filled
  while (!z.done) { const e = mine.get(z.i); if (e) rpOrder(z, e.side, e.why); rpStep(z); }
  return z;
}
// One line for the result, only when it matters: at least 1 point, and at least 1% of what you ended with.
function rpLateLine(s) {
  const z = rpLateRun(s); if (!z) return '';
  const a = rpStats(s), b = rpStats(z); if (Math.abs(a.ret - b.ret) < 1 || Math.abs(a.value - b.value) < a.value * 0.01) return '';
  return `If each stop had sold at the end of its candle instead, where that was lower: ${rpPct(b.ret)} rather than ${rpPct(a.ret)}.`;
}
// Move forward one candle. Returns the new candle index, or -1 when finished.
function rpStep(s) {
  if (s.done) return -1;
  const i = ++s.i, b = s.b, C = s.cfg;
  // split strategies (the trend family): their own accounts, signals from the candle before, as in the Strategy Lab
  if (s.S.split) rpSplitStep(s, i);
  else if (s.S.pair) rpPairStep(s, i);
  // 1) yesterday's decision fills at this candle's open
  else if (s.pending) {
    const o = s.pending; s.pending = null;
    if (o.side === 'buy' && !s.pos && s.cash > 0) {
      const frac = o.frac == null ? 1 : o.frac, val0 = s.cash, spent = frac >= 1 ? s.cash : s.cash * frac;
      const q = rpSwap(s, 'buy', spent, b.t[i]), fee = spent * q.feeFrac, slip = spent * q.slipFrac, qty = spent * q.m / b.o[i];
      s.pos = { i, entry: b.o[i], qty, maxQty: qty, bought: qty, spent, trimmed: 0, val0, share0: frac, adjusts: 0, feeIn: fee, slipIn: slip, impactIn: q.impact, known: q.known, why: o.why, stop: C.stopPct > 0 ? b.o[i] * (1 - C.stopPct / 100) : 0, tp: C.tpPct > 0 ? b.o[i] * (1 + C.tpPct / 100) : 0 };
      s.cash -= spent; if (frac >= 1) s.cash = 0; s.fees += fee; s.slip += slip;
      s.events.push({ i, side: 'buy', px: b.o[i], why: o.why, qty, spent, fee, slip, impact: q.impact, known: q.known, frac, legs: q.legs, u: rpUsdFill(s, i) });
    } else if (o.side === 'sell' && s.pos) rpExit(s, b.o[i], o.why, i);
    else if (o.side === 'adjust' && s.pos) {   // top up or trim towards the target share, at this open
      const p = s.pos, val = s.cash + p.qty * b.o[i], diff = o.frac * val - p.qty * b.o[i];
      if (diff > 0 && s.cash > 0) {
        const spend = Math.min(s.cash, diff), q = rpSwap(s, 'buy', spend, b.t[i]), qty = spend * q.m / b.o[i];
        p.qty += qty; p.bought += qty; p.maxQty = Math.max(p.maxQty, p.qty); p.spent += spend; p.feeIn += spend * q.feeFrac; p.slipIn += spend * q.slipFrac; p.adjusts++;
        s.cash -= spend; s.fees += spend * q.feeFrac; s.slip += spend * q.slipFrac;
        s.events.push({ i, side: 'buy', adj: true, px: b.o[i], why: o.why, qty, spent: spend, fee: spend * q.feeFrac, slip: spend * q.slipFrac, impact: q.impact, known: q.known, frac: o.frac, legs: q.legs, u: rpUsdFill(s, i) });
      } else if (diff < 0) {
        const sq = Math.min(p.qty, -diff / b.o[i]), { got, q } = rpSellValue(s, sq, b.o[i], i), gross = sq * b.o[i];
        p.qty -= sq; p.trimmed += got; p.feeIn += gross * q.feeFrac; p.slipIn += gross * q.slipFrac; p.adjusts++;
        s.cash += got; s.fees += gross * q.feeFrac; s.slip += gross * q.slipFrac;
        s.events.push({ i, side: 'sell', adj: true, px: b.o[i], why: o.why, qty: sq, got, pct: 0, pnl: 0, fee: gross * q.feeFrac, slip: gross * q.slipFrac, impact: q.impact, known: q.known, frac: o.frac, legs: q.legs, u: rpUsdFill(s, i) });
      }
    }
  }
  // 2) stop-loss / take-profit inside this candle (stop first if both were possible: the cautious answer)
  if (s.pos && !s.pos.split && s.pos.i <= i) {
    const p = s.pos;
    if (p.stop && b.l[i] <= p.stop) rpExit(s, rpStopFill(s, Math.min(b.o[i], p.stop), i), `stop-loss (−${C.stopPct}%)`, i);
    else if (p.tp && b.h[i] >= p.tp) rpExit(s, Math.max(b.o[i], p.tp), `take-profit (+${C.tpPct}%)`, i);
  }
  // 3) at this candle's close: mark the account (in the unit, and in dollars), then the strategy decides
  const v = rpValue(s, i);
  if (!s.lean) {                                                // lean: a run made only for its result keeps no line for the chart (nothing below reads it)
    const usd = rpUsdAt(s, i), net = rpCashOut(s, i);
    s.equity.push({ i, mark: v, v: net, usd: usd ? net * usd : null, sh: s.pos ? s.pos.qty * rpPosPx(s, i) / v : 0 });
  }
  s.peak = Math.max(s.peak, v); s.maxDd = Math.min(s.maxDd, v / s.peak - 1);
  if (s.hold) { const hv = s.hold.qty * b.c[i]; s.bhPeak = Math.max(s.bhPeak, hv); s.bhDd = Math.min(s.bhDd, hv / s.bhPeak - 1); }
  if (s.pos) { const sh = s.pos.qty * rpPosPx(s, i) / v; s.shareSum += sh; s.shareN++; s.inSum = (s.inSum || 0) + sh; s.inN = (s.inN || 0) + 1; } else if (!s.S.split) s.shareN++;
  const d = s.S.decide(s.ind, i, !!s.pos, b, s.params);
  if (d) rpOrder(s, d[0], d[1]);
  else if (s.adjust && s.pos && !s.pending && i < s.bars.length - 1) {   // keep the size near its target while in the trade
    const now = s.pos.qty * b.c[i] / v, want = s.size[i];
    if (Math.abs(want - now) >= RP_ADJUST_STEP - 1e-9) s.pending = { side: 'adjust', frac: want, why: `size target now ${(want * 100).toFixed(0)}% (you hold ${(now * 100).toFixed(0)}%)`, at: i };
  }
  if (i >= s.bars.length - 1) s.done = true;
  return i;
}
function rpRunAll(s) { while (rpStep(s) >= 0 && !s.done); return s; }
const rpLean = (s) => { s.lean = true; return s; };
// ---- long sums in slices, so the page can always answer a finger ----
// A long sum is written once, as a function* that pauses here and there. rpWhole runs it in one go; rpSlices does the same steps in the same
// order but lets the page breathe every 25 ms, so the numbers can't differ. gone(): stop, nobody wants it any more (the answer is then undefined).
const RP_SLICE = 25;
function* rpRunSteps(s) { for (let k = 1; rpStep(s) >= 0 && !s.done; k++) if (k % 16 === 0) yield; return s; }
function rpWhole(g) { let r = g.next(); while (!r.done) r = g.next(); return r.value; }
const rpBreaths = [];
let rpBreathCh = null;
function rpBreath() {                                           // a message, not a timer: browsers slow timers right down in a tab you've left
  return new Promise((ok) => {
    if (typeof document === 'undefined' || typeof MessageChannel === 'undefined') return void setTimeout(ok, 0);
    if (!rpBreathCh) { rpBreathCh = new MessageChannel(); rpBreathCh.port1.onmessage = () => { const f = rpBreaths.shift(); if (f) f(); }; }
    rpBreaths.push(ok); rpBreathCh.port2.postMessage(0);
  });
}
async function rpSlices(g, gone = () => false) {
  await rpBreath(); if (gone()) return undefined;
  for (let t = performance.now(); ;) {
    const r = g.next(); if (r.done) return r.value;
    if (performance.now() - t >= RP_SLICE) { await rpBreath(); if (gone()) return undefined; t = performance.now(); }
  }
}
// Results so far (or at the end), in the unit you trade in. "Just holding the token" = spending the whole starting
// balance on it at the first replayed candle's open and selling at the latest close, with the same fees. In PLS mode,
// "just holding PLS" = keeping the PLS (flat in PLS); the dollar figures show what each was worth in dollars.
// Everything swapped so far: volume (what went into every swap, in your unit and in dollars), number of swaps,
// and what fees + slippage cost, also in dollars.
function rpSwapTotals(s) {
  let vol = 0, volUsd = 0, cost = 0, costUsd = 0, n = 0, usdOk = true;
  for (const e of s.events) {
    const v = e.side === 'buy' ? e.spent : (e.got || 0) + (e.fee || 0) + (e.slip || 0);   // a sell's size before costs
    if (!(v > 0)) continue;
    n++; vol += v; cost += (e.fee || 0) + (e.slip || 0);
    if (e.u > 0) { volUsd += v * e.u; costUsd += ((e.fee || 0) + (e.slip || 0)) * e.u; } else usdOk = false;
  }
  return { n, vol, volUsd: usdOk ? volUsd : null, cost, costUsd: usdOk ? costUsd : null, costPct: vol > 0 ? cost / vol * 100 : 0 };
}
// best and worst closed trades (by result), with the events of their buy and sell for the receipts
function rpBestWorst(s) {
  const T = s.trades.filter((t) => !t.split || t.spent > 0); if (!T.length) return null;
  let best = T[0], worst = T[0]; for (const t of T) { if (t.pnl > best.pnl) best = t; if (t.pnl < worst.pnl) worst = t; }
  // If a trim at the open and a stop both sold, the last sale closed the trade.
  const sale = (t) => {
    for (let k = s.events.length - 1; k >= 0; k--) {
      const e = s.events[k];
      if (e.i !== t.exitI || e.side !== 'sell' || e.adj) continue;
      const to = e.sw ? s.events.findIndex(x => x.swFrom === k) : -1;
      return to >= 0 ? to : k;
    }
    return -1;
  };
  return { best, worst, bestSell: sale(best), worstSell: sale(worst) };
}
function rpStats(s) {
  const b = s.b, last = Math.max(s.start, s.i), bal0 = s.cfg.startBal;
  // an open trade counts what it would fetch if sold now (fee + slippage), exactly like "just holding" does
  const value = rpCashOut(s, last), ret = (value / bal0 - 1) * 100;
  const bhValue = rpHoldValue(s, last), bh = (bhValue / bal0 - 1) * 100;
  const bhDd = s.bhDd;   // marked at each close, like yours (not wick to wick)
  const wins = s.trades.filter(t => t.pct > 0), losses = s.trades.filter(t => t.pct <= 0);
  const inMkt = s.equity.length ? s.trades.reduce((a, t) => a + (t.exitI - t.entryI), 0) + (s.pos ? last - s.pos.i + 1 : 0) : 0;
  // dollar side: what one unit was worth at the start (the first replayed candle's open ≈ the close before it) and now
  const u0 = rpUsdAt(s, s.start - 1) || rpUsdAt(s, s.start), u1 = rpUsdAt(s, last);
  const usd = u0 && u1 ? { start: bal0 * u0, now: value * u1, ret: (value * u1 / (bal0 * u0) - 1) * 100, hold: bhValue * u1, holdRet: (bhValue * u1 / (bal0 * u0) - 1) * 100, keepUnit: bal0 * u1, keepUnitRet: (u1 / u0 - 1) * 100 } : null;
  return { unit: s.cfg.unit, startBal: bal0, value, ret, bhValue, bh, bhDd: bhDd * 100, maxDd: s.maxDd * 100, trades: s.trades.length, open: !!s.pos, fees: s.fees, slip: s.slip, usd, avgShare: s.shareN ? s.shareSum / s.shareN * 100 : null, avgShareIn: s.inN ? s.inSum / s.inN * 100 : null,
    winRate: s.trades.length ? wins.length / s.trades.length * 100 : null,
    avgWin: wins.length ? wins.reduce((a, t) => a + t.pct, 0) / wins.length : null, avgLoss: losses.length ? losses.reduce((a, t) => a + t.pct, 0) / losses.length : null,
    best: s.trades.length ? Math.max(...s.trades.map(t => t.pct)) : null, worst: s.trades.length ? Math.min(...s.trades.map(t => t.pct)) : null,
    exposure: (last - s.start + 1) > 0 ? inMkt / (last - s.start + 1) * 100 : 0, candles: last - s.start + 1 };
}

// =========================================================================
// UI: the machine. The layout is built once; while it plays only the chart (animated, every frame) and the
// numbers change, so buttons stay put and are easy to press.
// =========================================================================
const RP_PERIODS = { '15m': [['1 week', 7], ['1 month', 30], ['3 months', 90], ['6 months', 180], ['All history', 0]], '1h': [['1 month', 30], ['3 months', 90], ['6 months', 180], ['1 year', 365], ['All history', 0]], '4h': [['3 months', 90], ['6 months', 180], ['1 year', 365], ['2 years', 730], ['All history', 0]], '1D': [['6 months', 180], ['1 year', 365], ['2 years', 730], ['All history', 0]] };
// Hand-picked dates (js/08m-pick-dates.js): cfg.from and cfg.to are the first and last day, as midnight UTC. A practice round never uses them.
const rpdOn = (c) => c.strat !== 'manual' && c.from > 0 && c.to > 0;
const rpdPair = (from, to) => (Number.isInteger(from / 86400) && Number.isInteger(to / 86400) && from > 0 && to >= from ? { from, to } : { from: 0, to: 0 });
const rpdDay = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const rpPeriodName = (c) => (rpdOn(c) ? `${rpDate(c.from, '1D')} to ${rpDate(c.to, '1D')}` : (RP_PERIODS[c.tf].find((p) => p[1] === c.days) || ['All history'])[0]);
const RP_STOPS = [0, 3, 5, 10, 15, 25], RP_TARGETS = [0, 5, 10, 20, 50, 100];
const RP_SPEEDS = [1, 3, 10, 40, 150, 600, 2500, 80];   // candles per second (the fast ones are for full histories). Saved by place in this list: add new ones at the END
const RP_SPEED0 = 7;                                     // a test nobody set a speed for: the usual 2 years of daily candles in about 9 seconds
const rpTestSpeed = () => (RP_SPEEDS[rp.speed] >= 10 ? rp.speed : RP_SPEED0);   // practice runs slowly: a test after it doesn't
const rp = { sim: null, second: null, playing: false, speed: RP_SPEED0, acc: 0, last: 0, raf: 0, loading: false, msg: '', cfg: { t: '', q: 'pls', tf: '1D', days: 730, strat: 'tscore', params: {}, stopPct: 0, tpPct: 0, sizing: { mode: 'all', pct: 50, adjust: false }, size: { ...RP_DEFAULT_SIZE }, from: 0, to: 0 },
  label: '', view: 90, eqView: 'unit', logOpen: false, sound: false, fx: [], grow: 0, flash: null, shownEnd: false, bhEq: null };
const rpEsc = (s) => String(s ?? '').replace(/[<>&"]/g, '');
const rpPct = (v) => (v == null || !isFinite(v) ? '–' : Math.abs(v) < 0.05 ? '0.0%' : Math.abs(v) >= 1000 ? `${v >= 0 ? '+' : '−'}${Math.round(Math.abs(v)).toLocaleString('en-GB')}%` : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`);
const rpDate = (t, tf) => new Date(t * 1000).toLocaleString('en-GB', tf === '1D' ? { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });   // daily candles are UTC days
// amounts in the unit you trade in: "123.45M PLS" / "$1,234.56"; token amounts: "41,230 HEX"
function rpAmt(v, unit = rp.sim ? rp.sim.cfg.unit : rp.cfg.q) {
  if (v == null || !isFinite(v)) return '–';
  const a = Math.abs(v), sg = v < 0 ? '−' : '';
  if (unit === 'usd') return `${sg}$${a.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const n = a >= 1e9 ? `${(a / 1e9).toFixed(3)}B` : a >= 1e6 ? `${(a / 1e6).toFixed(2)}M` : a.toLocaleString('en-GB', { maximumFractionDigits: a >= 100 ? 0 : 2 });
  return `${sg}${n} PLS`;
}
function rpPx(v, unit) { return unit === 'usd' ? `$${rpFmt(v)}` : `${rpFmt(v)} PLS`; }
// "fee 260K PLS + slippage 812K PLS (0.90% price impact)"
function rpCostTxt(e) { return `fee ${rpAmt(e.fee)} + slippage ${rpAmt(e.slip)}${e.known === false ? ' (no pool data yet for that hour: fee only)' : ` (${e.impact.toFixed(2)}% price impact)`}`; }
function rpCompact(v) { const a = Math.abs(v); return a >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : a >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : a >= 1e3 ? `${(v / 1e3).toFixed(1)}K` : a >= 1 ? v.toFixed(1) : v.toPrecision(3); }
function rpTok(v) { const a = Math.abs(v); return !isFinite(v) ? '–' : a >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : a >= 100 ? v.toLocaleString('en-GB', { maximumFractionDigits: 0 }) : a >= 1 ? v.toLocaleString('en-GB', { maximumFractionDigits: 2 }) : v.toPrecision(4); }
const rpUsd = (v) => (v == null || !isFinite(v) ? '–' : `$${v.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const rpName = (k) => (BT_TOKENS[k] && BT_TOKENS[k].name) || k;
const rpUnitWord = (u) => (u === 'usd' ? 'dollars' : 'PLS');
const rpOpen = () => { const el = $('rp-modal'); return !!el && !el.classList.contains('hidden'); };

// The six core tokens: the ones with verified candles from every swap (js/08c-bt-data.js).
// the swaps a trade goes through, in words
function rpRouteTxt(sym, unit) {
  const T = BT_TOKENS[sym]; if (!T) return 'PulseX 0.29% fee on each swap';
  const name = T.name || sym, u = sym === 'PLS' ? 'usd' : unit;
  if (T.away) return `${u === 'usd' ? 'dollars (DAI) ⇄ ' : ''}PLS ⇄ ${T.away.via ? `${T.away.via} ⇄ ` : ''}${name}: ${btxFees(T.away, u === 'usd' ? 2 : 1)}`;
  if (T.quote === u) return `${u === 'usd' ? T.qsym : 'PLS'} ⇄ ${name} in one PulseX pool, with its 0.29% fee`;
  if (u === 'usd') return `dollars (DAI) ⇄ PLS ⇄ ${name}: two PulseX pools, 0.29% fee on each`;
  return `PLS ⇄ DAI, then USDC ⇄ ${name}: two PulseX pools, 0.29% fee on each (DAI and USDC counted as $1)`;
}
function rpTokens() {
  const list = Object.entries(BT_TOKENS).map(([sym, x]) => ({ a: x.token, sym: x.name || sym, key: sym }));
  for (const r of [...(BTA_ADDR.test(rp.cfg.t || '') ? [{ a: rp.cfg.t }] : []), ...btaRecent()]) { const key = btaRegister(r.a, r.s); if (key && !list.some((x) => x.a === r.a)) list.push({ a: r.a, sym: BT_TOKENS[key].name, key }); }
  return list;
}
function openBacktestMachine(preset) {
  let el = $('rp-modal');
  if (!el) {
    el = document.createElement('div'); el.id = 'rp-modal'; el.className = 'ps-modal';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Backtest Machine');
    document.body.appendChild(el);
    el.addEventListener('click', rpClick);
    el.addEventListener('change', rpChange);
    el.addEventListener('input', (e) => { if (e.target.id === 'rp-tokq') btaSearch(e.target); });
  }
  if (!rp.cfg.t || !btSymOf(rp.cfg.t)) { const sel = String(state.selectedAddress || '').toLowerCase(); btaRegister(sel, getTokenMeta(sel)?.symbol); rp.cfg.t = btSymOf(sel) ? sel : PLSX_ADDR.toLowerCase(); }
  if (!rp.restored) { rp.restored = true; rpRestoreCfg(); }
  if (preset !== 'round') rpToTests();
  el.classList.remove('hidden'); document.body.classList.add('welcome-open');
  if (preset === 'pair' && !rp.loading) { rpPreset(preset); rpLoop(); return; }
  rpRender(); rpLoop();
  if (preset !== 'wait' && !rp.sim && !rp.loading) rpLoad();   // the chart is ready straight away
}
// The red Backtest button goes back to the test you left, unless you've picked another token on the Trade page since.
function openBacktestAgain() {
  const now = String(state.selectedAddress || '').toLowerCase(); let was = null; try { was = JSON.parse(localStorage.getItem(RP_CFG_KEY) || 'null'); } catch (_) {}
  return was && was.sel === now && btaRegister(was.t) ? openBacktestMachine() : openBacktestFor(now);
}
function closeBacktestMachine() {
  rp.next = null; rp.mt = null;
  if (rp.cmp?.running) { rp.cmp = null; rpRenderCompare(); }     // nobody is looking: a phone shouldn't keep working on it
  if (rp.find?.step === 'run') { rp.find = null; fdRender(); }
  rpPause(); rpFull(false);
  $('rp-modal')?.classList.add('hidden');
  cancelAnimationFrame(rp.raf);
  if (!document.querySelector('.ps-modal:not(.hidden), #welcome-modal:not(.hidden)')) document.body.classList.remove('welcome-open');
}
// One setting changed (from a dropdown, a box, a chip or a card). Saves the choice, then reloads the chart by itself
// (after a short pause, so tapping through a few settings only loads once).
function rpSet(k, v, opts = {}) {
  const c = rp.cfg, num = Number(v);
  if (k === 'speed') { rp.speed = num; return; }
  if (k === 'sound') { rp.sound = !!opts.checked; if (rp.sound) rpBeep(660); return; }
  if (k.startsWith('p.')) {   // keep typed numbers inside the box's own limits (blank = the strategy's default)
    const key = k.slice(2), lo = opts.min ?? -Infinity, hi = opts.max ?? Infinity, def = RP_STRATS[c.strat].params[key];
    c.params[key] = String(v).trim() === '' || !isFinite(num) ? def : Math.round(Math.min(hi, Math.max(lo, num)));
    if (opts.el) opts.el.value = c.params[key];
  }
  else if (k === 'strat') { c.strat = v; c.params = { ...RP_STRATS[v].params }; const O = RP_STRATS[v].only; if (O) { if (!O.syms.includes(btSymOf(c.t))) c.t = BT_TOKENS[O.syms[0]].token; c.q = O.unit; } const tfs = RP_STRATS[v].tfs; if (tfs && !tfs.includes(c.tf)) { c.tf = tfs[0]; const ps = RP_PERIODS[c.tf]; if (!ps.some(p => p[1] === c.days)) c.days = ps[1][1]; } }
  else if (k === 'tf') { const tfs = RP_STRATS[c.strat].tfs; if (tfs && !tfs.includes(v)) return; c.tf = v; const ps = RP_PERIODS[c.tf]; if (!ps.some(p => p[1] === c.days)) c.days = ps[Math.min(1, ps.length - 1)][1]; }
  else if (k === 't' || k === 'q') { const O = RP_STRATS[c.strat].only; if (O && (k === 't' ? !O.syms.includes(btSymOf(v)) : v !== O.unit)) return; c[k] = v; }
  else if (k === 'against') c.against = v;
  else if (k === 'size') c.size[c.q] = num;
  else if (k === 'sz-mode') c.sizing.mode = v;
  else if (k === 'sz-pct') c.sizing.pct = num;
  else if (k === 'sz-adj') c.sizing.adjust = !!opts.checked;
  else c[k] = num;
  if (k === 'days') { if (rp.crashWas && rpdCrashOn(c)) c.q = rp.crashWas.q; rp.dts = null; c.from = c.to = 0; }                                         // "the last ..." and picked dates: one or the other
  if (!rpAlternatives(c, btSymOf(c.t)).includes(c.against)) c.against = '';
  if (c.strat !== 'manual') c.end = 0; else if (k !== 'size') c.end = 'random';   // your own trading is always a random round
  if (k === 'strat') rp.speed = c.strat === 'manual' ? 1 : rpTestSpeed();
  rpSaveCfg(); rp.setOpen = true; rp.job = (rp.job || 0) + 1;                // a load still running is for the old settings
  rp.sim = rp.second = null; rp.cmp = null; rpPause(); rp.failed = false; rp.msg = 'Loading price history…'; rpRender();
  clearTimeout(rp.autoT); rp.autoT = setTimeout(() => rpLoad(), k.startsWith('p.') ? 650 : 250);
}
function rpChange(e) {
  const t = e.target, k = t.getAttribute('data-rp');
  if (!k) return;
  if (k.startsWith('rpd-')) return rpdEdit(k, t.value);
  rpSet(k, t.value, { checked: t.checked, min: t.min !== '' ? Number(t.min) : undefined, max: t.max !== '' ? Number(t.max) : undefined, el: t });
}
// remember the last settings on this device
const RP_CFG_KEY = 'pulsesignal_bt_cfg';
// rp.own: your own strategy settings, the only ones that are kept. Practice never replaces them.
const rpPartSay = (t) => `Only trades from ${rpDate(t, '1D')} on are read for this token`;   // another exchange, where the older ones are left out
const rpCopy = (c) => JSON.parse(JSON.stringify(c));
const RP_CFG0 = rpCopy(rp.cfg);
function rpSaveCfg() {
  if (rp.cfg.strat !== 'manual') rp.own = { cfg: { ...rpCopy(rp.cfg), ...((rp.crashWas && rpdCrashOn(rp.cfg)) ? { ...rpCopy(rp.crashWas), from: 0, to: 0 } : {}), end: 0 }, speed: rp.speed };   // the crash quick start is a look, not your settings
  if (rp.own) try { localStorage.setItem(RP_CFG_KEY, JSON.stringify({ ...rp.own.cfg, sound: rp.sound, speed: rp.own.speed, sel: typeof state === 'undefined' ? '' : String(state.selectedAddress || '').toLowerCase() })); } catch (_) {}
}
// Only the Practise button and a shared practice link start practice. Every other way in comes through here and gets a strategy test: your own
// last settings, else the usual ones (Trend Score, daily, 2 years). A round you had started and not finished is put aside, not lost.
function rpToTests() {
  if (rp.cfg.strat !== 'manual') return;
  const s = rp.sim, was = rp.cfg, on = s && !s.done && s.i >= s.start;
  if (on) rp.held = { cfg: rpCopy(was), speed: rp.speed, sim: s, data: rp.data, tok: rp.tok, sym: rp.sym, label: rp.label, note: rp.note, noteShort: rp.noteShort, again: rp.again };
  clearTimeout(rp.autoT); rp.job = (rp.job || 0) + 1;                         // a round still loading is dropped
  Object.assign(rp.cfg, { against: '' }, rpCopy(rp.own ? rp.own.cfg : { ...RP_CFG0, t: was.t, q: was.q, size: was.size }), { end: 0 });
  rp.speed = rp.own ? rp.own.speed : rpTestSpeed(); rp.sim = rp.second = null; rp.cmp = null; rp.next = null; rp.loading = false; rp.failed = false; rp.setOpen = false; rpPause();
}
// Settings that can't run on this token (HEX ⇄ eHEX on another one, 15-minute candles outside the core six) go back to the usual ones.
function rpFitTok(sym) {
  const c = rp.cfg, O = RP_STRATS[c.strat].only;
  if (O && !O.syms.includes(sym)) { c.strat = 'tscore'; c.params = { ...RP_STRATS.tscore.params }; }
  if (BT_TOKENS[sym]?.any && c.tf === '15m') { c.tf = '1D'; c.days = 730; }
}
function rpHeldHtml() {
  const H = rp.held; if (!H || rp.cfg.strat === 'manual') return '';
  return `<div class="rp-any" role="status">Your practice round on ${rpEsc(H.sym)} isn't finished. <button data-rpa="held" class="lg-link" style="min-height:44px">Go back to it</button></div>`;
}
// Back to the round, exactly where it was left, paused.
function rpHeldBack() {
  const H = rp.held; if (!H) return;
  clearTimeout(rp.autoT); rp.job = (rp.job || 0) + 1; rp.held = null; rpPause();
  Object.assign(rp.cfg, H.cfg); Object.assign(rp, { speed: H.speed, sim: H.sim, data: H.data, tok: H.tok, sym: H.sym, label: H.label, note: H.note, noteShort: H.noteShort, again: H.again });
  Object.assign(rp, { second: null, cmp: null, next: null, loading: false, failed: false, setOpen: false, shownEnd: false, fx: [], flash: null, pan: 0, hover: null, eqCache: null, eqRange: null, msg: 'Your round, where you left it. Press ▶ to go on.' });
  rpRender(); $('rp-modal')?.scrollTo?.(0, 0);
}
function rpRestoreCfg() {
  try {
    const x = JSON.parse(localStorage.getItem(RP_CFG_KEY) || 'null'); if (!x || typeof x !== 'object') return;
    const c = rp.cfg;
    btaRegister(x.t); if (btSymOf(x.t)) c.t = x.t; if (x.q === 'pls' || x.q === 'usd') c.q = x.q;
    if (RP_PERIODS[x.tf]) c.tf = x.tf; if (RP_PERIODS[c.tf].some((p) => p[1] === x.days)) c.days = x.days;
    if (x.strat === 'manual') { c.tf = RP_CFG0.tf; c.days = RP_CFG0.days; }    // saved by an older version, which kept practice as if it were your test
    else if (Object.hasOwn(RP_STRATS, x.strat)) { c.strat = x.strat; c.params = { ...RP_STRATS[x.strat].params, ...(x.params && typeof x.params === 'object' ? x.params : {}) }; }
    if (rpAlternatives(c, btSymOf(c.t)).includes(x.against)) c.against = x.against;
    c.end = 0; Object.assign(c, rpdPair(x.from, x.to));
    for (const k of ['stopPct', 'tpPct']) if (isFinite(x[k])) c[k] = x[k];
    if (x.sizing && RP_SIZING[x.sizing.mode]) c.sizing = { mode: x.sizing.mode, pct: [25, 50, 75].includes(x.sizing.pct) ? x.sizing.pct : 50, adjust: !!x.sizing.adjust };
    if (x.size) for (const u of ['pls', 'usd']) if (RP_SIZES[u].includes(x.size[u])) c.size[u] = x.size[u];
    if (typeof x.sound === 'boolean') rp.sound = x.sound; if (RP_SPEEDS[x.speed]) rp.speed = x.strat === 'manual' ? Math.max(2, x.speed) : x.speed;
    rp.own = { cfg: rpCopy(c), speed: rp.speed };
  } catch (_) {}
}
// quick starts
const RP_PRESETS = {
  tested: { label: 'Trend Score', sub: 'Our most tested: mostly cut losses, not proven to win · HEX, daily, 2 years', cfg: { strat: 'tscore', tf: '1D', days: 730, t: '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39' } },
  pair: { label: 'HEX ⇄ eHEX', sub: 'The new one that held up · 10M PLS · all history', cfg: { strat: 'pair', tf: '1D', days: 0, q: 'pls', t: '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39' }, size: { pls: 1e7 } },
  manual: { label: 'Trade it yourself', sub: 'A random 3 months of HEX: buy and sell as it plays', cfg: { strat: 'manual', tf: '4h', days: 90, t: '0x2b591e99afe9f32eaa6214f7b7629768c40eeb39' } },
};
const rpDur = (sec) => (sec < 90 ? `${Math.round(sec)} seconds` : sec < 5400 ? `${Math.round(sec / 60)} minutes` : `${(sec / 3600).toFixed(1)} hours`);
function rpPreset(k, keepToken = false) {
  const P = RP_PRESETS[k], t = rp.cfg.t; if (!P) return; rp.next = null; if (rp.find?.step === 'plan') rp.find = null;
  rp.cfg.against = ''; Object.assign(rp.cfg, { from: 0, to: 0 }, P.cfg, keepToken && btSymOf(t) ? { t } : {}); rp.cfg.end = k === 'manual' ? 'random' : 0; rp.speed = k === 'manual' ? 1 : rpTestSpeed(); rp.setOpen = false; rp.cfg.params = { ...RP_STRATS[rp.cfg.strat].params }; if (P.size) Object.assign(rp.cfg.size, P.size);
  if (k === 'manual') rp.held = null;                                          // a new round takes the place of the one put aside
  rpSaveCfg(); rp.sim = rp.second = null; rp.cmp = null; rpPause(); rpRender(); $('rp-modal')?.scrollTo?.(0, 0); rpLoad();
}
// Another random round with the same token and settings.
function rpNewRound() { rp.cfg.end = 'random'; rp.cmp = null; rpPause(); rp.setOpen = false; rpLoad().then(() => $('rp-panel')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })); }
// "Try it on your token": once that token's prices are in, go straight to what they came for (its result, or every strategy).
const rpNext = (all) => { rp.next = { all, from: rp.cfg.t, size: { ...rp.cfg.size } }; };
function rpNextGo() {
  const N = rp.next; if (!N || rp.cfg.t === N.from) return;
  rp.next = null; if (!rp.sim) return;
  rp.setOpen = false; const d = document.querySelector('.rp-setupbox'); if (d) d.open = false;
  if (N.all) return rpCompare();
  rpAdvance(Infinity); document.querySelector('#rp-modal .rp-end')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
}
function rpClick(e) {
  const el = $('rp-modal');
  if (e.target === el || e.target.closest('[data-rp-close]')) return closeBacktestMachine();
  const evLi = e.target.closest('#rp-feed li[data-ev], .rp-swl[data-ev], .rp-bwb[data-ev], .rp2-strip[data-ev]'); if (evLi) { if (evLi.classList.contains('rp2-strip')) rpHideToast(); return rpShowReceipt(+evLi.dataset.ev); }
  const pick = e.target.closest('#rp-tokres [data-pick]'); if (pick) return btaPick(pick.getAttribute('data-pick'));
  const b = e.target.closest('[data-rpa]'); if (!b || b.disabled) return; const ask = b.closest('.rp-ask'); if (ask) ask.open = false;
  const a = b.getAttribute('data-rpa');
  if (a.startsWith('fd-')) return fdClick(a, b);
  if (a.startsWith('bc-')) return bcClick(a, b);
  if (a.startsWith('tmt-')) return tmtClick(a, b);
  if (a.startsWith('rpd-')) return rpdClick(a);
  if (a === 'load' || a === 'older') return rpLoad();
  if (a === 'held') return rpHeldBack();
  if (a === 'strats') { const t = rp.cfg.t; rpToTests(); rp.cfg.t = t; rpFitTok(btSymOf(t)); rpSaveCfg(); rpRender(); $('rp-modal')?.scrollTo?.(0, 0); return rpLoad(); }
  if (a === 'today') return rpToday();
  if (a === 'to-trade') { const t = rp.tok; closeBacktestMachine(); return tokenOpen(t); }
  if (a === 'saved') return rpOpenCfg(rpCfgParse(rpSavedLoad()[+b.dataset.j]?.k));
  if (a === 'saved-clear') { rpSavedStore([]); return rpRenderSaved(); }
  if (a === 'set') return rpSet(b.getAttribute('data-k'), b.getAttribute('data-v'));
  if (a === 'preset') return rpPreset(b.getAttribute('data-v'), b.hasAttribute('data-keep'));
  if (a === 'settings') { const d = document.querySelector('.rp-setupbox'); if (d) { d.open = true; rp.setOpen = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } return; }
  if (a === 'pan-now') { rp.pan = 0; rp.dirty = true; return; }
  if (a === 'rcpt-close') { rp.rcptSel = null; $('rp-rcpt').innerHTML = ''; document.querySelectorAll('#rp-feed li.sel').forEach((li) => li.classList.remove('sel')); return; }
  if (a === 'round') return rpNewRound();
  if (a === 'compare') return rpCompare();
  if (a === 'others') return rpOthers(rp.sim);
  if (a === 'others-go') { if (!rp.sim?.others) rpOthers(rp.sim); return void $('rp-others')?.scrollIntoView?.({ behavior: rpCalm() ? 'auto' : 'smooth', block: 'start' }); }   // from the top of the result
  if (a === 'oth-open') { rp.cfg.t = BT_TOKENS[b.getAttribute('data-sym')].token; rpSaveCfg(); rpPause(); rpLoad().then(() => $('rp-panel')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })); return; }
  if (a === 'mine' || a === 'cmp-mine') { rpNext(a === 'cmp-mine'); rp.cmp = null; rp.cfg.t = BT_TOKENS[b.getAttribute('data-sym')].token; rp.cfg.end = 0; rpSaveCfg(); rpPause(); rpLoad(); return; }
  if (a === 'cmp-share') return rpCmpShare();
  if (a === 'mine-find') { rpNext(!!rp.cmp); const d = document.querySelector('.rp-setupbox'); if (d) { d.open = true; rp.setOpen = true; } const q = $('rp-tokq'); q?.focus({ preventScroll: true }); q?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  if (a === 'compare-all') return rpCompare(true);
  if (a === 'cmp-stop' || a === 'cmp-close') { rp.cmp = null; return rpRenderCompare(); }
  if (a === 'cmp-open') { const sym = b.getAttribute('data-sym'), k = b.getAttribute('data-strat'); rp.cfg.t = BT_TOKENS[sym].token; if (rp.cfg.strat !== k) { rp.cfg.strat = k; rp.cfg.params = { ...RP_STRATS[k].params }; } rpLoad().then(() => $('rp-panel')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })); return; }
  if (a === 'lab') { closeBacktestMachine(); $('backtest-modal')?.classList.remove('hidden'); runFullWorkstationBacktestAsync(false); return; }
  if (!rp.sim) return;
  if (a === 'download' || a === 'share') return rpExportCard(a);
  if (a === 'link') return rpCopyLink();
  if (a === 'go') { rp.setOpen = false; const d = document.querySelector('.rp-setupbox'); if (d) d.open = false; $('rp-panel').scrollIntoView({ behavior: 'smooth', block: 'start' }); if (rp.sim.done) rpReset(); return rpPlay(); }
  if (a === 'full') return rpFull();
  if (a === 'play') { rp.next = null; if (rp.sim.done) rpReset(); return rp.playing ? rpPause() : rpPlay(); }
  if (a === 'step') { rpPause(); rpAdvance(1); return; }
  if (a === 'end') { rpPause(); rpAdvance(Infinity); return; }
  if (a === 'restart') { rpPause(); rpReset(); return; }
  if (a === 'buy' || a === 'sell') { if (rpOrder(rp.sim, a)) { rp.msg = `${a === 'buy' ? 'Buy' : 'Sell'} order placed: it fills at the next candle's open.`; rpBeep(a === 'buy' ? 520 : 400, 0.05); } else if (rp.sim.i >= rp.sim.bars.length - 1) rp.msg = 'This is the last candle: there is no next candle for an order to fill at.'; rpUpdate(); return; }
  if (a === 'log') { rp.logOpen = !rp.logOpen; return rpUpdate(true); }
  if (a === 'eq-unit' || a === 'eq-usd') { rp.eqView = a === 'eq-usd' ? 'usd' : 'unit'; rp.eqRange = null; rp.eqCache = null; rp.dirty = true; rpRenderMonths(); document.querySelectorAll('.rp-eqtabs button').forEach((x) => x.classList.toggle('on', x.getAttribute('data-rpa') === a)); rpUpdate(); return; }
  if (a === 'zoom-in') { rp.view = Math.max(30, Math.round(rp.view / 1.5)); rp.dirty = true; return; }
  if (a === 'zoom-out') { rp.view = Math.min(600, Math.round(rp.view * 1.5)); rp.dirty = true; return; }
}
// A and B run separate accounts on one immutable price series. Only A accepts manual orders.
function rpAlternatives(c, sym) {
  return Object.keys(RP_STRATS).filter(k => {
    const S = RP_STRATS[k];
    return k !== 'manual' && k !== c.strat && (!S.tfs || S.tfs.includes(c.tf)) &&
      (!S.only || (S.only.syms.includes(sym) && c.q === S.only.unit));
  });
}
function rpAlign(a, b) {
  if (a.bars !== b.bars || a.cfg.unit !== b.cfg.unit || a.cfg.startBal !== b.cfg.startBal)
    throw Error('Both strategies need the same candles, currency and starting balance.');
  const startIdx = Math.max(a.start, b.start);
  if (startIdx >= a.bars.length) throw Error('No overlapping candles for these strategies.');
  return [a, b].map(s => s.start === startIdx ? s : rpNew(s.bars, {...s.cfg, startIdx}));
}
function rpStepBoth(s, second) {
  if (s.done) return;
  rpStep(s);
  if (second) rpStep(second);
}
function rpRewind() {
  rp.sim = rpNew(rp.sim.bars, rp.sim.cfg);
  if (rp.second) rp.second = rpNew(rp.second.bars, rp.second.cfg);
}
function rpReset() {
  if (rp.sim && rp.sim.i >= rp.sim.start) rp.again = true;                     // you've seen some of it: no longer a first try
  rpRewind(); rp.fx = []; rp.flash = null; rp.shownEnd = false; rp.pan = 0; rp.hover = null; rp.eqCache = null; rp.eqRange = null;
  rp.msg = 'Back at the start. Press ▶ Play.'; rpBuildPanel();
}
// Practice rounds: a stretch of real history picked at random. Returns the time of its last candle, or 0 (up to today) when there is only room for one.
// frac: 0..1. The round never starts before there were enough candles, and pool records, to trade it.
function rpRoundEnd(d, warm, want, startBal, frac) {
  if (!isFinite(want)) return 0;
  let first = warm; if (d.any) first = btaStart(d, warm, startBal);
  else if (d.reserves && d.reserves.t0) { const i = d.bars.findIndex((x) => x.time > d.reserves.t0 + 3600); if (i > first) first = i; }
  const lo = first + want, hi = d.bars.length; if (lo >= hi) return 0;
  return d.bars[Math.min(hi, lo + Math.floor(frac * (hi - lo + 1))) - 1].time;
}
// PLS's dollar price at each candle's close (the last known one where it has none). p: PLS's own candles; kept with them, as every strategy asks for the same.
function rpPlsAt(bars, p) {
  if (p.at && p.at.bars === bars) return p.at.v;
  const P = p.bars; let last = null, k = 0;                      // both lists run oldest first
  const v = bars.map((x) => { while (k < P.length && P[k].time < x.time) k++; const c = k < P.length && P[k].time === x.time ? P[k].close : 0; if (c > 0) last = c; return last; });
  p.at = { bars, v }; return v;
}
// Everything a replay needs for one token and strategy, with the chosen settings: the verified candles, real costs,
// PLS's dollar price (PLS mode) and, for the trend family, the dollar candles and PLS's hourly prices. Returns
// { sim, d, unit, startBal, want }. gone(): nobody wants it any more, so stop (it then throws). load(sym, tf, unit, onProgress) fetches candles (btLoad, or a cached copy).
async function rpPrepare(sym, c, strat, load, say = () => {}, onFrac = () => {}, minStart = 0, gone = () => false) {
  const tfSec = getTimeframeSeconds(c.tf), S = RP_STRATS[strat], params = { ...S.params, ...(strat === c.strat ? c.params : {}) };
  const D = rpdOn(c), want = D ? Math.ceil((c.to + 86400 - c.from) / tfSec) : c.days ? Math.ceil(c.days * 86400 / tfSec) : Infinity, warm = S.warm(params) + 5;
  const unit = sym === 'PLS' ? 'usd' : c.q;                                 // PLS priced in PLS is always 1
  const startBal = c.size[unit] || RP_DEFAULT_SIZE[unit];
  if (!sym) throw new Error('Pick one of the core tokens: they have verified candles from every swap.');
  if (S.only && (!S.only.syms.includes(sym) || unit !== S.only.unit)) throw new Error(`${S.name} works on ${S.only.syms.map(rpName).join(' or ')}, traded in PLS.`);
  if (BT_TOKENS[sym].any && c.tf !== '15m') {                                 // a pool opened too recently for this test: said now, not after loading everything
    say('Finding where it trades…'); const P = await btaPool(sym), most = P.born ? Math.floor((Date.now() / 1000 - P.born) / tfSec) + 1 : Infinity;
    if (most < warm + 30) { btaUse(sym, P); const age = Date.now() / 1000 - P.born; throw Object.assign(new Error(rpTooNew({ length: age / tfSec }, tfSec)), { young: age / 86400 }); }
  }
  const d = await load(sym, c.tf, unit, (f, txt) => { onFrac(f); if (txt) say(txt); });
  let bars = d.bars;
  if (bars.length < warm + 30) throw Object.assign(new Error(rpTooNew(bars, tfSec)), { young: bars.length * tfSec / 86400, part: d.part });
  if (c.end === 'random') c.end = rpRoundEnd(d, warm, want, startBal, Math.random());
  if (D) rpdGuard(c, strat, sym, d, tfSec);                                    // picked dates that can't be tested: said, never changed
  const stop = D ? c.to + 86399 : c.end;
  if (stop > 0) {                                                             // a practice round, or picked dates: the history stops there (one shared copy, so A and B get the same candles)
    if (!d.round || d.round.end !== stop) { const n = d.bars.findIndex((x) => x.time > stop); d.round = { end: stop, bars: n < 0 ? d.bars : d.bars.slice(0, n) }; }
    if (!D && d.round.bars.length < warm + 30) throw new Error(strat === 'manual' ? 'That practice round is too early in this token\'s history. Start a new round.' : 'That test ends before this token had enough history.');
    bars = d.round.bars;                                                       // not d.cut: that is the share of each trade the token keeps
  }
  const asked = Math.max(minStart, want === Infinity ? warm : Math.max(warm, bars.length - want));
  if (D) rpdStart(c, bars, asked, strat);
  const startIdx = d.any ? btaStart({ bars, reserves: d.reserves }, asked, startBal) : asked, late = startIdx > asked ? bars[startIdx].time : 0;
  const floor = d.any ? btaStart({ bars, reserves: d.reserves }, warm, startBal) : 0;   // the checks that use all the history must not trade before the pool could take this balance either
  // PLS mode: PLS's own dollar price at each candle's close (verified candles too), for the dollar value of your PLS
  let usdPerUnit = null;
  if (unit === 'pls') {
    const p = await load('PLS', c.tf, 'usd', (f, txt) => { if (txt) say(txt.replace('candles', 'PLS dollar prices')); });
    usdPerUnit = rpPlsAt(bars, p);
  }
  const market = { ...rpRoute(BT_TOKENS[sym].quote, unit), res: d.reserves, plsRes: d.plsReserves, fee: d.fee || 0, cut: d.cut || null };
  // HEX ⇄ eHEX: the other one's candles and pool too
  if (S.pair) {
    const altSym = sym === 'HEX' ? 'EHEX' : 'HEX';
    say(`Loading ${rpName(altSym)}'s candles and pool…`);
    const a = await load(altSym, c.tf, unit);
    market.altRes = a.reserves;
    say('Working out the switching (re-picked every 91 days)…'); await new Promise((r) => setTimeout(r, 30));
    const sim = rpNew(bars, { strat, params, stopPct: 0, tpPct: 0, startIdx, unit, startBal, usdPerUnit, market, ext: { mainSym: sym, alt: { sym: altSym, bars: a.bars } }, tfSec });
    if (D) rpdPairStart(sim, startIdx, d.bars);
    return { sim, d, unit, startBal, want };
  }
  // the trend family: signals from the token's dollar candles and PLS's hourly dollar prices (as tested)
  let ext = null;
  if (S.split) {
    say('Loading PLS\'s hourly dollar prices for the PLS filter…');
    const ph = await load('PLS', '1h', 'usd', (f) => say(`Loading PLS's hourly dollar prices for the PLS filter… ${Math.round(f * 100)}%`));
    ext = { plsHourly: rp.plsHourly && rp.plsHourly.src === ph ? rp.plsHourly : (rp.plsHourly = { src: ph, t: ph.bars.map((x) => x.time), c: ph.bars.map((x) => x.close) }), usdBars: unit === 'usd' ? null : (await load(sym, c.tf, 'usd')).bars };
    say(S.tfs ? 'Working out 2,640 trend settings…' : 'Working out the trend…'); await new Promise((r) => setTimeout(r, 30));
  }
  // "less when PLS is falling" needs PLS's dollar price at each candle (in PLS mode it's usdPerUnit already)
  const sizing = S.split ? null : { ...(c.sizing || { mode: 'all' }) };
  let plsClose = null;
  if (sizing && sizing.mode === 'pls' && unit === 'usd') {
    if (sym === 'PLS') plsClose = bars.map((x) => x.close);
    else plsClose = rpPlsAt(bars, await load('PLS', c.tf, 'usd'));
  }
  const quit = () => { throw new Error('stopped'); };
  await rpBreath(); if (gone()) quit();
  const sim = await rpSlices(rpNewSteps(bars, { strat, params, stopPct: S.split ? 0 : c.stopPct, tpPct: S.split ? 0 : c.tpPct, startIdx, floor, unit, startBal, usdPerUnit, market, ext, tfSec, sizing, plsClose }), gone) || quit();
  return { sim, d, unit, startBal, want, late };
}
// ---- Compare everything: every strategy on every core token, same settings, same start, real costs ----
const rpCmpSyms = (c, all) => { const k = btSymOf(c.t), core = Object.keys(BT_TOKENS); return !all ? [k] : core.includes(k) ? core : [k, ...core]; };   // the chosen token, or that and the core six
const rpCmpDone = (cm) => `${((cm.n + (cm.part || 0)) / cm.total * 100).toFixed(1)}%`;   // how far along; part: the strategy being checked now
const RP_CMP_STRATS = () => Object.keys(RP_STRATS).filter((k) => k !== 'manual');
async function rpCompare(all = false) {
  const c = JSON.parse(JSON.stringify(rp.cfg)), strats = RP_CMP_STRATS(), syms = rpCmpSyms(c, all);
  const gone = () => rp.cmp !== cm, cm = rp.cmp = { running: true, all, cfg: c, cells: {}, hold: {}, keep: {}, n: 0, total: strats.length * syms.length, msg: 'Starting…' };
  rpPause(); rpRenderCompare(); $('rp-compare')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  // the same first candle for every strategy on a token, so "just holding" is the same for all of them
  const minStart = Math.max(...strats.map((k) => RP_STRATS[k].warm({ ...RP_STRATS[k].params, ...(k === c.strat ? c.params : {}) }) + 5));
  for (const sym of syms) {
    const cache = new Map(), load = (a, tf, u, on) => { const k = `${a}|${tf}|${u}`; if (!cache.has(k)) cache.set(k, (BT_TOKENS[a].any ? btaLoad : btLoad)(a, tf, u, on)); return cache.get(k); };
    for (const k of strats) {
      if (gone()) return;                                                   // started again or closed
      const S = RP_STRATS[k], name = BT_TOKENS[sym].name || sym;
      cm.msg = `${name}: ${S.name}… (${cm.n + 1} of ${cm.total})`; rpRenderCompare();
      try {
        if (S.tfs && !S.tfs.includes(c.tf)) cm.cells[`${sym}|${k}`] = { skip: `${S.tfs.join('/')} candles only` };
        else if (S.only && (!S.only.syms.includes(sym) || c.q !== S.only.unit)) cm.cells[`${sym}|${k}`] = { skip: `${S.only.syms.map(rpName).join('/')} in PLS only` };
        else {
          const { sim, unit } = await rpPrepare(sym, c, k, load, (t) => { cm.msg = `${name}: ${t}`; }, () => {}, minStart, gone);
          if (gone() || !await rpSlices(rpRunSteps(rpLean(sim)), gone)) return;
          const st = rpStats(sim);
          let trust = null;                                                    // one token only: the same checks as a finished test
          if (!all) { cm.msg = `${name}: checking ${S.name.split(' (')[0]}… (${cm.n + 1} of ${cm.total})`; rpRenderCompare(); trust = await rpTrustOf(sim, gone, (f) => { cm.part = f; const x = $('rp-cmp-bar'); if (x) x.style.width = rpCmpDone(cm); }).catch(() => null); if (gone()) return; }
          cm.cells[`${sym}|${k}`] = { ret: st.ret, bh: st.bh, dd: st.maxDd, bhDd: st.bhDd, trades: st.trades + (st.open ? 1 : 0), closed: st.trades, costs: st.fees + st.slip, unit, value: st.value, candles: st.candles, from: sim.b.t[sim.start], to: sim.b.t[sim.i], up: all ? null : sim.holdUp || null, trust };
          cm.hold[sym] = { ret: st.bh, dd: st.bhDd, unit, value: st.bhValue };
          if (unit === 'pls' && st.usd) cm.keep[sym] = st.usd.keepUnitRet;
        }
      } catch (e) { if (gone()) return; cm.cells[`${sym}|${k}`] = { err: rpErrSay(e).short }; }
      cm.n++; cm.part = 0; await new Promise((r) => setTimeout(r, 0));
    }
  }
  if (gone()) return;
  cm.running = false; cm.msg = ''; rpRenderCompare();
}
const rpTradesTxt = (v) => (v.closed || !v.trades ? `${v.closed} trade${v.closed === 1 ? '' : 's'}` : '1 open trade');   // finished ones, as on the result itself
// One token: a row per strategy, best result first once all are in, with "just holding" and "just keeping PLS" in their place.
function rpCmpList(cm, sym) {
  const c = cm.cfg, pct = (v) => (v == null ? '–' : rpPct(v)), cls = (v) => (v == null || Math.abs(v) < 0.05 ? '' : v > 0 ? 'ok' : 'bad'), rows = [], out = [];
  const h = cm.hold[sym], token = rpEsc(BT_TOKENS[sym].name || sym);
  rows.push({ at: h ? h.ret : Infinity, html: `<li class="ref"><b>Just holding ${token}</b>${h ? `<strong class="${cls(h.ret)}">${pct(h.ret)}</strong><i>drop ${pct(h.dd)}</i>` : '<strong>…</strong>'}</li>` });
  if (c.q === 'pls' && sym !== 'PLS') rows.push({ at: 0, html: `<li class="ref"><b>Just keeping PLS</b><strong>0.0%</strong><i>${cm.keep[sym] != null ? `${pct(cm.keep[sym])} in dollars` : 'no trades'}</i></li>` });
  for (const k of RP_CMP_STRATS()) {
    const v = cm.cells[`${sym}|${k}`], name = rpEsc(RP_STRATS[k].name.split(' (')[0]), T = v && v.trust;
    if (v && (v.skip || v.err)) { out.push(`${name} (${rpEsc(v.skip || 'no data')})`); continue; }
    rows.push(!v ? { at: -Infinity, html: `<li class="wait"><b>${name}</b><strong>…</strong></li>` } : { at: v.ret, html: `<li><button data-rpa="cmp-open" data-sym="${sym}" data-strat="${k}" class="rp-cmp-cell" title="Open this replay"><b>${name}</b><strong class="${cls(v.ret)}">${pct(v.ret)}</strong>
      <em><span class="rp-cmp-tr ${T ? { win: 'ok', mixed: 'rp-mid', lose: 'bad' }[T.tone] : ''}">${T ? `${RP_TONE[T.tone]} ${T.result === 'lose' && T.traded ? 'No edge' : T.title}` : 'Not checked'}</span><i>drop ${pct(v.dd)} · ${rpTradesTxt(v)} · costs ${rpAmt(v.costs, v.unit)}</i></em></button></li>` });
  }
  if (!cm.running) rows.sort((a, b) => b.at - a.at);
  return `<ul class="rp-cmp-list">${rows.map((x) => x.html).join('')}</ul>${out.length ? `<p class="lg-dim">Not tested here: ${out.join(', ')}.</p>` : ''}`;
}
function rpRenderCompare() {
  const el = $('rp-compare'), cm = rp.cmp; if (!el) return;
  if (!cm) { el.innerHTML = ''; return; }
  const c = cm.cfg, strats = RP_CMP_STRATS(), syms = rpCmpSyms(c, cm.all), name = (x) => rpEsc(BT_TOKENS[x].name || x);
  const ran = cm.all ? null : Object.values(cm.cells).find((v) => v.from), dates = ran ? `, ${rpDate(ran.from, '1D')} to ${rpDate(ran.to, '1D')}` : '';   // the days these rows really cover
  const period = rpdOn(c) ? (ran && ran.from > c.from ? 'part of the dates you picked' : 'the dates you picked') : ran && c.days && (ran.to - ran.from) / 86400 < c.days * 0.9 ? 'all its history' : (RP_PERIODS[c.tf].find((p) => p[1] === c.days) || ['all history'])[0].toLowerCase();   // "2 years" beside 15 months of dates is wrong
  const pct = (v) => (v == null ? '–' : rpPct(v)), cls = (v) => (v == null ? '' : v >= 0 ? 'ok' : 'bad');
  const head = `<tr><th>Strategy</th>${cm.all ? '<th>Beat holding</th>' : ''}${syms.map((x) => `<th>${name(x)}${c.q === 'pls' && x === 'PLS' ? '<br><span class="lg-dim">in $</span>' : ''}</th>`).join('')}</tr>`;
  const holdRow = `<tr class="rp-cmp-hold"><td><b>Just holding the token</b></td>${cm.all ? '<td></td>' : ''}${syms.map((x) => { const h = cm.hold[x]; return `<td>${h ? `<b class="${cls(h.ret)}">${pct(h.ret)}</b><br><span class="lg-dim">drop ${pct(h.dd)}</span>` : '…'}</td>`; }).join('')}</tr>`;
  const keepRow = c.q === 'pls' ? `<tr class="rp-cmp-hold"><td><b>Just keeping PLS</b><br><span class="lg-dim">in PLS: always 0.0%</span></td>${cm.all ? '<td></td>' : ''}${syms.map((x) => `<td>${x === 'PLS' ? '–' : cm.keep[x] != null ? `0.0%<br><span class="lg-dim">${pct(cm.keep[x])} in $</span>` : '…'}</td>`).join('')}</tr>` : '';
  const rows = strats.map((k) => {
    const S = RP_STRATS[k], TT = { held: '✓', cut: '●', part: '●', weak: '⚠' }[S.tested && S.tested[0]] || '';
    let beat = 0, n = 0;
    const tds = syms.map((x) => {
      const v = cm.cells[`${x}|${k}`];
      if (!v) return '<td class="lg-dim">…</td>';
      if (v.skip) return `<td class="lg-dim">${rpEsc(v.skip)}</td>`;
      if (v.err) return `<td class="lg-dim" title="${rpEsc(v.err)}">no data</td>`;
      n++; const won = v.ret >= v.bh; if (won) beat++;
      return `<td><button data-rpa="cmp-open" data-sym="${x}" data-strat="${k}" class="rp-cmp-cell ${won ? 'win' : ''}" title="Open this replay"><b class="${cls(v.ret)}">${pct(v.ret)}</b>${won ? ' ✓' : ''}<br><span class="lg-dim">drop ${pct(v.dd)}</span><br><span class="lg-dim">${rpTradesTxt(v)}</span><br><span class="lg-dim">costs ${rpAmt(v.costs, v.unit)}</span></button></td>`;
    }).join('');
    return `<tr><td><b>${cm.all ? `${TT} ` : ''}${rpEsc(S.name.split(' (')[0])}</b></td>${cm.all ? `<td><b>${n ? `${beat} of ${n}` : '–'}</b></td>` : ''}${tds}</tr>`;
  }).join('');
  const A = !cm.all && !cm.running ? rpCmpAnswer(strats.map((k) => ({ name: RP_STRATS[k].name.split(' (')[0], ...cm.cells[`${syms[0]}|${k}`] })), BT_TOKENS[syms[0]].name || syms[0]) : null;
  el.innerHTML = `<div class="rp-cmp">
    <div class="rp-cmp-head"><b>Every strategy${cm.all ? ', side by side' : ` on ${name(syms[0])}`}</b><span class="lg-dim">${{ '15m': '15-minute', '1h': '1-hour', '4h': '4-hour', '1D': 'daily' }[c.tf]} candles · ${period}${dates} · trade in ${c.q === 'pls' ? 'PLS' : 'dollars'} · starting with ${rpAmt(c.size[c.q], c.q)} · real fees and slippage${c.sizing && c.sizing.mode !== 'all' ? ` · size: ${rpEsc(RP_SIZING[c.sizing.mode].name)}${c.sizing.mode === 'fixed' ? ` ${c.sizing.pct}%` : ''}${c.sizing.adjust && RP_SIZING[c.sizing.mode].dyn ? ', adjusting' : ''} (not for the trend strategies)` : ''}${c.q === 'pls' && syms.includes('PLS') ? ' · PLS itself is tested in dollars' : ''}</span>
    ${cm.running ? `<button data-rpa="cmp-stop" class="wm-sec">Stop</button>` : '<button data-rpa="cmp-close" class="wm-sec">✕ Close</button>'}</div>
    ${cm.running ? `<div class="rp-prog"><i id="rp-cmp-bar" style="width:${rpCmpDone(cm)}"></i></div><p class="lg-dim">${rpEsc(cm.msg)}</p>` : ''}
    ${A ? `<section class="rp-res" id="rp-cmp-answer" role="status"><h4>Can you trust any of them?</h4><p><b class="${{ win: 'ok', mixed: 'rp-mid', lose: 'bad' }[A.tone]}">${rpEsc(A.title)}</b> ${rpEsc(A.text)}</p></section>` : ''}
    ${cm.all ? `<p class="rp-cmp-swipe">Swipe the table sideways for more tokens →</p><div class="rp-cmp-scroll"><table class="lg-tbl rp-cmp-tbl">${head}${holdRow}${keepRow}${rows}</table></div>` : rpCmpList(cm, syms[0])}
    ${cm.running ? '' : `<p><b>Don't just pick the best one:</b> that's hindsight. Tap ${cm.all ? 'a result to watch it and get its trust answer' : 'one to watch it and see each check'}.${rpdOn(c) ? ' Dates picked by hand can flatter too: the result shows each one on all its history.' : ''}</p>`}
    ${cm.all || cm.running ? '' : `<div class="rp-row2 rp-exports">${rpCmpRows(cm).length ? '<button data-rpa="cmp-share" class="wm-pri">Share these results</button>' : ''}<button data-rpa="compare-all" class="wm-sec">Try them on the core tokens</button></div><div id="rp-cmp-status" role="status"></div>`}
    ${A && rpCmpRows(cm).length ? rpMineHtml(rp.sim, true) : ''}
    <details class="rp-cmp-how"><summary>How to read this</summary><p class="lg-dim">Every strategy starts at the same candle with the same money${c.q === 'pls' ? ', and results are in PLS' : ''}. Drop: the worst fall along the way. Costs: every fee and all slippage, added up. They grow with the balance, so a strategy that did well pays more.${cm.all ? ' ✓ = did at least as well as just holding.' : ' The trust answer uses the same checks as a finished test.'} A replay you open may start earlier than here, so its numbers can differ, by a lot for a young token.</p>
    <p class="lg-dim">In the Strategy Lab, the best-looking setting for each token did not hold up on data it hadn't seen; only the approach that worked across most tokens (Trend Score) did. Pretend money, past prices; past results don't predict the future.</p></details></div>`;
}
// A token too new for the chosen candles: how old it is, and the test that does work on it (shorter candles; Trend Score is daily only).
function rpTooNew(bars, tfSec) {
  const h = bars.length * tfSec / 3600;
  return `This token has only ${h < 48 ? `${Math.round(h)} hours` : `${Math.floor(h / 24)} days`} of price history: too little for this test. Try again when it has traded for longer.`;
}
function rpYoungPlan(c, days) {
  const strat = RP_STRATS[c.strat].tfs ? 'ema' : c.strat, warm = RP_STRATS[strat].warm(strat === c.strat ? { ...RP_STRATS[strat].params, ...c.params } : RP_STRATS[strat].params) + 5;
  const tf = ['4h', '1h'].find((x) => BT_TF[x] < BT_TF[c.tf] && days * 86400 / BT_TF[x] >= warm + 30 + 1);
  return tf ? { tf, strat } : null;
}
// How many days of history are enough to start this test with, when a token has to be read swap by swap from the chain, newest first.
// 0: all of it. The chosen period if it's short, else enough to get going (60 candles after the warm-up, 14 days at least).
function rpFirstDays(c, now = Date.now() / 1000) {
  if (c.strat === 'manual' || c.end === 'random') return 0;                   // a random round picks from everything
  const step = getTimeframeSeconds(c.tf) / 86400, warm = Math.max(...[c.strat, c.against].filter(Boolean).map((k) => RP_STRATS[k].warm({ ...RP_STRATS[k].params, ...(k === c.strat ? c.params : {}) }))) + 5;
  if (rpdOn(c)) return Math.ceil((now - c.from) / 86400 + warm * step + 2);
  const back = c.end > 0 ? Math.max(0, now - c.end) / 86400 : 0, all = c.days ? back + c.days + warm * step + 2 : 0, first = Math.ceil(Math.max(14, (warm + 60) * step));
  return back || (all && all < Math.max(45, first * 1.5)) ? Math.ceil(all) : first;
}
// A test that started on the newest part says so, under its heading. Once the older part is in, a test nobody has started yet takes it
// by itself; one that has started is never changed: it gets a button.
const rpTouched = () => !rp.sim || rp.playing || rp.again || rp.sim.i >= rp.sim.start || !!rp.sim.pending;
function rpOlderHtml() {
  const d = rp.data; if (!d || !d.short || !rp.sim || rpdOn(rp.cfg)) return '';   // picked dates: all of them are in already
  const from = rpDate(rp.sim.b.t[rp.sim.start], '1D'), O = d.older || {}, btn = (t) => `<button data-rpa="older" class="wm-sec" style="min-height:44px;margin-top:6px">${t}</button>`;
  if (!O.ok && !O.bad && rpPhone()) return `<div class="rp-any" role="status">${rpNotice(`Newest prices first. Older ones: <span id="rp-older-f">${Math.round((O.f || 0) * 100)}%</span>`, `This test starts on ${from}. The older prices are still loading.`)}</div>`;
  return `<p class="rp-any" role="status">${O.ok ? `<b>The older prices are in.</b> This test starts on ${from}. ${btn('Load the longer test')}` : O.bad ? `<b>The older prices couldn't be loaded,</b> so this test only starts on ${from}. ${btn('Try again')}`
    : `<b>Newest prices first.</b> This test starts on ${from}. Older ones are still loading… <span id="rp-older-f">${Math.round((O.f || 0) * 100)}%</span>`}</p>`;
}
function rpOlderDraw() { const el = $('rp-older'); if (el) el.innerHTML = rpOlderHtml(); }
function rpOlderWatch(d) {
  if (!d.short) return; const here = () => rp.data === d && !!rp.sim; d.older = {};
  d.short.until(0, (f) => { d.older.f = f; const el = here() && $('rp-older-f'); if (el) el.textContent = `${Math.round(f * 100)}%`; })
    .then(() => { d.older.ok = true; if (!here()) return; rpOlderDraw(); if (!rpTouched()) rpLoadOlder(); }, () => { d.older.bad = true; if (here()) rpOlderDraw(); });
}
// One test, or two side by side, from a copy of the settings: nothing here touches what's on screen.
async function rpMake(c, sym, days, say = () => {}, onFrac = () => {}, quiet = false) {
  const cache = new Map(), opt = { days, quiet }, rest = (d) => new Promise((r) => setTimeout(r, 30, d));   // quiet: worked out in the background (js/08m), with pauses, and not a token you just used
  const load = (token, tf, unit, progress) => {
    const key = [token, tf, unit].join('/');
    if (!cache.has(key)) { const p = (BT_TOKENS[token].any ? btaLoad : btLoad)(token, tf, unit, progress, opt); cache.set(key, quiet ? p.then(rest) : p); }
    return cache.get(key);
  };
  const m = await rpPrepare(sym, c, c.strat, load, say, onFrac); m.second = null;
  if (c.against) {
    // Hidden manual overrides must not leak from a preset that ignores them.
    const settings = m.sim.S.split || m.sim.S.pair
      ? {...c, stopPct:0, tpPct:0, sizing:{mode:'all'}} : c;
    const other = await rpPrepare(sym, settings, c.against, load, say, onFrac);
    [m.sim, m.second] = rpAlign(m.sim, other.sim);
  }
  return m;
}
// A failed load in plain words. own: a sentence we wrote about this token or these settings (loading again won't change it); net: the connection
function rpErrSay(e) {
  const m = String(e?.message || e), own = e?.young != null || ((e?.name || 'Error') === 'Error' && /^[A-Z0-9].*\.$/s.test(m));
  if (own) return { own, net: false, text: m, short: e.dates ? 'not on these dates' : m };
  if (/^history file missing/.test(m)) return { own: false, net: false, text: "The price history isn't on the website right now. That's our side, not your phone. Press Load again in a few minutes.", short: "couldn't be loaded" };
  const net = /fetch|network|load failed|HTTP|abort|time(d )?.?out/i.test(`${e?.name} ${m}`);
  return { own: false, net, text: net ? "Couldn't download the candles: check your connection and press Load again." : 'Something went wrong while loading this test. Press Load again. If it keeps happening, try another token.', short: "couldn't be loaded" };
}
function rpShow(c, sym, { sim, second, d, unit, startBal, want, late }) {
  rp.sim = sim; rp.second = second; rp.data = d; rp.tok = c.t; rp.sym = BT_TOKENS[sym].name || sym;
  rp.label = `${BT_TOKENS[sym].name || sym}/${unit === 'usd' ? 'USD' : 'PLS'}${BT_TOKENS[sym].away ? ` on ${BT_TOKENS[sym].away.dex}` : ''} · ${{ '15m': '15 min', '1h': '1 hour', '4h': '4 hour', '1D': 'daily' }[c.tf]} · ${RP_STRATS[c.strat].name.split(' (')[0]}`;
  rp.again = false; rp.fx = []; rp.flash = null; rp.shownEnd = false; rp.pan = 0; rp.hover = null; rp.eqCache = null; rp.eqRange = null;
  const pre = sym === 'PLS' && c.q === 'pls' ? 'PLS priced in PLS is always 1, so PLS is shown in dollars. ' : '';
  const h = rp.sim.hold, slipNote = h ? ` A ${rpAmt(startBal, unit)} buy at the start ${h.buy.known ? `loses ${h.buy.impact.toFixed(2)}% to slippage` : 'has no pool data yet (fee only)'}, plus ${d.fee ? `the ${btxFees(BT_TOKENS[sym].away, h.buy.hops)}` : `the 0.29% fee${h.buy.hops > 1 ? ' on each of the 2 swaps' : ''}`}.` : '';
  const lastT = rp.sim.bars[rp.sim.bars.length - 1].time, upTo = c.end > 0 || rpdOn(c) ? ` This ${c.strat === 'manual' ? 'round' : 'test'} ends on ${rpDate(lastT, '1D')}.` : ` Candles up to ${rpDate(lastT, c.tf)}.`;
  const stale = d.recentOk === false ? ' The newest hours couldn\'t be loaded from the server just now, so the ' + (d.any ? 'dollar prices end' : 'chart ends') + ' at the last verified day.' : '';
  const young = rp.young && rp.young.t === c.t && rp.young.now.tf === c.tf && rp.young.now.strat === c.strat ? rp.young.say + ' ' : '';
  const thin = late ? `Its pool was too small for ${rpAmt(startBal, unit)} at first, so the test starts on ${rpDate(late, c.tf)}. ` : '';
  rp.note = (young + thin).trim(); rp.noteShort = young ? `Too new for daily candles: uses ${c.tf === '4h' ? '4-hour' : '1-hour'} ones` : 'Starts later: its pool was tiny at first'; rp.msg = pre + (!late && !d.short && rp.sim.bars.length - rp.sim.start < want && want !== Infinity ? d.part ? `${rpPartSay(d.bars[0].time)}, so the replay is shorter than asked.` : `Only ${rp.sim.bars.length - rp.sim.start} candles of history exist for this, so the replay is shorter than asked.` : 'Ready.') + upTo + stale + slipNote + ' Press ▶ Play.';
}
async function rpLoad() {
  clearTimeout(rp.autoT);
  // the settings swapped in for a very new token go back when another token is picked
  if (rp.young && rp.young.t !== rp.cfg.t) { const y = rp.young; rp.young = null; if (rp.cfg.tf === y.now.tf && rp.cfg.strat === y.now.strat) { Object.assign(rp.cfg, y.was); rpSaveCfg(); } }
  const c = rp.cfg, sym = btSymOf(c.t), any = !!(sym && BT_TOKENS[sym].any), job = rp.job = (rp.job || 0) + 1;   // a newer load wins
  rp.second = null;
  if (!rpAlternatives(c, sym).includes(c.against)) c.against = '';
  rp.loading = true; rp.note = ''; rp.msg = any ? 'Loading price history…' : 'Loading verified candles…'; rp.loadFrac = 0; rp.failed = false; rp.sim = null; rpPause(); rpRender();
  try {
    const say = (txt) => { if (job !== rp.job || !rp.loading) return; rp.msg = txt; const m = $('rp-msg0'); if (m) m.textContent = txt; };
    const onFrac = (f) => { if (job !== rp.job) return; rp.loadFrac = f; const pb = $('rp-loadbar'); if (pb) pb.style.width = `${(f * 100).toFixed(0)}%`; const lb = $('rp-loadbtn'); if (lb) lb.textContent = `Loading ${any ? 'price history' : 'verified candles'}… ${Math.round(f * 100)}%`; };
    const mine = JSON.parse(JSON.stringify(c)), m = await rpMake(mine, sym, rpFirstDays(mine), say, onFrac);
    if (job !== rp.job) return;
    c.end = mine.end; rpShow(c, sym, m); rpRiskLoad(c.t);
  } catch (e) { if (job !== rp.job) return; rp.failed = true;
    const plan = e.young != null && any ? rpYoungPlan(c, e.young) : null;
    if (plan) {
      const from = RP_STRATS[c.strat].name.split(' (')[0], swap = plan.strat !== c.strat, was = rp.young && rp.young.t === c.t ? rp.young.was : { tf: c.tf, days: c.days, strat: c.strat, params: { ...c.params } };
      rp.young = { t: c.t, was, now: plan, say: `${e.part ? `Only the last ${Math.floor(e.young)} days are read from ${BT_TOKENS[sym].away.dex}: too few` : `${BT_TOKENS[sym].name} ${BT_TOKENS[sym].away ? `has only ${Math.floor(e.young)} days of trading on ${BT_TOKENS[sym].away.dex}` : `is only ${Math.floor(e.young)} days old`}: too new`} for daily candles, so this uses ${plan.tf === '4h' ? '4-hour' : '1-hour'} candles${swap ? ` and ${RP_STRATS[plan.strat].name.split(' (')[0]} (${from} needs daily ones)` : ''}.` };
      c.tf = plan.tf; c.days = 0; c.against = ''; if (swap) { c.strat = plan.strat; c.params = { ...RP_STRATS[plan.strat].params }; }
      rpSaveCfg(); return rpLoad();
    }
    const E = rpErrSay(e); if (E.own) rp.failed = e.dates ? 'dates' : 'token';
    rp.msg = (e.dates && rp.young && rp.young.t === c.t ? `${rp.young.say} ` : '') + E.text + (E.net && any && BT_TOKENS[sym].away ? ' The part already read is kept, so it carries on from there.' : E.net && !any ? ' (Charts you loaded before still work offline.)' : ''); }
  rp.loading = false; rpRender(); if (rp.sim) rpOlderWatch(rp.data); rpNextGo();
}
// The same test with the older part added. Swapped in only if nobody has started the one on screen by then.
async function rpLoadOlder() {
  const d = rp.data, job = rp.job, c = rp.cfg, sym = btSymOf(c.t), mine = JSON.parse(JSON.stringify(c));
  const m = await rpMake(mine, sym, 0).catch(() => null); if (job !== rp.job || rp.data !== d) return;
  if (!m || rpTouched() || JSON.stringify(mine) !== JSON.stringify(c)) return rpOlderDraw();
  rpShow(c, sym, m); const n = $('rp-note'); if (n) n.innerHTML = rpNoteHtml(); rpBuildPanel();
}
function rpPlay() { if (!rp.sim || rp.sim.done) return; rp.playing = true; rp.last = performance.now(); rp.acc = 0; rpUpdate(); }
function rpPause() { rp.playing = false; if (rpOpen()) rpUpdate(); }
// One animation loop while the machine is open: moves the replay on at the chosen speed and redraws the chart.
function rpLoop() {
  cancelAnimationFrame(rp.raf); clearTimeout(rp.idle);
  const tick = (now) => {
    if (!rpOpen()) return;
    if (rp.playing && rp.sim) {
      rp.acc += Math.min(0.25, (now - rp.last) / 1000) * RP_SPEEDS[rp.speed]; rp.last = now;
      const n = Math.floor(rp.acc);
      if (n > 0) { rp.acc -= n; rpAdvance(n); }
      if (rp.sim.done) { rp.playing = false; rpUpdate(); }
    } else rp.last = now;
    // draw only when something changed or is moving (saves battery on phones)
    const busy = rp.playing || rp.dirty || rp.fx.length || rp.flash || rp.scaleMoving;
    if (busy && rp.sim) { rp.dirty = false; rpDraw(now); }
    if (busy) rp.raf = requestAnimationFrame(tick);
    else rp.idle = setTimeout(() => { rp.raf = requestAnimationFrame(tick); }, 100);   // nothing moving: ten looks a second, not sixty (a phone's battery)
  };
  rp.raf = requestAnimationFrame(tick);
}
const rpCalm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;   // asked for less movement
// Going in, or getting all the way out. Not a resize of something already held. (pure)
function rpEventBig(s, e) {
  if (!e.split) return !e.adj;
  if (e.side === 'sell') return e.share === 0;
  const k = s.events.indexOf(e), was = s.events[k - 1]; return !was || was.share === 0;
}
function rpAdvance(n) {
  const s = rp.sim; if (!s) return;
  const before = s.events.length;
  for (let k = 0; k < n && !s.done; k++) rpStepBoth(s, rp.second);
  const now = performance.now();
  rp.grow = now; rp.dirty = true;
  const ev = s.events.slice(before);
  // animations for the trades that just happened (only the last few when jumping far ahead)
  for (const e of ev.slice(-6)) {
    rp.fx.push({ k: 'pop', i: e.i, side: e.side, t0: now });
    const lift = rp.fx.filter(f => f.k === 'pnl' && now - f.t0 < 1700 && Math.abs(f.i - e.i) < 8).length * 20;   // stack labels that would overlap
    if (e.adj) continue;
    if (e.sw) continue;   // HEX ⇄ eHEX: the sell half of a switch; the buy half shows it
    if (s.S.pair && e.side === 'buy') { rp.fx.push({ k: 'pnl', i: e.i, px: s.b.l[e.i], lift, text: `⇄ ${rpName(e.sym)}`, col: e.alt ? '#f472b6' : '#19e6ff', t0: now }); continue; }
    if (e.split) { if (e.side === 'sell' && e.share === 0) rp.fx.push({ k: 'pnl', i: e.i, px: e.px, lift, text: rpPct(e.pct), col: e.pct > 0 ? '#00f59b' : '#ff2e6e', t0: now }); continue; }   // split: only when it's fully out
    if (e.side === 'sell') rp.fx.push({ k: 'pnl', i: e.i, px: e.px, lift, text: rpPct(e.pct), col: e.pct > 0 ? '#00f59b' : '#ff2e6e', t0: now });
    else rp.fx.push({ k: 'pnl', i: e.i, px: e.px, lift, text: 'BUY', col: '#19e6ff', t0: now });
  }
  if (ev.length) {
    const e = ev[ev.length - 1];
    const big = ev.filter((x) => rpEventBig(s, x)).pop(), slow = n <= 40 && !(rp.playing && RP_SPEEDS[rp.speed] > 10);   // faster than that, a card is over before it can be read and covers the candles
    if (!slow) rpHideToast(); else if (big || !rp.playing) rpSwapToast(big || e);   // Trend Score resizes almost daily: the list below has every swap, the chart only marks going in and getting out
    if (slow && big && !rpCalm() && !(rp.flash && now - rp.flash.t0 < 500)) rp.flash = { col: big.side === 'buy' ? '25,230,255' : big.pct > 0 ? '0,245,155' : '255,46,110', t0: now };
    if (n < 50) rpChime(e.side === 'buy' ? 'buy' : e.adj || e.split ? 'trim' : e.pct > 0 ? 'win' : 'loss');
    const px = (v) => rpPx(v, s.cfg.unit), f = e.swFrom != null ? s.events[e.swFrom] : null;
    rp.msg = s.S.pair && e.side === 'buy'
      ? `${rpDate(s.b.t[e.i], rp.cfg.tf)}: ⇄ ${f ? `Switched: sold ${rpTok(f.qty)} ${rpName(f.sym)} for ${rpAmt(f.got)} (${rpPct(f.pct)} on that holding), bought` : 'Bought'} ${rpTok(e.qty)} ${rpName(e.sym)}${f ? '' : ` for ${rpAmt(e.spent)}`} · ${e.why}.`
      : e.split
      ? `${rpDate(s.b.t[e.i], rp.cfg.tf)}: ${e.side === 'buy' ? (e.share > 0.999 ? '▲ All in' : '▲ Added') : e.share === 0 ? '▼ Sold the rest' : '▼ Trimmed'}: now ${(e.share * 100).toFixed(0)}% of your money in ${rp.sym} (${e.why}). ${e.spent ? `Bought ${rpTok(e.qtyIn)} ${rp.sym} for ${rpAmt(e.spent)}` : ''}${e.spent && e.got ? ', ' : ''}${e.got ? `sold ${rpTok(e.qtyOut)} ${rp.sym} for ${rpAmt(e.got)}` : ''} at ${px(e.px)}; ${rpCostTxt(e)}${e.known && e.spent && e.got ? ' (buys and sells at the same moment cancel out: only the difference is swapped)' : ''}.`
      : e.side === 'buy'
      ? `${rpDate(s.b.t[e.i], rp.cfg.tf)}: ▲ ${e.adj ? 'Topped up' : 'Bought'} ${rpTok(e.qty)} ${rp.sym} for ${rpAmt(e.spent)}${e.frac != null && e.frac < 0.999 ? ` (${(e.frac * 100).toFixed(0)}% of your balance)` : ''} · ${e.why}.`
      : e.adj ? `${rpDate(s.b.t[e.i], rp.cfg.tf)}: ▼ Trimmed: sold ${rpTok(e.qty)} ${rp.sym} for ${rpAmt(e.got)} (size target ${(e.frac * 100).toFixed(0)}%) · ${e.why}.`
      : `${rpDate(s.b.t[e.i], rp.cfg.tf)}: ▼ Sold ${rpTok(e.qty)} ${rp.sym} for ${rpAmt(e.got)}: ${e.pnl >= 0 ? '+' : ''}${rpAmt(e.pnl)} (${rpPct(e.pct)}${s.cfg.sizing && s.cfg.sizing.mode !== 'all' ? ` on what went in, ${rpPct(s.trades[s.trades.length - 1].acct)} on your whole balance` : ''}) · ${e.why}.`;
  } else if (s.pending && n === 1) rp.msg = `Decision at this close: ${s.pending.side.toUpperCase()} (${s.pending.why}). It fills at the next candle's open.`;
  if (s.done) rpFull(false);   // the result is below the chart
  if (s.done) rp.msg = `Finished. Here's how it did against just holding ${rp.sym}${s.cfg.unit === 'pls' ? ' and just keeping your PLS' : ''}.`;
  rpUpdate();
}
// buy: two quick rising notes · sold up: a bright rising chord · sold down: two falling notes · resize: one soft note
function rpChime(kind) {
  const N = { buy: [[587, 0], [880, 0.07]], win: [[659, 0], [831, 0.06], [988, 0.12]], loss: [[440, 0], [330, 0.09]], trim: [[523, 0]] }[kind] || [[660, 0]];
  for (const [f, d] of N) setTimeout(() => rpBeep(f, kind === 'trim' ? 0.04 : 0.06), d * 1000);
}
let rpAudio = null;
function rpBeep(freq, vol = 0.07) {
  if (!rp.sound) return;
  try {
    rpAudio = rpAudio || new (window.AudioContext || window.webkitAudioContext)();
    const o = rpAudio.createOscillator(), g = rpAudio.createGain(), t = rpAudio.currentTime;
    o.type = 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 1.25, t + 0.12);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(rpAudio.destination); o.start(t); o.stop(t + 0.24);
  } catch (_) {}
}

// ---------- layout ----------
const rpNoteHtml = () => (rp.note && rp.sim ? `<div class="rp-any" role="status">${rpNotice(rpEsc(rp.noteShort), rpEsc(rp.note))}</div>` : '');
// A notice above the chart. On a phone: one line, the rest one tap away, so the chart stays on the first screen.
const rpPhone = () => typeof matchMedia === 'function' && matchMedia('(max-width: 640px)').matches;
const rpNotice = (short, text) => (rpPhone() ? `<details class="rp-tap"><summary><span>${short}</span><i>Why?</i></summary>${text}</details>` : text);
// The intro on phones: one line, the rest one tap away (wider screens show .how-intro). A shared test says so in full.
function rpHelloHtml() {
  const c = rp.cfg, sym = rpEsc(rpName(btSymOf(c.t))), shared = rp.shared && rp.shared === rpCfgText(c);
  if (c.strat !== 'manual' && shared) return `<p class="rp-hello">${rp.sharedAll ? `<b>You opened a shared test:</b> every strategy on ${sym}, with pretend money on real past prices. The results are below.` : '<b>You opened a shared test:</b> pretend money on real past prices. The result is below. Press <b>Play</b> to watch it trade.'}</p>`;
  const [short, text] = c.strat === 'manual' ? ['Can you beat just holding?', `<b>Practise with pretend money</b> on a random stretch of ${sym}'s real past. Press <b>Play</b>, then tap <b>Buy</b> and <b>Sell</b> when you think it's right.`]
    : ['Would it have beaten just holding?', 'Replay real past prices with <b>pretend money</b>, one candle at a time. Press <b>Play</b> to watch, or <b>Result</b> to skip to the answer. Fees and slippage are included, and the strategy never sees what comes next.' + `<br><b>${rpEsc(RP_STRATS[c.strat].name.split(' (')[0])}:</b> ${rpEsc(RP_STRATS[c.strat].help.replace(/\{(\w+)\}/g, (_, k) => c.params[k] ?? RP_STRATS[c.strat].params[k]))}`];
  return `<details class="rp-hello rp-tap"><summary><span>${short}</span><i>How it works</i></summary>${text}</details>`;
}
// Every test in this window as the question it answers, for someone who doesn't know the names. Each opens the same place as its button.
const RP_ASK = [['tmt-new', 't', 'I have a trade in mind. How did it do before?', 'Your own buy, target and stop'], ['tmt-new', 'w', 'Buy a bit every week, or all at once?', 'Buy weekly'], ['tmt-new', 's', 'Stake my HEX, hold it or trade it?', 'Stake it'], ['tmt-new', 'c', 'Would copying a wallet have worked?', 'Copy a wallet'],
  ['compare', '', 'Which strategies beat just holding?', 'Compare'], ['fd-new', '', 'Can a better strategy be found?', 'Find a strategy'], ['bc-new', '', 'It bounced off a new low. What came next?', 'Bounce check'], ['preset', 'manual', 'Could I do better myself?', 'Practise']];
const rpAskHtml = () => `<details class="rp-ask"><summary>What do you want to find out?</summary>${RP_ASK.map(([a, v, q, n]) => `<button data-rpa="${a}" ${a === 'tmt-new' ? `data-ask="${v}"` : v ? `data-v="${v}" data-keep` : ''}><b>${q}</b><span>${n}</span></button>`).join('')}</details>`;
const RP_RANK = { held: 0, cut: 0, part: 1, weak: 2, none: 3 };   // strategy cards: best tested first. cut: no tick, it cut losses but isn't proven to win
function rpRender() {
  if (rp.mt && $('tmt-out')) return;   // "Test my trade" is open: everything else is hidden, and a redraw would take the keyboard away mid-number
  const el = $('rp-modal'); if (!el) return;
  const c = rp.cfg, S = RP_STRATS[c.strat], toks = rpTokens();
  const sel = (k, opts, cur) => `<select data-rp="${k}" ${rp.loading ? 'disabled' : ''}>${opts.map(([v, t]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const PL = { n: ['Average (candles)', 2, 400], fast: ['Fast EMA', 2, 400], slow: ['Slow EMA', 2, 400], low: ['Buy under', 2, 98], high: ['Sell over', 2, 98], p: ['Average (candles)', 2, 400], confirm: ['Confirm (candles)', 1, 10], regime: ['PLS average (days, 0 = off)', 0, 120], trail: ['Trailing stop (× ATR, 0 = off)', 0, 20] };
  const paramIn = Object.keys(S.params).map(k => `<label>${(PL[k] || [k])[0]} <input data-rp="p.${k}" type="number" min="${(PL[k] || [, 2])[1]}" max="${(PL[k] || [, , 400])[2]}" value="${c.params[k] ?? S.params[k]}"></label>`).join('');
  const TT = { held: ['✓', 'Held up in our own tests. Yours may differ'], cut: ['●', ''], part: ['●', 'Mixed in our own tests'], weak: ['⚠', 'Weak in our own tests'], none: ['●', 'Your own trading'] }, tt = S.tested ? [TT[S.tested[0]][0], S.tested[2] || TT[S.tested[0]][1]] : null;
  el.innerHTML = `<div class="wm-card how-card rp-card">
    <div class="how-head"><h2>${ico('backtest')} Backtest Machine</h2><button data-rp-close class="how-x" aria-label="Close">✕</button></div>
    <p class="how-intro ${rp.sim ? 'rp-intro-min' : ''}">Replays the real chart <b>one candle at a time</b>. The strategy (or you) decides at each candle's close <b>without seeing what comes next</b>; trades fill at the next candle's open, paying the real fee and slippage for your trade size. At the end: did it beat simply holding?</p>
    ${rpHelloHtml()}
    <div class="rp-risk" data-short>${rpRiskHtml(true)}</div>
    <div id="rp-note">${rpNoteHtml()}</div>
    ${rpHeldHtml()}${rpEndNoteHtml()}
    <details class="rp-setupbox ${rp.sim ? 'has-sim' : ''}" ${(rp.setOpen ?? (!rp.sim && !rp.loading)) ? 'open' : ''}><summary>Token, strategy and settings <span class="rp2-sumchips">${[BT_TOKENS[btSymOf(c.t)] ? (BT_TOKENS[btSymOf(c.t)].name || btSymOf(c.t)) : '', c.q === 'pls' ? 'in PLS' : 'in dollars', { '15m': '15 min', '1h': '1 hour', '4h': '4 hours', '1D': 'daily' }[c.tf], rpPeriodName(c), S.name.replace(/ \(.*\)$/, ''), rpAmt(c.size[c.q], c.q)].map((x) => `<i>${rpEsc(x)}</i>`).join('')}</span></summary>
    <div class="rp2-presets">${Object.entries(RP_PRESETS).map(([k, P]) => `<button data-rpa="preset" data-v="${k}" class="rp2-preset" ${rp.loading ? 'disabled' : ''}><b>${P.label}</b><span>${rpEsc(P.sub)}</span></button>`).join('')}<button data-rpa="compare" class="rp2-preset" ${rp.loading || (rp.cmp && rp.cmp.running) ? 'disabled' : ''}><b>Compare strategies</b><span>Every strategy on this token</span></button>${rpdCrashHtml(c)}</div>
    <div class="rp2-set">
      <section><h4>Market</h4>
        <div class="rp2-chipl">Token</div>
        <input id="rp-tokq" class="rp-tokq" type="search" autocomplete="off" maxlength="60" placeholder="Search any token, or paste 0x…" aria-label="Find any PulseChain token to backtest" ${rp.loading ? 'disabled' : ''}><div id="rp-tokres" class="rp-tokres"></div>
        <div class="rp2-chips">${toks.map((x) => `<button data-rpa="set" data-k="t" data-v="${x.a}" class="rp2-tchip ${x.a === c.t ? 'on' : ''}" ${rp.loading || (S.only && !S.only.syms.includes(x.key)) ? 'disabled' : ''} ${S.only && !S.only.syms.includes(x.key) ? `title="This strategy is for ${S.only.syms.map(rpName).join(' and ')} only"` : ''}>${typeof tokenLogoHtml === 'function' ? tokenLogoHtml(x.a, 18, x.sym) : ''}${rpEsc(x.sym)}</button>`).join('')}</div>
        <div class="rp2-chipl">Trade in</div>
        <div class="rp2-seg">${[['pls', 'PLS', 'out of a trade you hold PLS'], ['usd', 'Dollars', 'out of a trade you hold dollars']].map(([v, l, t]) => `<button data-rpa="set" data-k="q" data-v="${v}" class="${c.q === v ? 'on' : ''}" title="${S.only && S.only.unit !== v ? 'This strategy is tested in PLS only' : t}" ${rp.loading || (S.only && S.only.unit !== v) ? 'disabled' : ''}>${l}</button>`).join('')}</div>
        <div class="rp2-chipl">Candles</div>
        <div class="rp2-seg">${[['15m', '15 min'], ['1h', '1 hour'], ['4h', '4 hours'], ['1D', '1 day']].map(([v, l]) => { const no = S.tfs && !S.tfs.includes(v); return `<button data-rpa="set" data-k="tf" data-v="${v}" class="${c.tf === v ? 'on' : ''}" ${no || rp.loading ? 'disabled' : ''} title="${no ? 'This strategy is daily only, as tested' : ''}">${l}</button>`; }).join('')}</div>${S.tfs ? '<p class="lg-dim rp-tfnote">This strategy only runs on daily candles.</p>' : ''}
        <div class="rp2-chipl">Replay the last</div>
        <div class="rp2-seg wrap">${RP_PERIODS[c.tf].map(([l, d]) => `<button data-rpa="set" data-k="days" data-v="${d}" class="${c.days === d && !rpdOn(c) ? 'on' : ''}" ${rp.loading ? 'disabled' : ''}>${l}</button>`).join('')}${c.strat === 'manual' ? '' : `<button data-rpa="rpd-open" class="${rpdOn(c) ? 'on' : ''}" ${rp.loading ? 'disabled' : ''}>Pick dates</button>`}</div><div id="rpd">${rpdHtml(c)}</div>
      </section>
      <section><h4>Strategy</h4><div class="rp2-fields">
        <div class="rp-full rp2-scards">${Object.entries(RP_STRATS).sort((x, y) => RP_RANK[x[1].tested?.[0]] - RP_RANK[y[1].tested?.[0]]).map(([k, v]) => { const b = v.tested ? { held: '✓', cut: '●', part: '●', weak: '⚠', none: '●' }[v.tested[0]] : ''; return `<button data-rpa="set" data-k="strat" data-v="${k}" class="rp2-scard ${c.strat === k ? 'on' : ''}" ${rp.loading ? 'disabled' : ''}><b>${b} ${rpEsc(v.name.split(' (')[0])}</b>${v.name.includes(' (') ? `<span>${rpEsc(v.name.split(' (')[1].replace(/\)$/, ''))}</span>` : ''}</button>`; }).join('')}</div>
        <label class="rp-full">Compare on this chart ${sel('against', [['', 'Off'], ...rpAlternatives(c, btSymOf(c.t)).map(k => [k, RP_STRATS[k].name.split(' (')[0]])], c.against)}</label>
        ${c.against ? '<p class="rp-full rp2-help">Both start together with the same balance. The second one uses its default numbers.</p>' : ''}
        ${paramIn ? `<div class="rp-params rp-full">${paramIn}</div>` : ''}
        <p class="rp-full rp2-help">${rpEsc(S.help.replace(/\{(\w+)\}/g, (_, k) => c.params[k] ?? S.params[k]))}</p>
        ${tt ? `<details class="rp-full rp-tested rp-t-${S.tested[0] === 'cut' ? 'part' : S.tested[0]}"><summary><b>${tt[0]} ${tt[1]}</b></summary>${rpEsc(S.tested[1])}${(c.tf === '15m' || c.tf === '1h') && c.strat !== 'manual' ? ' <b>On ' + c.tf + ' candles every tested strategy lost to costs.</b>' : ''}</details>` : ''}
      </div></section>
      <section><h4>Money</h4><div class="rp2-fields">
        <label>Starting balance ${sel('size', RP_SIZES[c.q].map((v) => [v, rpAmt(v, c.q)]), c.size[c.q])}</label>
        ${S.pair ? `<p class="rp-full rp-tested ${c.size.pls >= 1e8 ? 'rp-t-weak' : 'rp-t-held'}"><b>${c.size.pls >= 1e8 ? '⚠ ' : ''}Trade size matters here.</b> The eHEX pool is thin, so big switches lose a lot to slippage. What Strategy Lab 2 found with real slippage (HEX held at the end, compared with just holding HEX): ${RP_PAIR.SIZES.map(([v, x]) => `${rpAmt(v, 'pls')} ${x}`).join(' · ')}.${c.size.pls >= 1e9 ? ' <b>At this size it lost.</b>' : c.size.pls >= 1e8 ? ' <b>At this size most of the edge goes on slippage.</b>' : ''}</p>` : ''}
        ${S.split || S.pair ? '' : (() => { const Z = c.sizing; return `<label>How much goes in each trade ${sel('sz-mode', Object.entries(RP_SIZING).map(([k, v]) => [k, v.name]), Z.mode)}</label>
        ${Z.mode === 'fixed' ? `<label>Share ${sel('sz-pct', [[25, '25%'], [50, '50%'], [75, '75%']], Z.pct)}</label>` : ''}`; })()}
        ${S.split || S.pair ? '' : `<label>Stop-loss ${sel('stopPct', RP_STOPS.map((v) => [v, v ? `−${v}%` : 'none']), c.stopPct)}</label>
        <label>Take-profit ${sel('tpPct', RP_TARGETS.map((v) => [v, v ? `+${v}%` : 'none']), c.tpPct)}</label>`}
        ${S.pair ? '<p class="rp-full rp2-help">Always all in: your whole balance is in HEX or eHEX, so there\'s no separate size, stop-loss or take-profit. "Just holding" means holding the chart token the whole time.</p>' : S.split ? '<p class="rp-full rp2-help">This strategy sizes itself (the share of its versions that are in), so there\'s no separate size, stop-loss or take-profit.</p>' : (() => { const Z = c.sizing, M = RP_SIZING[Z.mode] || RP_SIZING.all; return `${M.dyn ? `<label class="rp-check rp-full"><input type="checkbox" data-rp="sz-adj" ${Z.adjust ? 'checked' : ''} ${rp.loading ? 'disabled' : ''}> Adjust while in the trade (top up or trim when the size target moves 10 points or more)</label>` : ''}
        ${M.help ? `<p class="rp-full rp2-help">${rpEsc(M.help)}${M.tested ? ` <b>Tested:</b> ${rpEsc(M.tested)}` : ''}</p>` : ''}`; })()}
        <p class="rp-full rp2-help"><b>Costs included:</b> ${S.pair ? 'each switch is two swaps: HEX → PLS → eHEX (or back) through the HEX/WPLS and eHEX/WPLS PulseX pools, with the 0.29% fee on each' : rpEsc(rpRouteTxt(btSymOf(c.t), c.q))}. Slippage comes from the pool's real size, so bigger trades lose more.${c.q === 'usd' && c.size.usd >= 10000 ? ' <b>At this size the test is harsher than real life:</b> all of it goes through one dollar pool, where a swap app would split it over several.' : ''}</p>
        <label class="rp-check rp-snd-set rp-full"><input type="checkbox" data-rp="sound" ${rp.sound ? 'checked' : ''}> Sound on trades</label>
      </div></section>
    </div>
    <p class="rp2-help rp2-est">${(() => { const n = rpdOn(c) || c.days ? Math.round((rpdOn(c) ? c.to + 86400 - c.from : c.days * 86400) / getTimeframeSeconds(c.tf)) : null, sp = RP_SPEEDS[rp.speed]; return `Changes load by themselves. ${n ? `About ${n.toLocaleString('en-GB')} candles: ${rpDur(n / sp)} to watch at ${sp} a second` : 'All history'}, or jump to the end any time.`; })()}</p>
    <button data-rpa="${rp.sim ? 'go' : 'load'}" id="rp-loadbtn" class="${rp.sim ? 'wm-pri' : 'wm-sec'} rp-load" ${rp.loading ? 'disabled' : ''}>${rp.loading ? `Loading verified candles… ${Math.round((rp.loadFrac || 0) * 100)}%` : rp.sim ? '▶ Start the replay' : '↻ Load again'}</button></details>
    <p id="rp-msg0" class="rp-msg ${rp.sim ? 'hidden' : ''}">${rpEsc(rp.msg)}</p>
    ${rp.failed && !rp.loading && !rp.sim ? rp.failed === 'dates' ? rpdFailHtml() : rp.failed === 'token' ? '<button data-rpa="settings" class="wm-pri rp-load rp-again">Choose another token</button>' : '<button data-rpa="load" class="wm-pri rp-load rp-again">↻ Load again</button>' : ''}
    ${rp.loading ? `<div class="rp-prog rp-loadprog"><i id="rp-loadbar" style="width:${((rp.loadFrac || 0) * 100).toFixed(0)}%"></i></div>` : ''}
    <div id="rp-mytrade"></div>
    <div id="rp-finder"></div>
    <div id="rp-bounce"></div>
    <div id="rp-compare"></div>
    <div id="rp-panel"></div>
    <div id="rp-saved"></div>
    <details class="rp-how"><summary>How is this a fair test?</summary>
      <ul><li><b>No peeking:</b> at each candle the strategy only sees that candle and the ones before it. Future candles aren't even drawn. (A built-in check proves changing future candles never changes an earlier decision.)</li>
      <li><b>Realistic fills:</b> a decision made at a candle's close is filled at the next candle's open, like a real swap placed then.</li>
      <li><b>Costs:</b> every buy and sell pays PulseX's 0.29% fee on each swap, plus slippage worked out from the pool's real reserves (x·y = k) for your trade size, using the reserves of the last finished hour (known at that time). The formula matches real PulseX swaps exactly. A token that mostly trades on Liberty, 9mm or 9inch is tested in its pool there, with that pool's own fee. It assumes the whole trade goes through the token's main pool; a router splitting across pools can sometimes do a little better.</li>
      <li><b>Prices:</b> PLS, PLSX, HEX, INC, eHEX and PRVX use candles built from every recorded swap. Tokens that mostly trade on another exchange use every swap in their main pool there, for up to 6 months (from the first day for the best-known ones). Other tokens use PulseX's hourly record of their biggest PLS pool, so highs, lows and stops are approximate. If a token keeps a cut of every trade, the rate measured on its recent trades is taken off too.</li>
      <li><b>Stops:</b> checked against each candle's lowest price. What happened inside a candle isn't known, so a stop counts as sold at the stop price, or at the open if the candle opened below it. In a crash a real sale can be much worse: when that would change the result, the result says by how much. If a candle could have hit both the stop and the target, it counts the stop. A normal PulseX swap doesn't sell for you when a price is reached: you have to be there.</li>
      <li><b>Worst drop</b> is measured the same way for you and for just holding: from each high to the lowest point after it, at each candle's close, starting from the same money.</li>
      <li><b>Trend strategies</b> (Trend Score, Slow trend + PLS filter) take their signals from the token's dollar chart and PLS's own dollar price, exactly as in the Strategy Lab.</li>
      <li><b>HEX ⇄ eHEX</b> re-picks its settings every 91 days from earlier days only. Each switch is priced as two real swaps through both pools.</li>
      <li><b>Settings are fixed before it starts</b>, so it can't be tuned to the answer. A strategy that looks great on one token or period may fail on another: try a few. Past results don't predict the future.</li></ul></details>
    <p class="how-foot">Pretend money, past prices. Not financial advice. <button data-adv data-rpa="lab" class="lg-link">Advanced: AI walk-forward lab</button></p></div>`;
  rpBuildPanel(); fdRender(); bcRender(); tmtRender(); rpRenderCompare(); rpRenderSaved();
  el.querySelector('.rp-setupbox > summary')?.addEventListener('click', (ev) => { rp.setOpen = !ev.currentTarget.parentElement.open; });   // stays the way YOU left it (a toggle event also fires when it's drawn open)
}
function rpBuildPanel() {
  const el = $('rp-panel'); if (!el) return;
  const s = rp.sim;
  if (!s) { el.innerHTML = ''; return; }
  $('rp-msg0')?.classList.add('hidden');
  const manual = rp.cfg.strat === 'manual', pls = s.cfg.unit === 'pls';
  el.innerHTML = `<div class="rp2">
    <div class="rp2-head">${tokenLogoHtml(rp.tok, 28)}<div class="rp2-title"><b>${rpEsc(rp.label)}</b><span><span id="rp-date"></span> · <span id="rp-count"></span></span></div>
      <div class="rp2-headbtns"><button data-rpa="tmt-new" class="rp2-chip tmt-open" title="Your own amount, target and stop, started on every past day">Test my trade</button><button data-rpa="settings" class="rp2-chip" title="Change the token, strategy or settings">Change<span class="rp2-hide-s"> test</span></button><button data-rpa="compare" class="rp2-chip" title="Every strategy on this token">Compare</button>${s.cfg.strat === 'manual' ? '<button data-rpa="strats" class="rp2-chip" title="Back to testing a strategy">Strategies</button>' : '<button data-rpa="preset" data-v="manual" data-keep class="rp2-chip" title="Buy and sell yourself on a random stretch of the past">Practise</button>'}<button data-rpa="fd-new" class="rp2-chip fd-open" title="Try many strategies, with part of the history hidden">Find a strategy</button><button data-rpa="bc-new" class="rp2-chip bc-open" title="When it bounces off a new low, does it usually keep going?">Bounce check</button></div></div>
    ${rpAskHtml()}
    <div id="rp-older">${rpOlderHtml()}</div>
    <div class="rp2-grid">
      <div class="rp2-main">
        <div class="rp2-chart" id="rp-wrap"><canvas id="rp-canvas" role="img" aria-label="Price chart, replayed one candle at a time"></canvas>
          <div id="rp-tip" class="rp2-tip hidden" role="tooltip"></div>
          <div id="rp-swapcard" class="rp2-swapcard hide" aria-live="polite"></div>
          <div class="rp2-chartbtns"><button data-rpa="zoom-out" aria-label="Show more candles">−</button><button data-rpa="zoom-in" aria-label="Show fewer candles">+</button><button data-rpa="pan-now" id="rp-now" class="hidden" title="Back to now">Now ⇥</button><button data-rpa="full" id="rp-fullbtn" aria-label="Full-screen chart" aria-pressed="false">⛶</button></div></div>
        <div class="rp2-eqhead"><span class="rp2-lbl">${pls ? 'Your PLS' : 'Your balance'} vs just holding</span>
          ${pls ? `<div class="rp-eqtabs" role="group" aria-label="Count in"><button data-rpa="eq-unit" class="${rp.eqView !== 'usd' ? 'on' : ''}">In PLS</button><button data-rpa="eq-usd" class="${rp.eqView === 'usd' ? 'on' : ''}">In dollars</button></div>` : ''}</div>
        ${rp.second ? `<div class="rp-duo"><span>A · ${rpEsc(s.S.name.split(' (')[0])}<b id="rp-duo-a"></b></span><span>B · ${rpEsc(rp.second.S.name.split(' (')[0])}<b id="rp-duo-b"></b></span></div>
        <div class="rp-duo-note">Same dates and starting balance. Orders, drops and invested share are for A.</div>` : ''}
        <p class="lg-dim text-[11px]">Shown after the cost of selling. Drops use prices before that cost.</p>
        <div class="rp2-eq"><canvas id="rp-eq" role="img" aria-label="Your balance against just holding, with drops and how much was invested"></canvas></div>
        <div class="rp2-tlhead"><span class="rp2-lbl">Every swap</span><span class="lg-dim"><i class="d buy"></i>buy <i class="d win"></i>sold up <i class="d loss"></i>sold down <i class="d trim"></i>resize · tap one for the swap</span></div>
        <div class="rp2-tl"><canvas id="rp-tl" role="img" aria-label="Every swap so far along the replay"></canvas></div>
        <div class="rp2-bar">
          <div class="rp2-scrub" id="rp-scrub" title="Tap to jump (it replays up to there)"><i id="rp-progbar"></i></div>
          <div class="rp2-ctrl rp-ctrl">
            <button data-rpa="restart" title="Back to the start" aria-label="Back to the start">⏮</button>
            <button data-rpa="play" id="rp-play" class="rp-play"></button>
            <button data-rpa="step" id="rp-step" class="${manual ? '' : 'rp2-hide-s'}" title="Move one candle" aria-label="Move one candle">⏭</button>
            <select data-rp="speed" aria-label="Speed, in candles a second" title="Candles a second">${RP_SPEEDS.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).map(([v, i]) => `<option value="${i}" ${i === rp.speed ? 'selected' : ''}>${v.toLocaleString('en-GB')}/s</option>`).join('')}</select>
            <button data-rpa="end" id="rp-end" title="Skip to the result" aria-label="Skip to the result">Result</button>
            <label class="rp-snd" title="Sound"><input type="checkbox" data-rp="sound" ${rp.sound ? 'checked' : ''} aria-label="Sound"><span>Sound</span></label>
          </div>
          ${manual ? `<div class="rp-manual"><button data-rpa="buy" id="rp-buy" class="lg-go buy">▲ Buy</button><button data-rpa="sell" id="rp-sell" class="lg-go sell">▼ Sell</button><span id="rp-pend" class="lg-dim"></span></div>` : ''}
        </div>
        <p id="rp-msg" class="rp-msg" role="status" aria-live="polite"></p>
        <div id="rp-any">${rpAnyNote()}</div>
        <div id="rp-endbox"></div>
      </div>
      <aside class="rp2-side">
        <div class="rp-stats rp2-kpis">
          <div id="rp-c-acc" class="rp2-k rp2-you"><span>${pls ? 'Your PLS' : 'Your balance'}</span><b id="rp-v"></b><i id="rp-r"></i><i id="rp-vsbh" class="rp2-vs"></i><i id="rp-vusd"></i><div id="rp-race" role="group" class="rp2-race" aria-label="Your balance against just holding${pls ? ' and just keeping PLS' : ''}"></div></div>
          <div class="rp2-k"><span>Just holding ${rpEsc(rp.sym)}</span><b id="rp-bh"></b><i id="rp-bhr"></i><i id="rp-bhusd"></i></div>
          ${pls ? `<div class="rp2-k"><span>Just keeping PLS</span><b id="rp-kp"></b><i>no trades, no change</i><i id="rp-kpusd"></i></div>` : ''}
          <div id="rp-c-tr" class="rp2-k"><span>Trades</span><b id="rp-tr"></b><i id="rp-wr"></i><div id="rp-bw" class="rp2-bw"></div></div>
          <div class="rp2-k"><span>Swapped</span><b id="rp-sv"></b><i id="rp-sn"></i><i id="rp-fees"></i></div>
          <div class="rp2-k"><span>Worst drop</span><b id="rp-dd" class="bad"></b><i id="rp-bhdd"></i></div>
          <div class="rp2-k"><span>In the market</span><b id="rp-ex"></b><i id="rp-exi"></i></div>
        </div>
        <p id="rp-pos" class="rp-pos rp2-pos"></p>
        <div class="rp2-feedbox"><span class="rp2-lbl">Latest trades <span class="lg-dim">· tap one for the swap</span></span><ol id="rp-feed" class="rp2-feed"></ol></div>
        <div id="rp-rcpt" class="rp2-rcptbox"></div>
      </aside>
    </div>
    <div id="rp-log"></div></div>`;
  rpBindChart();
  rp.dirty = true; rp.eqCache = null;
  rpUpdate(true);
}
// pointer: hover / tap shows a candle's details; drag sideways looks back in time; ctrl+wheel or pinch zooms
function rpBindChart() {
  const cv = $('rp-canvas'), sc = $('rp-scrub'), eq = $('rp-eq'); if (!cv) return;
  let drag = null, pinch = null; const fingers = new Map();
  const gap = () => { const [a, b] = [...fingers.values()]; return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); };
  const lift = (e) => { fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null; };
  const at = (e) => { const r = cv.getBoundingClientRect(), G = rp.geo; if (!G) return null; const x = e.clientX - r.left, y = e.clientY - r.top; return { x, y, i: Math.max(G.i0, Math.min(G.end, G.i0 + Math.floor(x / G.cw))), inPlot: x < G.plotW }; };
  cv.addEventListener('pointerdown', (e) => { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 2) { pinch = { gap: gap(), view: rp.view }; drag = null; return; } drag = { x: e.clientX, pan: rp.pan || 0, moved: false, type: e.pointerType }; });
  cv.addEventListener('pointermove', (e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && fingers.size === 2) { rp.view = Math.max(30, Math.min(600, Math.round(pinch.view * pinch.gap / gap()))); rp.dirty = true; return; }
    const p = at(e); if (!p) return;
    if (drag && (e.buttons || drag.type === 'touch')) {
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 6) drag.moved = true;
      if (drag.moved && rp.geo) { const max = Math.max(0, Math.max(rp.sim.start - 1, rp.sim.i) - 20); rp.pan = Math.max(0, Math.min(max, Math.round(drag.pan + dx / rp.geo.cw))); rp.hover = null; rpTip(); rp.dirty = true; return; }
    }
    if (e.pointerType === 'mouse') { rp.hover = p.inPlot ? p.i : null; rp.hoverY = p.y; rpTip(); rp.dirty = true; }
  });
  const openAt = (p) => { const s = rp.sim; if (!s || !p) return false; let best = -1; s.events.forEach((ev, idx) => { if (Math.abs(ev.i - p.i) <= Math.max(1, Math.round(6 / rp.geo.cw))) best = idx; }); if (best >= 0) { rpShowReceipt(best); return true; } return false; };
  const up = (e) => { lift(e); if (drag && !drag.moved) { const p = at(e); if (p && p.inPlot && openAt(p) && e.pointerType === 'mouse') { drag = null; return; } }
    if (drag && !drag.moved && e.pointerType !== 'mouse') { const p = at(e); rp.hover = p && p.inPlot && rp.hover !== p.i ? p.i : null; rp.hoverY = p ? p.y : 0; rpTip(); rp.dirty = true; } drag = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', (e) => { lift(e); drag = null; });
  cv.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { rp.hover = null; rpTip(); rp.dirty = true; } lift(e); drag = null; });
  cv.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); rp.view = Math.max(30, Math.min(600, Math.round(rp.view * (e.deltaY > 0 ? 1.15 : 1 / 1.15)))); rp.dirty = true; }, { passive: false });
  // the progress bar and the account chart: tap to jump to that point of the replay
  const seekAt = (el, e) => { const r = el.getBoundingClientRect(), s = rp.sim; if (!s) return; const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); rpSeek(s.start - 1 + Math.round(f * (s.bars.length - s.start))); };
  sc?.addEventListener('click', (e) => seekAt(sc, e));
  const tl = $('rp-tl');
  tl?.addEventListener('click', (e) => { const G = rp.tlGeo, s = rp.sim; if (!G || !s || !s.events.length) return; const r = tl.getBoundingClientRect(), i = s.start + ((e.clientX - r.left - G.x0) / G.w) * (G.total - 1); let best = -1, bd = Infinity; s.events.forEach((ev, idx) => { const d = Math.abs(ev.i - i); if (d < bd) { bd = d; best = idx; } }); if (best >= 0 && bd <= Math.max(2, G.total / 60)) { rpShowReceipt(best); rp.dirty = true; } });
  eq?.addEventListener('click', (e) => { const G = rp.eqGeo; if (!G) return; const r = eq.getBoundingClientRect(); const f = (e.clientX - r.left - G.x0) / G.w; if (f >= 0 && f <= 1) rpSeek(rp.sim.start + Math.round(f * (G.total - 1))); });
}
// Jump to candle k: forward by replaying, backward by starting again and replaying up to k (same result: no peeking).
function rpSeek(k) {
  let s = rp.sim; if (!s) return;
  k = Math.max(s.start - 1, Math.min(s.bars.length - 1, k));
  rpPause();
  if (k < s.i) { rpRewind(); s = rp.sim; rp.shownEnd = false; $('rp-endbox') && ($('rp-endbox').innerHTML = ''); }
  while (s.i < k && !s.done) rpStepBoth(s, rp.second);
  rp.fx = []; rp.flash = null; rp.pan = 0; rp.eqRange = null; rp.eqCache = null; rpHideToast();
  rp.msg = `Jumped to ${rpDate(s.b.t[Math.max(s.start, s.i)], rp.cfg.tf)} (replayed every candle up to there). Press ▶ to carry on.`;
  rp.dirty = true; rpUpdate(true);
}
// the details box for the candle under the pointer
function rpTip() {
  const el = $('rp-tip'), s = rp.sim, G = rp.geo; if (!el) return;
  if (!s || rp.hover == null || !G) { el.classList.add('hidden'); return; }
  const i = rp.hover, b = s.b, u = s.cfg.unit, px = (v) => rpPx(v, u), chg = i > 0 ? (b.c[i] / b.c[i - 1] - 1) * 100 : 0;
  const lines = s.S.lines(s.ind, s.params).filter((L) => isFinite(L.v[i])).map((L) => `<div><i style="background:${L.col}"></i>${rpEsc(L.label)} <b>${rpFmt(L.v[i])}</b></div>`).join('');
  const evs = s.events.filter((e) => e.i === i).map((e) => `<div class="${e.side === 'buy' ? 'tb' : e.pct > 0 ? 'tg' : 'tr'}">${e.side === 'buy' ? '▲ Bought' : '▼ Sold'} ${rpTok(e.qty)} ${rpEsc(e.sym ? rpName(e.sym) : rp.sym)}${e.side === 'sell' && !e.adj && !e.split ? ` · ${rpPct(e.pct)}` : ''}</div>`).join('');
  const zl = s.S.pair && isFinite(s.ind.z[i]) ? `<div class="lg-dim">${rpEsc(s.ind.mn)} vs ${rpEsc(s.ind.an)}: ${Math.abs(s.ind.z[i]).toFixed(1)} sd ${s.ind.z[i] >= 0 ? 'dearer' : 'cheaper'} than usual · ${rpEsc(s.ind.an)} ${rpFmt(s.ind.A.c[i])} PLS</div>` : '';
  const q = s.equity[i - s.start], inv = s.S.pair ? zl : q && q.sh != null ? `<div class="lg-dim">${(q.sh * 100).toFixed(0)}% of your money in ${rpEsc(rp.sym)} at this close</div>` : '';
  const W0 = $('rp-wrap').clientWidth;
  if (W0 < 560) {   // phone: one compact box
    el.innerHTML = `<b>${rpDate(b.t[i], rp.cfg.tf)}</b> <span class="${chg >= 0 ? 'tg' : 'tr'}">${rpPct(chg)}</span><div class="rp2-ohlc1">O ${rpFmt(b.o[i])} · H ${rpFmt(b.h[i])}<br>L ${rpFmt(b.l[i])} · C ${rpFmt(b.c[i])}${b.v && b.v[i] ? `<br>Volume ${rpAmt(b.v[i], u)}` : '<br>No trades'}</div>${evs}${q && q.sh ? `<div class="lg-dim">${(q.sh * 100).toFixed(0)}% invested</div>` : ''}`;
  } else el.innerHTML = `<b>${rpDate(b.t[i], rp.cfg.tf)}</b>${i < s.start ? ' <span class="lg-dim">(before the test starts)</span>' : ''}
    <div class="rp2-ohlc"><span>Open</span>${px(b.o[i])}<span>High</span>${px(b.h[i])}<span>Low</span>${px(b.l[i])}<span>Close</span>${px(b.c[i])}</div>
    <div class="${chg >= 0 ? 'tg' : 'tr'}">${rpPct(chg)} on the candle before${b.v && b.v[i] ? ` · volume ${rpAmt(b.v[i], u)}` : ''}</div>${lines}${evs}${inv}`;
  el.classList.remove('hidden');
  const W = $('rp-wrap').clientWidth, x = (i - G.i0 + 0.5) * G.cw, w = el.offsetWidth;
  el.style.left = `${Math.max(4, Math.min(W - w - 4, x > W / 2 ? x - w - 14 : x + 14))}px`; el.style.top = '8px';
}
// ---------- swap receipts: every buy and sell shown as the swap it would have been ----------
const RP_DAI = '0xefd766ccb38eaf1dfd701853bfce31359239f305', RP_USDC = '0x15d38573d2feeb82e7ad5187ab8c1d52810b1f07';
// the two sides of one pool of the route: { tok, quo } as { sym, a (address for the logo), stable }
function rpPoolSides(key, pool) {
  const PLS = { sym: 'PLS', a: BT_WPLS }, DAI = { sym: 'DAI', a: RP_DAI, stable: true };
  if (pool === 'pls' || key === 'PLS') return { tok: PLS, quo: DAI };
  const T = BT_TOKENS[key];
  return { tok: { sym: T.name || key, a: T.token }, quo: T.quote === 'pls' ? PLS : { sym: T.qsym || 'USDC', a: T.qsym === 'DAI' ? RP_DAI : RP_USDC, stable: true } };
}
const rpLogo = (x, n = 22) => (typeof tokenLogoHtml === 'function' ? tokenLogoHtml(String(x.a).toLowerCase(), n, x.sym) : '');
const rpAmtOf = (v, x) => (x.stable ? `$${(+v).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${rpTok(v)} ${x.sym}`);
const rpAmtBig = (v, x) => (x.stable ? `<b>${rpAmtOf(v, x)}</b>` : `<b>${rpTok(v)}</b><small>${rpEsc(x.sym)}</small>`);
// how long a trade was held, in words
function rpHeld(s, i0, i1) { const sec = s.b.t[i1] - s.b.t[i0], d = sec / 86400; return d >= 2 ? `${Math.round(d)} days` : sec >= 7200 ? `${Math.round(sec / 3600)} hours` : `${Math.max(1, Math.round(sec / 60))} minutes`; }
// the receipt's pieces for event e: what went in, what came out, the route, dollar values, costs
function rpReceipt(s, e) {
  const key = e.sym || (rp.data && rp.data.sym) || 'PLS', U = s.cfg.unit, buy = e.side === 'buy', u = e.u || null;
  if (e.swFrom != null && s.events[e.swFrom]) return rpSwitchReceipt(s, s.events[e.swFrom], e);
  const unitX = U === 'usd' ? { sym: 'Dollars', a: RP_DAI, stable: true } : { sym: 'PLS', a: BT_WPLS };
  const T = BT_TOKENS[key] || {}, tokX = key === 'PLS' ? { sym: 'PLS', a: BT_WPLS } : { sym: T.name || key, a: T.token };
  const inX = buy ? unitX : tokX, outX = buy ? tokX : unitX;
  const inAmt = buy ? e.spent : e.qty, outAmt = buy ? e.qty : e.got;
  const inUsd = u ? (buy ? e.spent : e.qty * e.px) * u : null, outUsd = u ? (buy ? e.qty * e.px : e.got) * u : null;
  // the route: each pool it passes through, with what went in and came out (scaled so the last step matches)
  let route = [];
  if (e.legs && e.legs.length) {
    const last = e.legs[e.legs.length - 1], scale = isFinite(last.aOut) && last.aOut > 0 ? outAmt / last.aOut : 1;
    route = e.legs.map((L, j) => { const sd = rpPoolSides(key, L.pool), a = L.in === 'quo' ? sd.quo : sd.tok, b = L.in === 'quo' ? sd.tok : sd.quo; return { from: a, to: b, aIn: j ? L.aIn * scale : inAmt, aOut: j === e.legs.length - 1 ? outAmt : L.aOut * scale, impact: L.impact }; });
  }
  return { buy, inX, outX, inAmt, outAmt, inUsd, outUsd, route, u, unitX, tokX };
}
// HEX ⇄ eHEX switch: its sell (f) and buy (e) as one swap, A → PLS → B
function rpSwitchReceipt(s, f, e) {
  const tx = (k) => ({ sym: rpName(k), a: BT_TOKENS[k].token }), PLS = { sym: 'PLS', a: BT_WPLS }, A = tx(f.sym), B = tx(e.sym), u = e.u || null;
  const route = [{ from: A, to: PLS, aIn: f.qty, aOut: f.got, impact: f.impact }, { from: PLS, to: B, aIn: e.spent, aOut: e.qty, impact: e.impact }];
  return { buy: true, sw: true, inX: A, outX: B, inAmt: f.qty, outAmt: e.qty, inUsd: u ? f.qty * f.px * u : null, outUsd: u ? e.qty * e.px * u : null, route, u, unitX: PLS, tokX: B, f };
}
// full receipt card
function rpReceiptHtml(s, e, opts = {}) {
  if (e.swFrom != null && s.events[e.swFrom]) return rpSwitchHtml(s, s.events[e.swFrom], e, opts);
  const R = rpReceipt(s, e), U = s.cfg.unit, px = (v) => rpPx(v, U), usd = (v) => (v == null || !isFinite(v) ? '' : `≈ ${rpUsd(v)}`);
  const title = e.split ? (e.side === 'buy' ? `Added ${R.tokX.sym}` : e.share === 0 ? `Sold the rest of ${R.tokX.sym}` : `Trimmed ${R.tokX.sym}`)
    : e.adj ? (e.side === 'buy' ? `Topped up ${R.tokX.sym}` : `Trimmed ${R.tokX.sym}`) : `${R.buy ? 'Bought' : 'Sold'} ${R.tokX.sym}`;
  const per = R.buy ? e.spent / e.qty : e.got / e.qty, away = BT_TOKENS[btSymOf(rp.tok)]?.away;
  const routeHtml = R.route.length > 1
    ? `<div class="rp-rcpt-route"><span class="lbl">Route</span>${R.route.map((h, j) => `${j ? '' : `<span class="rt">${rpLogo(h.from, 16)}${h.from.sym}</span>`}<span class="ra">→</span><span class="rt">${rpLogo(h.to, 16)}${j < R.route.length - 1 && isFinite(h.aOut) ? rpAmtOf(h.aOut, h.to) : h.to.sym}</span>`).join('')}<span class="lg-dim"> · ${away ? btxFees(away, R.route.length) : `${R.route.length} PulseX pools, 0.29% fee on each`}</span></div>`
    : `<div class="rp-rcpt-route"><span class="lbl">Route</span><span class="rt">${rpLogo(R.inX, 16)}${R.inX.sym === 'Dollars' ? 'DAI' : R.inX.sym}</span><span class="ra">→</span><span class="rt">${rpLogo(R.outX, 16)}${R.outX.sym === 'Dollars' ? 'DAI' : R.outX.sym}</span><span class="lg-dim">${away ? btxFees(away) : 'one PulseX pool, 0.29% fee'}</span></div>`;
  const imp = e.known === false ? null : e.impact;
  const costU = (v) => (R.u && s.cfg.unit !== 'usd' ? ` <span class="lg-dim">(${rpUsd(v * R.u)})</span>` : '');
  const res = !R.buy && !e.adj && !e.split && e.pnl != null
    ? `<div class="rp-rcpt-res ${e.pnl > 0 ? 'ok' : 'bad'}"><b>${e.pnl >= 0 ? '+' : ''}${rpAmt(e.pnl)}</b> (${rpPct(e.pct)}) on this trade${e.entryI != null ? ` · held ${rpHeld(s, e.entryI, e.i)}` : ''}${R.u && s.cfg.unit !== 'usd' ? ` · ≈ ${e.pnl >= 0 ? '+' : '−'}${rpUsd(Math.abs(e.pnl) * R.u)}` : ''}</div>` : '';
  return `<div class="rp-rcpt ${R.buy ? 'buy' : 'sell'} ${opts.compact ? 'compact' : ''}">
    <div class="rp-rcpt-h"><b>${R.buy ? '▲' : '▼'} ${rpEsc(title)}</b><span>${rpDate(s.b.t[e.i], rp.cfg.tf)}</span></div>
    <div class="rp-rcpt-swap">
      <div class="rp-rcpt-side"><span class="lbl">${R.buy ? 'You paid' : 'You sold'}</span><div class="amt">${rpLogo(R.inX)}<span>${rpAmtBig(R.inAmt, R.inX)}</span></div><i>${R.inX.stable ? '' : usd(R.inUsd)}</i></div>
      <div class="rp-rcpt-arrow" aria-hidden="true"><span></span></div>
      <div class="rp-rcpt-side"><span class="lbl">You got</span><div class="amt">${rpLogo(R.outX)}<span>${rpAmtBig(R.outAmt, R.outX)}</span></div><i>${R.outX.stable ? '' : usd(R.outUsd)}</i></div>
    </div>
    ${opts.compact ? '' : routeHtml}
    <div class="rp-rcpt-rate">Market price ${px(e.px)} · you ${R.buy ? 'paid' : 'got'} <b>${px(per)}</b> each</div>
    <div class="rp-rcpt-costs"><span>Fee <b>${rpAmt(e.fee)}</b>${costU(e.fee)}</span><span>Slippage <b>${rpAmt(e.slip)}</b>${costU(e.slip)}</span>
      ${imp == null ? '<span class="lg-dim">no pool data for that hour: fee only</span>' : `<span class="rp-imp" title="How far the trade itself moved the pool's price"><i style="width:${Math.min(100, imp * 20).toFixed(1)}%" class="${imp < 0.5 ? 'lo' : imp < 2 ? 'mid' : 'hi'}"></i></span><span>${imp.toFixed(2)}% price impact</span>`}</div>
    ${res}${opts.compact ? '' : `<div class="rp-rcpt-why">Why: ${rpEsc(e.why)}</div>`}</div>`;
}
function rpSwitchHtml(s, f, e, opts = {}) {
  const R = rpSwitchReceipt(s, f, e), usd = (v) => (v == null || !isFinite(v) ? '' : `≈ ${rpUsd(v)}`), fee = f.fee + e.fee, slip = f.slip + e.slip;
  const costU = (v) => (R.u ? ` <span class="lg-dim">(${rpUsd(v * R.u)})</span>` : '');
  const known = f.known !== false && e.known !== false, imp = known ? (1 - (1 - f.impact / 100) * (1 - e.impact / 100)) * 100 : null;
  const mkt = f.px / e.px, got = e.qty / f.qty;   // the other per one of yours: at market prices, and what you got
  const routeHtml = `<div class="rp-rcpt-route"><span class="lbl">Route</span><span class="rt">${rpLogo(R.inX, 16)}${R.inX.sym}</span><span class="ra">→</span><span class="rt">${rpLogo(R.route[0].to, 16)}${rpAmtOf(f.got, R.route[0].to)}</span><span class="ra">→</span><span class="rt">${rpLogo(R.outX, 16)}${R.outX.sym}</span><span class="lg-dim"> · 2 PulseX pools, 0.29% fee on each</span></div>`;
  return `<div class="rp-rcpt buy sw ${opts.compact ? 'compact' : ''}">
    <div class="rp-rcpt-h"><b>⇄ Switched to ${rpEsc(R.outX.sym)}</b><span>${rpDate(s.b.t[e.i], rp.cfg.tf)}</span></div>
    <div class="rp-rcpt-swap">
      <div class="rp-rcpt-side"><span class="lbl">You swapped</span><div class="amt">${rpLogo(R.inX)}<span>${rpAmtBig(R.inAmt, R.inX)}</span></div><i>${usd(R.inUsd)}</i></div>
      <div class="rp-rcpt-arrow" aria-hidden="true"><span></span></div>
      <div class="rp-rcpt-side"><span class="lbl">You got</span><div class="amt">${rpLogo(R.outX)}<span>${rpAmtBig(R.outAmt, R.outX)}</span></div><i>${usd(R.outUsd)}</i></div>
    </div>
    ${opts.compact ? '' : routeHtml}
    <div class="rp-rcpt-rate">1 ${rpEsc(R.inX.sym)} = ${rpFmt(mkt)} ${rpEsc(R.outX.sym)} at market prices · you got <b>${rpFmt(got)}</b></div>
    <div class="rp-rcpt-costs"><span>Fees <b>${rpAmt(fee)}</b>${costU(fee)}</span><span>Slippage <b>${rpAmt(slip)}</b>${costU(slip)}</span>
      ${imp == null ? '<span class="lg-dim">no pool data for that hour: fees only</span>' : `<span class="rp-imp" title="How far the two swaps moved the pools' prices"><i style="width:${Math.min(100, imp * 20).toFixed(1)}%" class="${imp < 0.5 ? 'lo' : imp < 2 ? 'mid' : 'hi'}"></i></span><span>${imp.toFixed(2)}% price impact</span>`}</div>
    <div class="rp-rcpt-res ${f.pnl > 0 ? 'ok' : 'bad'}">The ${rpEsc(R.inX.sym)} you sold: <b>${f.pnl >= 0 ? '+' : ''}${rpAmt(f.pnl)}</b> (${rpPct(f.pct)} in PLS) · held ${rpHeld(s, f.entryI, f.i)}</div>
    ${opts.compact ? '' : `<div class="rp-rcpt-why">Why: ${rpEsc(e.why)}</div>`}</div>`;
}
// one line of a swap (logos, amounts, dollars) for the trade table; tap it for the full receipt
function rpSwapLine(s, e, fallback) {
  if (!e) return `<b>${fallback}</b>`;
  const R = rpReceipt(s, e), idx = s.events.indexOf(e), d = R.inUsd != null && !R.inX.stable ? R.inUsd : R.outUsd;
  return `<button class="rp-swl" data-ev="${idx}" title="Swap details">${rpLogo(R.inX, 15)}<b>${rpAmtOf(R.inAmt, R.inX)}</b><em>→</em>${rpLogo(R.outX, 15)}<b>${rpAmtOf(R.outAmt, R.outX)}</b>${d != null && !(R.inX.stable && R.outX.stable) ? `<span class="lg-dim"> ≈ ${rpUsd(d)}</span>` : ''}</button>`;
}
// the swap card that pops up over the chart when a trade happens
const rpSmall = () => window.innerWidth < 640 || window.innerHeight < 500;   // phone, or a phone on its side
function rpHideToast() { const el = $('rp-swapcard'); clearTimeout(rp.toastT); if (el) { el.classList.remove('show'); el.classList.add('hide'); } }
function rpSwapToast(e) {
  const el = $('rp-swapcard'), s = rp.sim; if (!el || !s) return;
  clearTimeout(rp.toastT);
  const small = rpSmall();
  if (small) {   // a slim strip along the top of the chart; tap it for the whole receipt
    const R = rpReceipt(s, e), res = R.sw ? ` <b class="${R.f.pct > 0 ? 'ok' : 'bad'}">${rpPct(R.f.pct)}</b>` : !e.split && !e.adj && e.side === 'sell' ? ` <b class="${e.pct > 0 ? 'ok' : 'bad'}">${rpPct(e.pct)}</b>` : '';
    el.innerHTML = `<button class="rp2-strip ${R.buy ? 'buy' : 'sell'}" data-ev="${s.events.indexOf(e)}" aria-label="Swap details"><i>${R.sw ? '⇄' : R.buy ? '▲' : '▼'}</i>${rpLogo(R.inX, 16)}<span>${rpCompact(R.inAmt)}</span><em>→</em>${rpLogo(R.outX, 16)}<span>${rpCompact(R.outAmt)}</span>${res}</button>`;
  } else el.innerHTML = rpReceiptHtml(s, e, { compact: true });
  el.classList.toggle('strip', small); el.classList.remove('hide'); el.classList.add('show');
  if (rp.playing || small) rp.toastT = setTimeout(rpHideToast, small ? 3200 : 2800);
}
// a receipt chosen from the list or the chart, shown in the side panel
function rpShowReceipt(idx) {
  const s = rp.sim, el = $('rp-rcpt'); if (!s || !el) return;
  const e = s.events[idx]; if (!e) { el.innerHTML = ''; return; }
  rp.rcptSel = idx; rp.dirty = true;
  el.innerHTML = `<div class="rp2-lbl">Swap details <button data-rpa="rcpt-close" class="rp2-x" aria-label="Close the swap details">✕</button></div>${rpReceiptHtml(s, e)}`;
  document.querySelectorAll('#rp-feed li[data-ev]').forEach((li) => li.classList.toggle('sel', +li.dataset.ev === idx));
  if (window.innerWidth < 980) el.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
}
// your balance against just holding (and just keeping PLS), as bars that race while it plays
function rpRace(s, st) {
  const el = $('rp-race'); if (!el) return;
  if (s.i < s.start) { el.innerHTML = ''; return; }
  const pls = s.cfg.unit === 'pls', rows = [['You', st.value, 'you'], [`Hold ${rp.sym}`, st.bhValue, 'hold']].concat(pls ? [['Keep PLS', st.startBal, 'keep']] : []);
  const max = Math.max(...rows.map((r) => r[1] || 0)) || 1;
  const html = rows.map(([l, v, c]) => `<div class="r ${c}"><span>${rpEsc(l)}</span><div><i style="width:${Math.max(2, (v / max) * 100).toFixed(1)}%"></i></div><b>${rpAmt(v).replace(/\.\d\d(?= PLS|$)/, '')}</b></div>`).join('');
  if (!el.firstChild || el.children.length !== rows.length) { el.innerHTML = html; return; }
  rows.forEach(([, v], j) => { const r = el.children[j]; r.querySelector('i').style.width = `${Math.max(2, (v / max) * 100).toFixed(1)}%`; const b = r.querySelector('b'), t = rpAmt(v).replace(/\.\d\d(?= PLS|$)/, ''); if (b.textContent !== t) b.textContent = t; });
}
// every swap so far as a dot along the replay (nothing after "now" is shown); tap one for its receipt
function rpDrawTimeline() {
  const s = rp.sim, C = rpCanvas('rp-tl'); if (!s || !C) return;
  const { g, W, H } = C, total = s.bars.length - s.start, x0 = 6, w = W - 12, x = (i) => x0 + w * (i - s.start) / Math.max(1, total - 1);
  g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(148,163,184,.18)'; g.beginPath(); g.moveTo(x0, H / 2 + 0.5); g.lineTo(x0 + w, H / 2 + 0.5); g.stroke();
  const cur = Math.max(s.start, s.i); g.strokeStyle = 'rgba(25,230,255,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, H / 2 + 0.5); g.lineTo(x(cur), H / 2 + 0.5); g.stroke(); g.lineWidth = 1;
  // holding periods as soft bars
  for (const t of s.trades) { g.fillStyle = t.pnl > 0 ? 'rgba(0,245,155,.18)' : 'rgba(255,46,110,.18)'; g.fillRect(x(t.entryI), H / 2 - 4, Math.max(1, x(t.exitI) - x(t.entryI)), 8); }
  if (s.pos) { g.fillStyle = 'rgba(226,232,240,.15)'; g.fillRect(x(s.pos.i), H / 2 - 4, Math.max(1, x(cur) - x(s.pos.i)), 8); }
  const col = (e) => (e.side === 'buy' ? '#19e6ff' : e.adj || e.split ? '#f59e0b' : e.pct > 0 ? '#00f59b' : '#ff2e6e');
  const r = s.events.length > 400 ? 2 : s.events.length > 120 ? 3 : 4.5;
  for (const e of s.events) { const xx = x(e.i), yy = e.side === 'buy' ? H / 2 - 7 : H / 2 + 7; g.fillStyle = col(e); g.beginPath(); g.arc(xx, yy, rp.rcptSel != null && s.events[rp.rcptSel] === e ? r + 2.5 : r, 0, Math.PI * 2); g.fill(); }
  rp.tlGeo = { x0, w, total };
}
// the latest few trades, newest first
function rpFeed() {
  const el = $('rp-feed'), s = rp.sim; if (!el || !s) return;
  const key = `${s.events.length}|${s.i < s.start}`; if (el.dataset.k === key) return; el.dataset.k = key;
  const ev = s.events.map((e, idx) => [e, idx]).filter(([e]) => !e.sw).slice(-6).reverse();
  el.innerHTML = ev.length ? ev.map(([e, idx]) => {
    const cls = e.swFrom != null ? (e.alt ? 'sw alt' : 'sw') : e.side === 'buy' ? 'buy' : e.adj || e.split ? 'trim' : e.pct > 0 ? 'win' : 'loss', R = rpReceipt(s, e);
    const usdTxt = R.inUsd != null && !R.inX.stable ? rpUsd(R.inUsd) : R.outUsd != null && !R.outX.stable ? rpUsd(R.outUsd) : '';
    const fr = e.swFrom != null ? s.events[e.swFrom] : null;
    const res = fr ? `<b class="${fr.pct > 0 ? 'ok' : 'bad'}">${rpPct(fr.pct)}</b>` : !e.split && !e.adj && e.side === 'sell' ? `<b class="${e.pct > 0 ? 'ok' : 'bad'}">${rpPct(e.pct)}</b>` : e.frac != null && e.frac < 0.999 ? `<span class="lg-dim">${(e.frac * 100).toFixed(0)}%</span>` : '';
    return `<li class="${cls}" data-ev="${idx}" tabindex="0" title="Tap for the swap details"><i>${fr ? '⇄' : e.side === 'buy' ? '▲' : '▼'}</i><div><span>${rpDate(s.b.t[e.i], rp.cfg.tf)}${usdTxt ? ` · ${usdTxt}` : ''}</span><span class="sw">${rpLogo(R.inX, 14)}${rpAmtOf(R.inAmt, R.inX)} <em>→</em> ${rpLogo(R.outX, 14)}${rpAmtOf(R.outAmt, R.outX)}</span></div>${res}</li>`;
  }).join('') : `<li class="none">${s.i < s.start ? 'Press ▶ to start.' : 'No trades yet.'}</li>`;
}
// Update the numbers and buttons (cheap; no layout rebuild).
function rpUpdate(full) {
  const s = rp.sim; if (!s || !$('rp-v')) return;
  const st = rpStats(s), tf = rp.cfg.tf, cur = Math.max(s.start, s.i);
  document.querySelector('#rp-panel .rp2')?.classList.toggle('done', !!s.done);         // the result says it all: the running tiles step aside
  document.querySelector('#rp-modal .rp-risk[data-short]')?.classList.toggle('hidden', !!s.done);   // and so do the warnings above the chart: the result has them in full
  document.querySelector('#rp-panel .rp2')?.classList.toggle('fresh', s.i < s.start);   // phones: no empty boxes before it starts
  const set = (id, v, prop = 'textContent') => { const e = $(id); if (e && e[prop] !== v) e[prop] = v; };
  if (rp.second) {
    const other = rpStats(rp.second);
    const dollars = st.unit === 'pls' && rp.eqView === 'usd';
    const result = t => s.i < s.start ? '–' : rpPct(dollars ? t.usd?.ret : t.ret);
    set('rp-duo-a', result(st));
    set('rp-duo-b', result(other));
  }
  set('rp-date', s.i < s.start ? rpdOn(rp.cfg) ? `${(rp.crashWas && rpdCrashOn(rp.cfg)) ? '14 October crash: ' : ''}${rpPeriodName(rp.cfg)}` : `starts ${rpDate(s.b.t[s.start], rp.cfg.end > 0 ? '1D' : tf)}` : rpDate(s.b.t[cur], tf));
  set('rp-count', s.i < s.start ? `${(s.bars.length - s.start).toLocaleString()} candles to play` : `candle ${(cur - s.start + 1).toLocaleString()} of ${(s.bars.length - s.start).toLocaleString()}`);
  $('rp-progbar') && ($('rp-progbar').style.width = `${((s.i < s.start ? 0 : cur - s.start + 1) / Math.max(1, s.bars.length - s.start) * 100).toFixed(1)}%`);
  set('rp-play', rp.playing ? 'Pause' : s.done ? (rp.cfg.strat === 'manual' ? '↻ Same again' : '↻ Watch again') : s.i < s.start ? '▶ Play' : rpSmall() ? '▶ Play' : '▶ Continue');
  rp.dirty = true; rpFeed();
  for (const id of ['rp-step', 'rp-end']) { const b = $(id); if (b) b.disabled = s.done; }
  if ($('rp-buy')) { $('rp-buy').disabled = s.done || !!s.pos || !!s.pending; $('rp-sell').disabled = s.done || !s.pos || !!s.pending; const open = s.pos && !s.done ? (rpSellValue(s, s.pos.qty, s.b.c[cur], cur).got / s.pos.spent - 1) * 100 : null; set('rp-pend', s.pending ? `${s.pending.side === 'buy' ? 'Buy' : 'Sell'} waiting for the next candle` : open != null ? `${rpPct(open)} if you sold now, after costs` : s.done ? '' : s.i < s.start ? 'Press Play, then buy or sell when you like' : 'Not in a trade'); $('rp-pend').className = open == null || s.pending ? 'lg-dim' : open >= 0 ? 'ok' : 'bad'; }
  for (const id of ['rp-msg', 'rp-swapcard']) $(id)?.setAttribute('aria-live', rp.playing ? 'off' : 'polite');   // a screen reader hears the result, not hundreds of candles
  set('rp-msg', rp.msg);
  const U = s.cfg.unit, pls = U === 'pls';
  set('rp-v', rpAmt(st.value));
  const vs = st.ret - st.bh; set('rp-vsbh', s.i < s.start ? '' : Math.abs(vs) < 0.05 ? 'level with holding' : `${vs >= 0 ? '▲' : '▼'} ${Math.abs(vs).toFixed(1)} points ${vs >= 0 ? 'ahead of' : 'behind'} holding`);
  const vb = $('rp-vsbh'); if (vb) vb.className = `rp2-vs ${Math.abs(vs) < 0.05 ? 'lg-dim' : vs >= 0 ? 'ok' : 'bad'}`;
  set('rp-vusd', pls ? (st.usd ? `worth ${rpUsd(st.usd.now)} (${rpPct(st.usd.ret)} in $)` : 'no dollar price yet') : '');
  set('rp-bhr', `${rpPct(st.bh)}${pls ? ' in PLS' : ''} · same fees`);
  set('rp-bhusd', pls && st.usd ? `worth ${rpUsd(st.usd.hold)} (${rpPct(st.usd.holdRet)} in $)` : '');
  set('rp-kp', rpAmt(st.startBal)); set('rp-kpusd', st.usd ? `worth ${rpUsd(st.usd.keepUnit)} (${rpPct(st.usd.keepUnitRet)} in $)` : '');
  const SW = rpSwapTotals(s);
  set('rp-sv', SW.n ? rpAmt(SW.vol) : '–'); set('rp-sn', SW.n ? `${SW.n} swap${SW.n === 1 ? '' : 's'}${SW.volUsd != null && U !== 'usd' ? ` · ≈ ${rpUsd(SW.volUsd)}` : ''}` : 'no swaps yet');
  set('rp-fees', SW.n ? `costs ${rpAmt(SW.cost)} (${SW.costPct.toFixed(2)}%)${SW.costUsd != null && U !== 'usd' ? ` ≈ ${rpUsd(SW.costUsd)}` : ''}` : '');
  const fe = $('rp-fees'); if (fe) fe.title = `fees ${rpAmt(st.fees)} + slippage ${rpAmt(st.slip)}`;
  const BW = rpBestWorst(s), bw = $('rp-bw'), bwKey = `${s.trades.length}`;
  if (bw && bw.dataset.k !== bwKey) { bw.dataset.k = bwKey; bw.innerHTML = BW ? `<button class="rp-bwb ok" data-ev="${BW.bestSell}" title="Best trade: tap for the swap">▲ best ${rpPct(BW.best.pct)}</button><button class="rp-bwb bad" data-ev="${BW.worstSell}" title="Worst trade: tap for the swap">▼ worst ${rpPct(BW.worst.pct)}</button>` : ''; }
  rpRace(s, st);
  const r = $('rp-r'); if (r) { r.textContent = rpPct(st.ret); r.className = st.ret >= 0 ? 'ok' : 'bad'; }
  const bh = $('rp-bh'); if (bh) { bh.textContent = rpAmt(st.bhValue); bh.className = st.bh >= 0 ? 'ok' : 'bad'; }
  set('rp-tr', `${st.trades}${st.open ? ' + 1 open' : ''}${s.S.split && s.ind.grid.length > 1 ? ` (${s.swaps || 0} swaps)` : ''}`);
  set('rp-wr', `${st.winRate != null ? `${st.winRate.toFixed(0)}% won` : 'none closed yet'}${s.cfg.sizing && s.cfg.sizing.mode !== 'all' && st.avgShareIn != null ? ` · ${st.avgShareIn.toFixed(0)}% size on average` : ''}`);
  set('rp-ex', s.i < s.start ? '–' : `${st.exposure.toFixed(0)}%`); set('rp-exi', s.trades.length ? `of the time · usually held ${rpSpan(rpMoreNumbers(s).medHeld)}` : 'of the time');
  set('rp-dd', rpPct(st.maxDd)); set('rp-bhdd', `holding: ${rpPct(st.bhDd)}`);
  if (s.i < s.start) { for (const id of ['rp-r', 'rp-vusd', 'rp-bhusd', 'rp-kpusd', 'rp-bhdd', 'rp-exi']) set(id, ''); set('rp-bh', rpAmt(st.startBal)); $('rp-bh').className = ''; set('rp-bhr', 'bought at the start, same fees'); set('rp-dd', '–'); }
  const usdNow = rpUsdAt(s, cur);
  set('rp-pos', s.S.pair && s.pos
    ? `${s.pos.alt ? '●' : '●'} Holding ${rpTok(s.pos.qty)} ${rpName(s.pos.sym)} since ${rpDate(s.b.t[s.pos.i], tf)}, worth ${rpAmt(s.pos.qty * rpPosPx(s, cur))} (${rpPct((rpSellValue(s, s.pos.qty, rpPosPx(s, cur), cur, s.pos.alt).got / s.pos.spent - 1) * 100)} in PLS if sold now) · that's ${rpTok(rpValue(s, cur) / s.b.c[cur])} ${rp.sym} at today's prices, against ${rpTok(s.hold ? s.hold.qty : NaN)} from just holding${isFinite(s.ind.z[cur]) ? ` · ${s.ind.mn} is ${Math.abs(s.ind.z[cur]).toFixed(1)} sd ${s.ind.z[cur] >= 0 ? 'dearer' : 'cheaper'} than usual against ${s.ind.an}` : ''}`
    : s.pos && s.pos.split
    ? `${(s.pos.qty * s.b.c[cur] / Math.max(1e-300, s.cash + s.pos.qty * s.b.c[cur]) * 100).toFixed(0)}% of your money in ${rp.sym} (${rpTok(s.pos.qty)} ${rp.sym}, worth ${rpAmt(s.pos.qty * s.b.c[cur])})${s.ind.grid.length > 1 ? ` · ${s.pos.nHeld.toLocaleString('en-GB')} of its ${s.ind.grid.length.toLocaleString('en-GB')} versions are in` : ''} · ${pls ? 'the rest in PLS' : 'the rest in dollars'}: ${rpAmt(s.cash)}`
    : s.pos
    ? `In ${rp.sym} since ${rpDate(s.b.t[s.pos.i], tf)}: ${rpTok(s.pos.qty)} ${rp.sym} (${(s.pos.qty * s.b.c[cur] / (s.cash + s.pos.qty * s.b.c[cur]) * 100).toFixed(0)}% of your balance${s.cash > 0 ? `; ${rpAmt(s.cash)} kept out` : ''}) ${s.pos.trimmed ? `put in ${rpAmt(s.pos.spent)}, took ${rpAmt(s.pos.trimmed)} back out` : `bought for ${rpAmt(s.pos.spent)}`}${s.pos.adjusts ? ` (${s.pos.adjusts + 1} steps)` : ''}, now worth ${rpAmt(s.pos.qty * s.b.c[cur])} at the price, ${rpAmt(rpSellValue(s, s.pos.qty, s.b.c[cur], cur).got)} if sold (${rpPct(((rpSellValue(s, s.pos.qty, s.b.c[cur], cur).got + (s.pos.trimmed || 0)) / s.pos.spent - 1) * 100)} on what went in, after the fee and slippage)${s.pos.stop ? ` · stop ${rpFmt(s.pos.stop)}` : ''}${s.pos.tp ? ` · target ${rpFmt(s.pos.tp)}` : ''}`
    : pls ? `● Holding PLS (not in a trade): ${rpAmt(s.cash)}${usdNow ? ` ≈ ${rpUsd(s.cash * usdNow)}: its dollar value still moves with PLS's price` : ''}` : `Holding dollars (not in a trade): ${rpAmt(s.cash)}`);
  // the trade list (only rebuilt when it changes)
  const logKey = `${s.trades.length}|${rp.logOpen}`;
  const lg = $('rp-log');
  if (lg && (full || lg.dataset.k !== logKey)) {
    lg.dataset.k = logKey;
    lg.innerHTML = s.trades.length ? `<button data-rpa="log" class="lg-link">${rp.logOpen ? '▲ Hide' : '▼ Show'} the ${s.trades.length} trade${s.trades.length === 1 ? '' : 's'}</button>
      ${rp.logOpen ? `<table class="lg-tbl rp-tbl"><tr><th>Bought</th><th>Sold</th><th>Result</th></tr>${s.trades.slice().reverse().map(t => t.split ? `<tr><td>${rpDate(s.b.t[t.entryI], tf)}<br><b>bought ${rpAmt(t.spent)} in steps</b><br><span class="lg-dim">${rpEsc(t.why)}</span></td><td>${rpDate(s.b.t[t.exitI], tf)}<br><b>sold for ${rpAmt(t.got)} in steps</b><br><span class="lg-dim">down to 0% held</span></td><td class="${t.pnl > 0 ? 'ok' : 'bad'}"><b>${t.pnl >= 0 ? '+' : ''}${rpAmt(t.pnl)}</b><br>${rpPct(t.pct)} of your balance<br><span class="lg-dim">fees ${rpAmt(t.fees)}<br>slippage ${rpAmt(t.slip)}</span></td></tr>` : `<tr><td>${rpDate(s.b.t[t.entryI], tf)}<br>${rpSwapLine(s, s.events.find((x) => x.side === 'buy' && !x.adj && x.i === t.entryI), `${rpAmt(t.spent)} → ${rpTok(t.qty)} ${rpEsc(rp.sym)}`)}${t.share0 != null && t.share0 < 0.999 ? ` <span class="lg-dim">(${(t.share0 * 100).toFixed(0)}% size${t.adjusts ? `, ${t.adjusts} adjustment${t.adjusts === 1 ? '' : 's'}` : ''})</span>` : t.adjusts ? ` <span class="lg-dim">(${t.adjusts} adjustments)</span>` : ''}<br><span class="lg-dim">price ${rpFmt(t.entry)}${t.impactIn != null ? `, ${t.impactIn.toFixed(2)}% impact` : ''} · ${rpEsc(t.why)}</span></td><td>${rpDate(s.b.t[t.exitI], tf)}<br>${rpSwapLine(s, s.events.find((x) => x.side === 'sell' && !x.adj && x.i === t.exitI), `${rpTok(t.exitQty ?? t.qty)} ${rpEsc(rp.sym)} → ${rpAmt(t.got - (t.trimmedGot || 0))}`)}${t.trimmedGot ? ` <span class="lg-dim">(+ ${rpAmt(t.trimmedGot)} from trims)</span>` : ''}<br><span class="lg-dim">price ${rpFmt(t.exit)}${t.impactOut != null ? `, ${t.impactOut.toFixed(2)}% impact` : ''} · ${rpEsc(t.exitWhy)}</span></td><td class="${t.pnl > 0 ? 'ok' : 'bad'}"><b>${t.pnl >= 0 ? '+' : ''}${rpAmt(t.pnl)}</b><br>${rpPct(t.pct)}<br><span class="lg-dim">fees ${rpAmt(t.fees)}<br>slippage ${rpAmt(t.slip)}${t.known === false ? '*' : ''}</span></td></tr>`).join('')}</table>` : ''}` : '';
  }
  // the result card, once, when it finishes
  const eb = $('rp-endbox');
  if (eb && s.done && (!rp.shownEnd || !eb.innerHTML)) {
    const first = !rp.shownEnd; rp.shownEnd = true;                           // not the first time: the window was closed or rebuilt, and its result goes back in
    eb.innerHTML = rpEndHtml(s, st);
    if (first) rpSaveRun(s, st); snResult(s);
    rpRenderHoldUp(s); rpRenderLuck(s); rpdAllRun(s); rpRenderNearby(s).then(() => { const b = rp.second; if (b && rp.sim === s) return rpTrustOf(b, () => rp.second !== b); }).catch(() => {});   // B's answer is only for the picture
    if (!first || rpCalm()) { eb.querySelector('.rp-end')?.classList.add('still'); if (first) eb.scrollIntoView?.({ block: 'nearest' }); return void eb.querySelectorAll('[data-count]').forEach((x) => { x.textContent = rpPct(Number(x.dataset.count)); }); }
    // count the two results up
    const t0 = performance.now();
    const run = (now) => { const k = Math.min(1, (now - t0) / 900), e = 1 - Math.pow(1 - k, 3); eb.querySelectorAll('[data-count]').forEach(x => { x.textContent = rpPct(Number(x.dataset.count) * e); }); if (k < 1) requestAnimationFrame(run); };
    requestAnimationFrame(run);
    eb.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  } else if (eb && !s.done && eb.innerHTML) eb.innerHTML = '';
}

// ---------- the chart (drawn every frame: candles up to "now", trades, animations) ----------
function rpCanvas(id) {
  const cv = $(id); if (!cv) return null;
  const dpr = (window.devicePixelRatio || 1) * (window.bigtZoom || 1), W = cv.clientWidth || 600, H = cv.clientHeight || 280;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  return { g, W, H };
}
// nice round steps for an axis between lo and hi (about n of them)
function rpNice(lo, hi, n) {
  const raw = (hi - lo) / Math.max(1, n); if (!(raw > 0)) return [lo];
  const mag = Math.pow(10, Math.floor(Math.log10(raw))), st = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= raw) || 10 * mag;
  const out = []; for (let v = Math.ceil(lo / st) * st; v <= hi + st * 1e-9; v += st) out.push(v); out.step = st; return out;
}
// an axis number with just enough decimals for its step (200, 2.5, 0.0000045)
function rpTickFmt(v, step) {
  if (Math.abs(v) >= 1e6) { const [u, L] = Math.abs(v) >= 1e12 ? [1e12, 'T'] : Math.abs(v) >= 1e9 ? [1e9, 'B'] : [1e6, 'M']; return rpTickFmt(v / u, step / u) + L; }   // 400M, not 400,000,000 cut off at the edge
  let d = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)); if (Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) > 1e-6) d++;
  d = Math.min(10, d); return Math.abs(v) >= 1000 ? v.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d }) : v.toFixed(d);
}
function rpShortDate(t, tf, span) {
  const d = new Date(t * 1000);
  if (tf === '1D') return d.toLocaleDateString('en-GB', span > 400 * 86400 ? { month: 'short', year: '2-digit', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return span > 3 * 86400 ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
// Which date labels to draw: kept inside the chart, never on top of each other, never the same one twice in a row. at: [{ x, w, text }] left to right
function rpDateSpots(at, width, gap = 10) {
  const out = []; let edge = -Infinity;
  for (const a of at) { const x = Math.max(a.w / 2 + 2, Math.min(width - a.w / 2 - 2, a.x)); if (x - a.w / 2 < edge + gap || out.at(-1)?.text === a.text) continue; out.push({ ...a, x }); edge = x + a.w / 2; }
  return out;
}
function rpPill(g, x, y, text, fg, bg, align = 'center') {
  const w = g.measureText(text).width + 10, x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  g.fillStyle = bg; g.beginPath(); g.roundRect ? g.roundRect(x0, y - 11, w, 15, 4) : g.rect(x0, y - 11, w, 15); g.fill();
  g.fillStyle = fg; g.textAlign = 'left'; g.fillText(text, x0 + 5, y); return [x0, x0 + w];
}
function rpDraw(now = performance.now()) {
  const s = rp.sim; if (!s) return;
  const C = rpCanvas('rp-canvas'); if (!C) return;
  const { g, W, H } = C, b = s.b, phone = W < 560;
  const axisW = phone ? 56 : 70, futureW = phone ? 22 : 40, timeH = 20, plotW = W - axisW - futureW, plotH = H - timeH, volH = plotH * 0.15;
  const cur = Math.max(s.start - 1, s.i), end = Math.max(0, cur - (rp.pan || 0)), n = Math.min(rp.view, end + 1), i0 = Math.max(0, end - n + 1);
  const lines = s.S.lines(s.ind, s.params);
  let lo = Infinity, hi = -Infinity, vMax = 0;
  for (let i = i0; i <= end; i++) { lo = Math.min(lo, b.l[i]); hi = Math.max(hi, b.h[i]); if (b.v) vMax = Math.max(vMax, b.v[i] || 0); for (const L of lines) if (isFinite(L.v[i])) { lo = Math.min(lo, L.v[i]); hi = Math.max(hi, L.v[i]); } }
  if (s.pos && !rp.pan) { if (s.pos.stop) lo = Math.min(lo, s.pos.stop); if (s.pos.tp) hi = Math.max(hi, s.pos.tp); }
  if (!(hi > lo)) { hi = lo * 1.01 + 1e-12; lo *= 0.99; }
  const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  // ease the vertical scale so it glides instead of jumping
  const sc = rp.scale && rp.scale.key === `${rp.label}|${rp.view}` ? rp.scale : (rp.scale = { key: `${rp.label}|${rp.view}`, lo, hi });
  sc.lo += (lo - sc.lo) * 0.25; sc.hi += (hi - sc.hi) * 0.25; rp.scaleMoving = Math.abs(sc.lo - lo) + Math.abs(sc.hi - hi) > (hi - lo) * 0.002; lo = sc.lo; hi = sc.hi;
  const top = 34, y = (v) => top + (plotH - volH - top - 6) * (1 - (v - lo) / (hi - lo)), cw = plotW / Math.max(n, 20), x = (i) => (i - i0 + 0.5) * cw;
  rp.geo = { i0, end, cw, plotW, n, y, lo, hi };
  // background
  g.fillStyle = '#0b0c0f'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,.025)'; g.fillRect(plotW + futureW, 0, axisW, H);
  // price grid + axis
  g.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace'; g.lineWidth = 1;
  const ticks = rpNice(lo, hi, phone ? 4 : 6);
  for (const v of ticks) { const yy = Math.round(y(v)) + 0.5; if (yy < top - 4 || yy > plotH - volH) continue; g.strokeStyle = 'rgba(148,163,184,.08)'; g.beginPath(); g.moveTo(0, yy); g.lineTo(plotW + futureW, yy); g.stroke(); g.fillStyle = '#7c8aa0'; g.fillText(rpTickFmt(v, ticks.step), plotW + futureW + 6, yy + 3.5); }
  // time axis
  const span = b.t[end] - b.t[i0], kT = phone ? 3 : 5;
  g.fillStyle = '#7c8aa0'; g.textAlign = 'center'; const dates = [];
  for (let j = 0; j <= kT; j++) { const i = Math.round(i0 + (n - 1) * (j + 0.5) / (kT + 1)); if (i > end) continue; const xx = x(i); g.strokeStyle = 'rgba(148,163,184,.05)'; g.beginPath(); g.moveTo(Math.round(xx) + 0.5, top - 6); g.lineTo(Math.round(xx) + 0.5, plotH); g.stroke(); const text = rpShortDate(b.t[i], rp.cfg.tf, span); dates.push({ x: xx, w: g.measureText(text).width, text }); }
  for (const d of rpDateSpots(dates, plotW)) g.fillText(d.text, d.x, H - 6);
  g.textAlign = 'left';
  // warm-up area before the test starts
  if (s.start > i0) { const xs = Math.min(plotW, x(s.start) - cw / 2); g.fillStyle = 'rgba(148,163,184,.05)'; g.fillRect(0, 0, xs, plotH); if (xs > 90) { g.fillStyle = '#64748b'; g.fillText('before the test starts', 8, plotH - volH - 8); } }
  // holding periods: a soft glow
  const spans = s.trades.map((t) => [t.entryI, t.exitI, t.pnl > 0, t.alt]).concat(s.pos ? [[s.pos.i, cur, rpValue(s, cur) >= (s.pos.val0 || s.pos.spent), s.pos.alt]] : []);
  for (const [a, z, good, alt] of spans) if (z >= i0 && a <= end) {
    const xa = x(Math.max(a, i0)) - cw / 2, wd = (Math.min(z, end) - Math.max(a, i0) + 1) * cw;
    if (s.S.pair) {   // HEX ⇄ eHEX: which one you held (pink = the other one), the top edge green or red for how it did in PLS
      g.fillStyle = alt ? 'rgba(244,114,182,.07)' : 'rgba(25,230,255,.035)'; g.fillRect(xa, top - 6, wd, plotH - top + 6);
      g.fillStyle = good ? 'rgba(0,245,155,.7)' : 'rgba(255,46,110,.7)'; g.fillRect(xa, top - 6, wd, 2); continue;
    }
    g.fillStyle = good ? 'rgba(0,245,155,.045)' : 'rgba(255,46,110,.045)'; g.fillRect(xa, top - 6, wd, plotH - top + 6);
    g.fillStyle = good ? 'rgba(0,245,155,.7)' : 'rgba(255,46,110,.7)'; g.fillRect(xa, top - 6, wd, 2);
  }
  // volume
  if (vMax > 0) for (let i = i0; i <= end; i++) { const hV = (b.v[i] || 0) / vMax * volH; if (hV < 0.5) continue; g.fillStyle = b.c[i] >= b.o[i] ? 'rgba(0,245,155,.22)' : 'rgba(255,46,110,.22)'; g.fillRect(x(i) - Math.max(0.5, cw * 0.35), plotH - hV, Math.max(1, cw * 0.7), hV); }
  // candles (the newest one grows in while playing)
  const growK = rp.playing ? Math.min(1, (now - rp.grow) / Math.max(60, Math.min(220, 900 / RP_SPEEDS[rp.speed]))) : 1;
  const bw = Math.max(1, cw * 0.68);
  for (let i = i0; i <= end; i++) {
    const up = b.c[i] >= b.o[i], col = up ? '#00f59b' : '#ff2e6e';
    const k = i === cur ? growK : 1, mid = (b.o[i] + b.c[i]) / 2;
    const hh = mid + (b.h[i] - mid) * k, ll = mid + (b.l[i] - mid) * k, oo = mid + (b.o[i] - mid) * k, cc = mid + (b.c[i] - mid) * k;
    g.globalAlpha = i < s.start ? 0.4 : 1; g.strokeStyle = g.fillStyle = col;
    const xx = Math.round(x(i)) + 0.5; g.lineWidth = 1; g.beginPath(); g.moveTo(xx, y(hh)); g.lineTo(xx, y(ll)); g.stroke();
    const t1 = y(Math.max(oo, cc)), t2 = y(Math.min(oo, cc));
    g.fillRect(Math.round(x(i) - bw / 2), t1, Math.max(1, Math.round(bw)), Math.max(1, t2 - t1));
  }
  g.globalAlpha = 1;
  // strategy lines
  g.lineWidth = 1.7; g.lineJoin = 'round';
  const bH = lines.find((L) => L.band === 'hi'), bL = lines.find((L) => L.band === 'lo');
  if (bH && bL) {   // HEX ⇄ eHEX: the "usual gap" band, shaded; a close above it or below it is a switch
    g.fillStyle = 'rgba(148,163,184,.07)';
    let seg = [];
    const flush = () => { if (seg.length > 1) { g.beginPath(); seg.forEach((i, j) => (j ? g.lineTo(x(i), y(bH.v[i])) : g.moveTo(x(i), y(bH.v[i])))); for (let j = seg.length - 1; j >= 0; j--) g.lineTo(x(seg[j]), y(bL.v[seg[j]])); g.closePath(); g.fill(); } seg = []; };
    for (let i = i0; i <= end; i++) { if (isFinite(bH.v[i]) && isFinite(bL.v[i])) seg.push(i); else flush(); }
    flush();
  }
  for (const L of lines) { g.strokeStyle = L.col; g.globalAlpha = L.thin ? 0.6 : 0.9; g.lineWidth = L.thin ? 1.2 : 1.7; g.setLineDash(L.dash ? [4, 4] : []); g.beginPath(); let on = false; for (let i = i0; i <= end; i++) { if (!isFinite(L.v[i])) { on = false; continue; } const yy = y(L.v[i]); on ? g.lineTo(x(i), yy) : g.moveTo(x(i), yy); on = true; } g.stroke(); }
  g.setLineDash([]); g.lineWidth = 1.7;
  g.globalAlpha = 1;
  // each trade: buy -> sell, green if it made money; its result stays next to the sell
  g.lineWidth = 1.6; g.setLineDash([5, 4]);
  for (const t of s.trades) if (t.exitI >= i0 && t.entryI <= end && !t.alt) { g.strokeStyle = t.pnl > 0 ? 'rgba(0,245,155,.8)' : 'rgba(255,46,110,.8)'; g.beginPath(); g.moveTo(x(Math.max(t.entryI, i0)), y(t.entry)); g.lineTo(x(Math.min(t.exitI, end)), y(t.exit)); g.stroke(); }
  if (s.pos && !s.pos.alt && s.pos.i <= end) { g.strokeStyle = 'rgba(226,232,240,.55)'; g.beginPath(); g.moveTo(x(Math.max(s.pos.i, i0)), y(s.pos.entry)); g.lineTo(x(end), y(b.c[end])); g.stroke(); }
  g.setLineDash([]);
  g.font = '700 10px Barlow, system-ui, sans-serif'; let lastPill = -1e9;
  if (cw >= 2.5) for (const t of s.trades) if (t.exitI >= i0 && t.exitI <= end && !t.split) {
    const xx = x(t.exitI); if (xx - lastPill < 46) continue;
    const yy = Math.max(top + 10, y(b.h[t.exitI]) - 22);
    lastPill = rpPill(g, xx, yy, rpPct(t.pct), t.pnl > 0 ? '#00f59b' : '#ff6b8e', 'rgba(7,9,14,.82)')[1];
  }
  // open trade's entry / stop / target lines
  g.lineWidth = 1; g.setLineDash([3, 4]); g.font = '10px ui-monospace, monospace';
  if (s.pos && !s.pos.alt && !rp.pan) for (const [v, col, t] of [[s.pos.entry, '#cbd5e1', 'entry'], [s.pos.stop, '#ff2e6e', 'stop'], [s.pos.tp, '#00f59b', 'target']]) if (v) { const yy = Math.round(y(v)) + 0.5; g.strokeStyle = col; g.beginPath(); g.moveTo(x(Math.max(s.pos.i, i0)) - cw / 2, yy); g.lineTo(plotW, yy); g.stroke(); g.fillStyle = col; g.textAlign = 'right'; g.fillText(t, plotW - 4, yy - 3); g.textAlign = 'left'; }
  g.setLineDash([]);
  // buy / sell markers (they pop in)
  const popOf = (e) => { const f = rp.fx.find((q) => q.k === 'pop' && q.i === e.i && q.side === e.side); if (!f) return 1; const k = Math.min(1, (now - f.t0) / 380); return k < 1 ? 1 + 0.9 * Math.sin(k * Math.PI) : 1; };
  for (const e of s.events) {
    if (e.i < i0 || e.i > end || e.sw) continue;
    if (e.swFrom !== undefined && s.S.pair) {   // HEX ⇄ eHEX: a diamond under the candle, pink into the other one
      const xx = x(e.i), yy = y(b.l[e.i]) + 13, z = popOf(e) * Math.max(4.5, Math.min(7, cw * 0.9));
      g.fillStyle = e.alt ? '#f472b6' : '#19e6ff'; g.strokeStyle = '#05070c'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xx, yy - z); g.lineTo(xx + z, yy); g.lineTo(xx, yy + z); g.lineTo(xx - z, yy); g.closePath(); g.fill(); g.stroke(); continue;
    }
    const buy = e.side === 'buy', xx = x(e.i), small = e.adj || e.split, yy = buy ? y(b.l[e.i]) + 12 : y(b.h[e.i]) - 12, z = popOf(e) * Math.max(small ? 2.5 : 4.5, Math.min(small ? 4 : 7, cw * 0.9));
    g.fillStyle = buy ? '#19e6ff' : small ? '#f59e0b' : (e.pct > 0 ? '#00f59b' : '#ff2e6e'); g.strokeStyle = '#05070c'; g.lineWidth = 1.5; g.beginPath();
    if (buy) { g.moveTo(xx, yy - z); g.lineTo(xx - z, yy + z * 0.7); g.lineTo(xx + z, yy + z * 0.7); } else { g.moveTo(xx, yy + z); g.lineTo(xx - z, yy - z * 0.7); g.lineTo(xx + z, yy - z * 0.7); }
    g.closePath(); g.fill(); g.stroke();
  }
  // when zoomed in enough: how much each buy got, under its marker
  if (cw >= 7) {
    g.font = '700 9.5px Barlow, system-ui, sans-serif'; g.textAlign = 'center'; let lastX = -1e9;
    for (const e of s.events) {
      if (e.side !== 'buy' || e.i < i0 || e.i > end) continue;
      const xx = x(e.i); if (xx - lastX < 64) continue; lastX = xx;
      const t = `+${rpCompact(e.qty)} ${e.sym ? rpName(e.sym) : rp.sym}`, yy = Math.min(plotH - volH - 4, y(b.l[e.i]) + 30);
      g.fillStyle = 'rgba(5,7,12,.75)'; const w = g.measureText(t).width + 8; g.fillRect(xx - w / 2, yy - 10, w, 13); g.fillStyle = '#67e8f9'; g.fillText(t, xx, yy);
    }
    g.textAlign = 'left';
  }
  // floating labels: "BUY" and each closed trade's result rise and fade
  for (const f of rp.fx) if (f.k === 'pnl' && f.i >= i0 && f.i <= end) {
    const k = (now - f.t0) / 1700; if (k > 1 || k < 0) continue;
    const yy = Math.max(top + 14, y(f.px) - 26 - (f.lift || 0) - k * 30);
    g.globalAlpha = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.55) / 0.45);
    g.font = `800 ${f.text === 'BUY' ? 12 : 15}px Barlow, system-ui, sans-serif`;
    rpPill(g, x(f.i), yy, f.text, f.col, 'rgba(5,7,12,.9)');
  }
  g.globalAlpha = 1;
  rp.fx = rp.fx.filter((f) => now - f.t0 < 1800);
  // "now" and the last price
  if (s.i >= s.start && !rp.pan) {
    const xn = x(cur) + cw / 2, a = s.done ? 0.35 : rp.playing ? 0.5 + 0.3 * Math.sin(now / 260) : 0.7;
    g.strokeStyle = `rgba(250,204,21,${a})`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xn, top - 8); g.lineTo(xn, plotH); g.stroke();
    if (!s.done) { g.fillStyle = '#facc15'; g.font = '800 9.5px Barlow, system-ui, sans-serif'; g.fillText('NOW', Math.min(xn + 4, plotW - 24), top - 10 + 10); }
    const yy = y(b.c[cur]); g.font = '700 10.5px ui-monospace, monospace'; g.fillStyle = '#facc15'; g.fillRect(plotW + futureW + 1, yy - 8, axisW - 2, 16); g.fillStyle = '#05070c'; g.fillText(rpFmt(b.c[cur]), plotW + futureW + 5, yy + 4, axisW - 10);
  }
  // the hidden future
  g.save(); g.beginPath(); g.rect(plotW, 0, futureW, plotH); g.clip();
  g.fillStyle = 'rgba(255,255,255,.02)'; g.fillRect(plotW, 0, futureW, plotH);
  if (!s.done && !rp.pan) { g.strokeStyle = 'rgba(148,163,184,.10)'; g.lineWidth = 5; const off = rp.playing ? (now / 40) % 14 : 0; for (let k = -plotH; k < futureW + plotH; k += 14) { g.beginPath(); g.moveTo(plotW + k + off, 0); g.lineTo(plotW + k + off - plotH, plotH); g.stroke(); } }
  g.restore();
  if (!rp.pan) { g.fillStyle = '#7c8aa0'; g.textAlign = 'center'; g.font = '700 16px Barlow, system-ui, sans-serif'; g.fillText(s.done ? '' : '?', plotW + futureW / 2, plotH - volH - 14); g.textAlign = 'left'; }
  // legend
  g.font = '600 10.5px Barlow, system-ui, sans-serif'; let lx = 10;
  g.fillStyle = '#94a3b8'; g.fillText(`${rp.sym} · price in ${s.cfg.unit === 'usd' ? 'dollars' : 'PLS'}${rp.pan ? ` · looking back ${rp.pan} candles` : ''}`, 10, 15);
  for (const L of lines) { g.fillStyle = L.col; g.fillRect(lx, 22, 10, 2.5); g.fillStyle = '#cbd5e1'; g.fillText(L.label, lx + 14, 27); lx += g.measureText(L.label).width + 26; }
  // crosshair
  if (rp.hover != null && rp.hover >= i0 && rp.hover <= end) {
    const xx = Math.round(x(rp.hover)) + 0.5; g.strokeStyle = 'rgba(226,232,240,.35)'; g.lineWidth = 1; g.setLineDash([3, 3]);
    g.beginPath(); g.moveTo(xx, top - 6); g.lineTo(xx, plotH); g.stroke();
    const hy = rp.hoverY; if (hy > top && hy < plotH - volH) { g.beginPath(); g.moveTo(0, Math.round(hy) + 0.5); g.lineTo(plotW + futureW, Math.round(hy) + 0.5); g.stroke(); g.setLineDash([]); const v = lo + (1 - (hy - top) / (plotH - volH - top - 6)) * (hi - lo); g.fillStyle = '#e2e8f0'; g.fillRect(plotW + futureW + 1, hy - 8, axisW - 2, 16); g.fillStyle = '#05070c'; g.font = '700 10.5px ui-monospace, monospace'; g.fillText(rpFmt(v), plotW + futureW + 5, hy + 4); }
    g.setLineDash([]);
  }
  // a flash around the chart when a trade happens
  if (rp.flash) { const k = (now - rp.flash.t0) / 600; if (k < 1) { g.strokeStyle = `rgba(${rp.flash.col},${0.9 * (1 - k)})`; g.lineWidth = 5 * (1 - k) + 1; g.strokeRect(1, 1, W - 2, H - 2); } else rp.flash = null; }
  const nb = $('rp-now'); if (nb) nb.classList.toggle('hidden', !rp.pan);
  rpDrawEquity(); rpDrawTimeline();
}
// Your balance (cyan area) against just holding (grey) and, in PLS mode, just keeping your PLS (purple), for the
// whole replay; underneath, how far below its own high your balance was (drops), and how much of it was invested.
function rpDrawEquity() {
  const s = rp.sim, C = rpCanvas('rp-eq'); if (!s || !C) return;
  const { g, W, H } = C, bal0 = s.cfg.startBal, pls = s.cfg.unit === 'pls', inUsd = pls && rp.eqView === 'usd';
  const total = s.bars.length - s.start, eq = s.equity;
  g.fillStyle = '#0b0c0f'; g.fillRect(0, 0, W, H);
  if (!eq.length) { g.fillStyle = '#7c8aa0'; g.font = '12px Barlow, system-ui, sans-serif'; g.fillText('Fills in when you press ▶ Play', 12, H / 2 + 4); rp.eqGeo = null; return; }
  const k = (i) => (inUsd ? rpUsdAt(s, i) : 1);
  // Same opening conversion and starting peak as rpStats, before the first candle moves.
  const base = inUsd ? bal0 * rpUsdFill(s, s.start) || null : bal0;
  const lines = [
    { label: 'you', col: '#19e6ff', w: 2, v: (p) => (inUsd ? p.usd : p.v) },
    { label: `hold ${rp.sym}`, col: 'rgba(148,163,184,.85)', w: 1.4, v: (p) => { const x = k(p.i); return x == null ? null : rpHoldValue(s, p.i) * x; } },
  ];
  if (rp.second) {
    lines[0].label = 'A';
    lines.push({label:'B', col:'#ffba52', w:2, v:p => {
      const other = rp.second.equity[p.i - s.start];
      return inUsd ? other.usd : other.v;
    }});
  }
  if (pls) lines.push({ label: 'keep PLS', col: '#a78bfa', w: 1.2, dash: true, v: (p) => { const x = k(p.i); return x == null ? null : bal0 * x; } });
  // sample about one point per pixel; drops and invested share are kept up to date as the replay grows
  const RW = W < 560 ? 106 : 118, x0 = 6, w = W - RW - x0 - 6, mainH = H * 0.64, ddTop = mainH + 6, ddH = H - ddTop - 12, shY = H - 7;
  const key = `${eq.length}|${W}|${rp.eqView}`;
  if (!rp.eqCache || rp.eqCache.key !== key || rp.eqCache.sim !== s) {
    const c = rp.eqCache && rp.eqCache.sim === s && rp.eqCache.view === rp.eqView ? rp.eqCache : { sim: s, view: rp.eqView, n: 0, peak: base ?? -Infinity, dd: [], worst: 0 };
    for (let j = c.n; j < eq.length; j++) { const rate = k(eq[j].i), v = rate == null ? null : eq[j].mark * rate; if (v != null && isFinite(v)) { c.peak = Math.max(c.peak, v); c.dd[j] = v / c.peak - 1; c.worst = Math.min(c.worst, c.dd[j]); } else c.dd[j] = 0; }
    c.n = eq.length; c.key = key;
    const step = Math.max(1, Math.floor(eq.length / Math.max(60, w))); c.pts = []; for (let j = 0; j < eq.length; j += step) c.pts.push(j); if (c.pts[c.pts.length - 1] !== eq.length - 1) c.pts.push(eq.length - 1);
    rp.eqCache = c;
  }
  const c = rp.eqCache;
  const rk = `${s.start}|${rp.eqView}`;
  if (!rp.eqRange || rp.eqRange.n > eq.length || rp.eqRange.sim !== s || rp.eqRange.key !== rk) rp.eqRange = { sim: s, key: rk, n: 0, lo: Infinity, hi: -Infinity };
  for (let j = rp.eqRange.n; j < eq.length; j++) for (const L of lines) { const v = L.v(eq[j]); if (v != null && isFinite(v)) { rp.eqRange.lo = Math.min(rp.eqRange.lo, v); rp.eqRange.hi = Math.max(rp.eqRange.hi, v); } }
  rp.eqRange.n = eq.length;
  let lo = rp.eqRange.lo, hi = rp.eqRange.hi;
  if (!(hi >= lo)) { g.fillStyle = '#7c8aa0'; g.font = '12px Barlow, system-ui, sans-serif'; g.fillText('No dollar price for PLS this early: switch to "In PLS"', 12, H / 2 + 4); return; }
  const pad = (hi - lo) * 0.1 || hi * 0.05 || 1; lo -= pad; hi += pad;
  const x = (i) => x0 + w * (i - s.start) / Math.max(1, total - 1), y = (v) => 8 + (mainH - 12) * (1 - (v - lo) / (hi - lo));
  rp.eqGeo = { x0, w, total };
  // the starting balance as a reference line
  const yb = base == null ? NaN : Math.round(y(base)) + 0.5;
  if (yb > 6 && yb < mainH) { g.strokeStyle = 'rgba(148,163,184,.18)'; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(x0, yb); g.lineTo(x0 + w, yb); g.stroke(); g.setLineDash([]); }
  // you: an area with a glow
  const P = c.pts.map((j) => eq[j]);
  g.beginPath(); let started = false;
  for (const p of P) { const v = lines[0].v(p); if (v == null || !isFinite(v)) continue; started ? g.lineTo(x(p.i), y(v)) : g.moveTo(x(p.i), y(v)); started = true; }
  if (started) { const last = P[P.length - 1]; g.lineTo(x(last.i), mainH); g.lineTo(x(P[0].i), mainH); g.closePath(); const ar = g.createLinearGradient(0, 8, 0, mainH); ar.addColorStop(0, 'rgba(25,230,255,.28)'); ar.addColorStop(1, 'rgba(25,230,255,0)'); g.fillStyle = ar; g.fill(); }
  const ends = [];
  for (const L of lines.slice().reverse()) {
    g.lineWidth = L.w; g.strokeStyle = L.col; g.setLineDash(L.dash ? [5, 4] : []); g.beginPath();
    let on = false; for (const p of P) { const v = L.v(p); if (v == null || !isFinite(v)) { on = false; continue; } on ? g.lineTo(x(p.i), y(v)) : g.moveTo(x(p.i), y(v)); on = true; }
    g.stroke();
    const v = L.v(eq[eq.length - 1]); if (v != null && isFinite(v)) ends.push({ L, v, yy: y(v) });
  }
  g.setLineDash([]);
  const last = eq[eq.length - 1], yv = lines[0].v(last);
  if (yv != null) { g.fillStyle = '#19e6ff'; g.shadowColor = '#19e6ff'; g.shadowBlur = 8; g.beginPath(); g.arc(x(last.i), y(yv), 3.5, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0; }
  // drops below your own high (red), on their own scale
  const worst = Math.min(-0.05, c.worst);
  g.fillStyle = 'rgba(255,46,110,.04)'; g.fillRect(x0, ddTop, w, ddH);
  g.beginPath(); g.moveTo(x(P[0].i), ddTop);
  for (const j of c.pts) g.lineTo(x(eq[j].i), ddTop + ddH * (c.dd[j] || 0) / worst);
  g.lineTo(x(P[P.length - 1].i), ddTop); g.closePath(); const dg = g.createLinearGradient(0, ddTop, 0, ddTop + ddH); dg.addColorStop(0, 'rgba(255,46,110,.12)'); dg.addColorStop(1, 'rgba(255,46,110,.5)'); g.fillStyle = dg; g.fill();
  g.font = '600 9.5px Barlow, system-ui, sans-serif'; g.fillStyle = '#ff8fab'; g.fillText(`drops (worst ${rpPct(c.worst * 100)})`, x0 + 4, ddTop + 11);
  // how much of your money was invested, as a strip
  for (let q = 0; q < c.pts.length; q++) { const p = eq[c.pts[q]], sh = p.sh || 0; if (sh <= 0.001) continue; const xa = x(p.i), xb = q + 1 < c.pts.length ? x(eq[c.pts[q + 1]].i) : xa + 1; g.fillStyle = `rgba(25,230,255,${0.15 + 0.75 * sh})`; g.fillRect(xa, shY, Math.max(1, xb - xa), 4); }
  // hover line, in step with the price chart
  if (rp.hover != null && rp.hover >= s.start) { const xx = Math.round(x(rp.hover)) + 0.5; g.strokeStyle = 'rgba(226,232,240,.35)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(xx, 4); g.lineTo(xx, H - 2); g.stroke(); g.setLineDash([]); }
  // labels at the right, pushed apart so they never overlap, kept inside the box
  ends.sort((p, q) => p.yy - q.yy);
  for (let j = 0; j < ends.length; j++) ends[j].ly = Math.max(12, j ? Math.max(ends[j].yy + 3, ends[j - 1].ly + 13) : ends[j].yy + 3);
  for (let j = ends.length - 1; j >= 0; j--) ends[j].ly = Math.min(ends[j].ly, j === ends.length - 1 ? mainH - 2 : ends[j + 1].ly - 13);
  g.font = '700 10.5px ui-monospace, monospace'; g.textAlign = 'right';
  for (const e of ends) { g.fillStyle = e.L.col; g.fillText(`${e.L.label} ${inUsd || !pls ? (inUsd ? rpUsd(e.v).replace(/\.\d\d$/, '') : rpAmt(e.v, 'usd').replace(/\.\d\d$/, '')) : rpAmt(e.v, 'pls').replace(' PLS', '')}`, W - 6, e.ly, RW); }
  g.textAlign = 'left';
}
// The chart and its buttons over the whole screen (plain CSS, so it works on iPhones too)
function rpFull(on) {
  const m = document.querySelector('#rp-modal .rp2-main'); if (!m) return false;
  const now = m.classList.toggle('rp2-fs', on), b = $('rp-fullbtn'); $('rp-modal').classList.toggle('rp-fson', now);
  if (b) { b.textContent = now ? '✕' : '⛶'; b.setAttribute('aria-pressed', now); b.setAttribute('aria-label', now ? 'Leave full screen' : 'Full-screen chart'); }
  rp.hover = null; rpTip(); rp.dirty = true; return now;
}
function bindBacktestMachine() {
  bindGuideLink(rpFromHash, 800);
  window.addEventListener('resize', () => { rp.dirty = true; rp.eqCache = null; if (rp.hover != null) rpTip(); });
  document.addEventListener('keydown', (e) => {
    if (!rpOpen()) return;
    const part = e.isTrusted && typeof winPart === 'function' ? winPart($('rp-modal')) : null;   // Test my trade, Compare… open inside the window: Escape closes that first, as Back does
    if (e.key === 'Escape') { if ($('rp-modal').classList.contains('rp-fson')) rpFull(false); else if (part) part(); else closeBacktestMachine(); return; }
    const row = e.target.closest?.('#rp-feed li[data-ev]'); if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); row.click(); return; }
    if (rp.mt) return;                                                          // Test my trade covers the replay: no key moves what nobody can see
    if (e.key === ' ' && !e.target.closest?.('button,a,summary,select,input,textarea') && rp.sim) { e.preventDefault(); rp.playing ? rpPause() : rpPlay(); }
    else if (e.key === 'ArrowRight' && rp.sim && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) { rpPause(); rpAdvance(1); }
    else if (e.key === 'ArrowLeft' && rp.sim && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) { rp.pan = Math.min(Math.max(0, rp.sim.i - 20), (rp.pan || 0) + 10); rp.dirty = true; }
  });
}
if (typeof module !== 'undefined') module.exports = { rp, rpdOn, rpdPair, rpdDay, rpPeriodName, rpFirstDays, rpPrepare, rpSaveCfg, rpRestoreCfg, rpToTests, rpHeldBack, rpFitTok, RP_PRESETS, rpErrSay, rpDateSpots, rpRoundEnd, rpAlternatives, rpAlign, rpStepBoth, rpPairPrep, rpPairSim, RP_PAIR, rpSizePrep, RP_SIZING, rpTrendPrep, rpNew, rpStep, rpRunAll, rpLateRun, rpLateLine, rpStats, rpOrder, rpUsdAt, rpCashOut, RP_PERIODS, RP_STOPS, RP_TARGETS, rpRoute, rpSwap, rpHoldValue, RP_FEE, RP_STRATS, RP_START, RP_SIZES, RP_DEFAULT_SIZE, rpLean, rpRunSteps, rpNewSteps, rpTrendView, rpWhole, rpSlices, rpPlsAt };
