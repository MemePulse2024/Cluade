// Honest strategy research on PulseChain history: walk-forward, real costs, compared with holding.
// Run after fetch.js:  node terminal/research/test.js
//
// How every number below is made:
//   - Daily closes in USD, built from the PulseX hourly data (closing price of each UTC day).
//   - Signals use day d's close; the trade happens at day d+1's close (no peeking at the future).
//   - Every buy and every sell costs 0.6% (PulseX 0.29% fee + 0.3% slippage), like the app's "realistic".
//   - Walk-forward: settings are chosen ONLY on the history before each 120-day test window, then that window
//     is traded with them. The test windows are stitched together: that is the out-of-sample result.
//   - Out of the market = holding USD stablecoins (0% return).
const fs = require("node:fs");
const path = require("node:path");

const COST = 0.006;
const TOKENS = ["PLS", "PLSX", "HEX", "INC", "EHEX"];
// TF = hours per candle: 24 (1D, default), 4 (4h) or 1 (1h). Windows stay 120 days test / 240 days first training.
const TF = Number(process.env.TF || 24);
const PER_DAY = 24 / TF;
const TEST_DAYS = 120 * PER_DAY, MIN_TRAIN = 240 * PER_DAY;   // (in candles)
const WEEK = 7 * PER_DAY;

function daily(sym) {
  const rows = JSON.parse(fs.readFileSync(path.join(__dirname, "data", sym + ".json")));
  const byDay = new Map();
  for (const [t, p] of rows) byDay.set(Math.floor(t / (TF * 3600)), p);
  return [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([d, p]) => ({ d, p }));
}
const sma = (a, n, i) => { if (i < n - 1) return NaN; let s = 0; for (let j = i - n + 1; j <= i; j++) s += a[j]; return s / n; };
const maxN = (a, n, i) => { let m = -Infinity; for (let j = Math.max(0, i - n); j < i; j++) m = Math.max(m, a[j]); return m; };
const minN = (a, n, i) => { let m = Infinity; for (let j = Math.max(0, i - n); j < i; j++) m = Math.min(m, a[j]); return m; };

// Each rule returns, for every day i, the position wanted after day i's close: 1 = hold the token, 0 = USD.
const RULES = {
  trend: { grid: [20, 50, 100, 150], pos: (p, n) => p.map((_, i) => (p[i] > sma(p, n, i) ? 1 : 0)), name: (n) => `price above its ${n}-day average` },
  cross: { grid: [[10, 30], [20, 50], [20, 100], [50, 150]], pos: (p, [f, s]) => p.map((_, i) => (sma(p, f, i) > sma(p, s, i) ? 1 : 0)), name: ([f, s]) => `${f}-day average above ${s}-day` },
  breakout: {
    grid: [[10, 5], [20, 10], [30, 15], [50, 20]],
    pos: (p, [n, k]) => { let on = 0; return p.map((_, i) => { if (i < n) return 0; if (!on && p[i] > maxN(p, n, i)) on = 1; else if (on && p[i] < minN(p, k, i)) on = 0; return on; }); },
    name: ([n, k]) => `buy a ${n}-day high, sell a ${k}-day low`,
  },
};

// Equity of holding `pos` (decided at close i, applied from i to i+1), with costs on every change.
function run(p, pos, from, to) {
  let eq = 1, held = 0, trades = 0;
  const curve = [];
  for (let i = from; i < to; i++) {
    const want = pos[i - 1] ?? 0;                      // decided yesterday
    if (want !== held) { eq *= 1 - COST; held = want; trades++; }
    if (held) eq *= p[i] / p[i - 1];
    curve.push(eq);
  }
  return { eq, trades, curve };
}
const maxDD = (c) => { let pk = -Infinity, dd = 0; for (const x of c) { pk = Math.max(pk, x); dd = Math.min(dd, x / pk - 1); } return dd; };
const score = (r) => r.eq;   // choose settings by final equity on the training history

function walkForward(p, rule) {
  const cache = new Map(rule.grid.map((g) => [JSON.stringify(g), rule.pos(p, g)]));
  let eq = 1, trades = 0, wins = 0, windows = 0;
  const curve = [], picks = [];
  for (let s = MIN_TRAIN; s < p.length; s += TEST_DAYS) {
    const e = Math.min(p.length, s + TEST_DAYS);
    let best = null;
    for (const g of rule.grid) { const r = run(p, cache.get(JSON.stringify(g)), 1, s); if (!best || score(r) > score(best.r)) best = { g, r }; }
    const t = run(p, cache.get(JSON.stringify(best.g)), s, e);
    for (const x of t.curve) curve.push(eq * x);
    eq *= t.eq; trades += t.trades; windows++; if (t.eq > 1) wins++;
    picks.push(rule.name(best.g));
  }
  return { eq, trades, wins, windows, dd: maxDD([1, ...curve]), picks };
}

// Rotation across all tokens: each week hold the one with the best L-day return, if it's above its 50-day average.
function rotation(all, L) {
  const days = all[0].map((x) => x.d);
  const P = all.map((s) => s.map((x) => x.p));
  const pos = days.map(() => -1);
  for (let i = 0; i < days.length; i++) {
    if (i < 60 || i % WEEK) { pos[i] = i ? pos[i - 1] : -1; continue; }
    let best = -1, bestR = 0;
    P.forEach((p, k) => { const r = p[i] / p[i - L] - 1; if (r > bestR && p[i] > sma(p, 50, i)) { best = k; bestR = r; } });
    pos[i] = best;
  }
  return { days, P, pos };
}
function runRot({ P, pos }, from, to) {
  let eq = 1, held = -1, trades = 0;
  const curve = [];
  for (let i = from; i < to; i++) {
    const want = pos[i - 1];
    if (want !== held) { eq *= (1 - COST) ** ((held >= 0) + (want >= 0)); held = want; trades++; }
    if (held >= 0) eq *= P[held][i] / P[held][i - 1];
    curve.push(eq);
  }
  return { eq, trades, curve };
}

// ----------------------------------------------------------------- report
const pct = (x) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(0)}%`;
// QUOTE=PLS: price every token in PLS and hold PLS when out of the market (how the app trades: token/PLS pairs)
const QUOTE = process.env.QUOTE || "USD";
let series = Object.fromEntries(TOKENS.map((t) => [t, daily(t)]));
if (QUOTE === "PLS") {
  const pls = new Map(series.PLS.map((x) => [x.d, x.p]));
  delete series.PLS;
  TOKENS.splice(TOKENS.indexOf("PLS"), 1);
  for (const t of TOKENS) series[t] = series[t].filter((x) => pls.has(x.d)).map((x) => ({ d: x.d, p: x.p / pls.get(x.d) }));
  console.log("Prices in PLS. Out of the market = holding PLS.");
}
// align all tokens on the days they all have
const common = TOKENS.map((t) => new Set(series[t].map((x) => x.d))).reduce((a, b) => new Set([...a].filter((d) => b.has(d))));
for (const t of TOKENS) series[t] = series[t].filter((x) => common.has(x.d));
const n = series[TOKENS[0]].length;
const iso = (d) => new Date(d * TF * 3600000).toISOString().slice(0, 10);
console.log(`Timeframe: ${TF === 24 ? '1D' : TF + 'h'} candles. Rule lengths below are in candles.`);
const s0 = series[TOKENS[0]];
console.log(`Daily closes ${iso(s0[0].d)} → ${iso(s0[n - 1].d)} (${n} days). Out-of-sample from ${iso(s0[MIN_TRAIN].d)} (${n - MIN_TRAIN} days).\n`);

const results = [];
console.log("TOKEN  RULE       OUT-OF-SAMPLE  HOLDING  WORST DROP (rule / holding)  TRADES  WINDOWS UP");
for (const t of TOKENS) {
  const p = series[t].map((x) => x.p);
  const hold = run(p, p.map(() => 1), MIN_TRAIN, n);
  for (const [rk, rule] of Object.entries(RULES)) {
    const r = walkForward(p, rule);
    results.push({ t, rk, r, hold });
    console.log(`${t.padEnd(6)} ${rk.padEnd(10)} ${pct(r.eq - 1).padStart(13)}  ${pct(hold.eq - 1).padStart(7)}  ${pct(r.dd).padStart(10)} / ${pct(maxDD([1, ...hold.curve])).padEnd(14)} ${String(r.trades).padStart(6)}  ${r.wins}/${r.windows}`);
  }
}
console.log("\nROTATION (best recent riser among all 5, weekly, only if above its 50-day average):");
const all = TOKENS.map((t) => series[t]);
for (const L of [14, 28, 56]) {
  const rot = rotation(all, L);
  const r = runRot(rot, MIN_TRAIN, n);
  console.log(`  lookback ${L} days: ${pct(r.eq - 1)} · worst drop ${pct(maxDD([1, ...r.curve]))} · ${r.trades} switches`);
}
const eqw = TOKENS.map((t) => { const p = series[t].map((x) => x.p); return p[n - 1] / p[MIN_TRAIN - 1]; });
console.log(`  (holding all 5 equally: ${pct(eqw.reduce((a, b) => a + b) / eqw.length - 1)})`);

// Luck check: how often does a strategy that's in the market the same fraction of the time, at random, do as well?
console.log("\nLUCK CHECK: share of 2,000 random in/out strategies (same time in market, same number of switches) that did at least as well:");
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
for (const { t, rk, r } of results.filter((x) => x.r.eq > x.hold.eq && x.r.eq > 1)) {
  const p = series[t].map((x) => x.p);
  const rule = RULES[rk];
  // time in market of the real strategy's stitched out-of-sample positions (approximate by its best-on-all-data setting)
  const g = rule.grid.reduce((b, gg) => (run(p, rule.pos(p, gg), MIN_TRAIN, n).eq > run(p, rule.pos(p, b), MIN_TRAIN, n).eq ? gg : b));
  const pos = rule.pos(p, g).slice(MIN_TRAIN - 1, n - 1);
  const inMkt = pos.reduce((a, b) => a + b, 0) / pos.length;
  const blocks = Math.max(1, Math.round(r.trades / 2));
  let better = 0;
  for (let k = 0; k < 2000; k++) {
    const rp = new Array(n).fill(0);
    for (let b = 0; b < blocks; b++) {
      const len = Math.max(1, Math.round(((n - MIN_TRAIN) * inMkt) / blocks));
      const st = MIN_TRAIN + Math.floor(rnd() * (n - MIN_TRAIN - len));
      for (let i = st; i < st + len; i++) rp[i] = 1;
    }
    if (run(p, rp, MIN_TRAIN, n).eq >= r.eq) better++;
  }
  console.log(`  ${t} ${rk}: ${(better / 20).toFixed(1)}% of random strategies did as well (lower = less likely to be luck)`);
}

// ---- Is the rotation real? 1) choose its lookback walk-forward, 2) compare with random weekly rotations.
{
  const Ls = [7, 14, 21, 28, 56];
  const rots = Object.fromEntries(Ls.map((L) => [L, rotation(all, L)]));
  let eq = 1, picks = [];
  for (let s = MIN_TRAIN; s < n; s += TEST_DAYS) {
    const e = Math.min(n, s + TEST_DAYS);
    const best = Ls.reduce((b, L) => (runRot(rots[L], 60, s).eq > runRot(rots[b], 60, s).eq ? L : b));
    eq *= runRot(rots[best], s, e).eq;
    picks.push(best);
  }
  console.log(`\nROTATION, lookback chosen walk-forward (from ${Ls.join("/")} days): ${pct(eq - 1)} · chose ${picks.join(",")}`);
  // random: every week pick one of the tokens (or cash/PLS) at random, same weekly rhythm
  const P = all.map((s) => s.map((x) => x.p));
  let beat = 0;
  for (let k = 0; k < 2000; k++) {
    const pos = new Array(n).fill(-1);
    for (let i = 60; i < n; i++) pos[i] = i % WEEK ? pos[i - 1] : Math.floor(rnd() * (P.length + 1)) - 1;
    if (runRot({ P, pos }, MIN_TRAIN, n).eq >= eq) beat++;
  }
  console.log(`  ${(beat / 20).toFixed(1)}% of 2,000 random weekly rotations did at least as well`);
}
