// STRATEGY LAB: every strategy PulseSignal has, on every core token and timeframe, on candles built from every
// PulseX swap (research/fetch-swaps.js). Outside the app on purpose: this is the testing bench.
//
// Honest by construction:
//   • walk-forward: settings are learned only on earlier candles, then judged on the next stretch they never saw
//     (4 unseen stretches covering the last 60% of history; a gap is left between learning and testing);
//   • the app's own engine (js/08-backtest.js) does the trading: fills at the next candle's open, PulseX fee +
//     slippage on every buy and sell, stop/target in the same candle always counted as the stop;
//   • luck check: each result is compared with hundreds of versions that enter at RANDOM times with the same
//     exits and the same number of trades. Beating random 95%+ of the time is the bar for "not luck".
//
//   node research/strategy-lab.js                 # everything (4 CPU threads)
//   TOKENS=HEX TFS=1h node research/strategy-lab.js
const path = require("node:path");
const fs = require("node:fs");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const C = require("./lib/candles.js");

const UNIT = (process.env.UNIT || "usd").toLowerCase();   // usd (as the app) or pls (priced in PLS, from the very first swap)
const OUT = path.join(__dirname, "results", UNIT);
const GENS = Number(process.env.GENS || 8);
const RAND_RUNS = Number(process.env.RAND || 200);

// ---------- the Backtest Machine's simple all-in / all-out strategies (js/08b-backtest-machine.js) ----------
const sma = (a, n) => { const o = new Float64Array(a.length).fill(NaN); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
const ema = (a, n) => { const o = new Float64Array(a.length), k = 2 / (n + 1); o[0] = a[0]; for (let i = 1; i < a.length; i++) o[i] = a[i] * k + o[i - 1] * (1 - k); return o; };
function rsi14(c) { const n = c.length, o = new Float64Array(n).fill(50); let g = 0, l = 0; for (let i = 1; i < n; i++) { const d = c[i] - c[i - 1], gg = d > 0 ? d : 0, ll = d < 0 ? -d : 0; if (i <= 14) { g += gg / 14; l += ll / 14; if (i === 14) o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } else { g = (g * 13 + gg) / 14; l = (l * 13 + ll) / 14; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } return o; }
function supertrend(h, l, c, p, m) {
  const n = c.length, dir = new Int8Array(n).fill(1); let atr = 0, up = 0, dn = 0;
  for (let i = 0; i < n; i++) {
    const tr = i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : h[i] - l[i];
    atr = i < p ? (atr * i + tr) / (i + 1) : (atr * (p - 1) + tr) / p;
    const mid = (h[i] + l[i]) / 2, bu = mid + m * atr, bd = mid - m * atr;
    up = i && (bu < up || c[i - 1] > up) ? bu : i ? up : bu;
    dn = i && (bd > dn || c[i - 1] < dn) ? bd : i ? dn : bd;
    dir[i] = i ? (dir[i - 1] === 1 ? (c[i] < dn ? -1 : 1) : (c[i] > up ? 1 : -1)) : 1;
  }
  return dir;
}
// each returns want[i] = 1 to hold after candle i closes (acted on at the next candle's open)
const SIMPLE = {
  shield: { name: "Trend Shield (price above its average)", grid: [10, 20, 30, 50, 100, 150, 200].map((n) => ({ n })),
    want: (b, p) => { const m = sma(b.c, p.n); return Uint8Array.from(b.c, (x, i) => (x > m[i] ? 1 : 0)); } },
  ema: { name: "EMA crossover", grid: [[5, 20], [9, 21], [12, 26], [20, 50], [50, 200]].map(([fast, slow]) => ({ fast, slow })),
    want: (b, p) => { const f = ema(b.c, p.fast), s = ema(b.c, p.slow); return Uint8Array.from(b.c, (_, i) => (i > p.slow && f[i] > s[i] ? 1 : 0)); } },
  rsi: { name: "RSI dip-buy", grid: [20, 25, 30, 35].flatMap((low) => [60, 65, 70, 75].map((high) => ({ low, high }))),
    want: (b, p) => { const r = rsi14(b.c), w = new Uint8Array(b.c.length); let on = 0; for (let i = 15; i < r.length; i++) { if (!on && r[i] < p.low) on = 1; else if (on && r[i] > p.high) on = 0; w[i] = on; } return w; } },
  supertrend: { name: "Supertrend flip", grid: [[10, 2], [10, 3], [10, 4], [20, 3]].map(([p, m]) => ({ p, m })),
    want: (b, p) => { const d = supertrend(b.h, b.l, b.c, p.p, p.m); return Uint8Array.from(d, (x) => (x === 1 ? 1 : 0)); } },
};
// open-to-open, cost charged on every buy and every sell
function runWant(b, want, i0, i1, cost) {
  let eq = 1, held = 0, trades = 0, inBars = 0, peak = 1, dd = 0, entryEq = 1, wins = 0;
  const curve = [], spans = []; let openAt = -1;
  for (let i = i0; i < i1; i++) {
    const w = i > 0 ? want[i - 1] : 0;
    if (w !== held) {
      eq *= 1 - cost;
      if (w) { entryEq = eq; openAt = i; } else { trades++; if (eq > entryEq) wins++; spans.push(i - openAt); }
      held = w;
    }
    if (held) { eq *= (i + 1 < i1 ? b.o[i + 1] : b.c[i]) / b.o[i]; inBars++; }   // last candle of the window: its own close, never the next candle's price
    if (eq > peak) peak = eq; dd = Math.max(dd, 1 - eq / peak);
    curve.push(eq);
  }
  if (held) { eq *= 1 - cost; trades++; if (eq > entryEq) wins++; spans.push(i1 - openAt); curve[curve.length - 1] = eq; }
  return { ret: eq - 1, trades, wins, dd, exposure: inBars / Math.max(1, i1 - i0), curve, spans };
}

// ---------- the 8 AI rules, one at a time: the app's genetic search, kept to a single rule ----------
async function optimiseRule(E, ind, i0, i1, rule, rng, seeds, gens, costs) {
  const minTrades = Math.max(8, Math.min(25, Math.floor((i1 - i0) / 400)));
  const cache = new Map();
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const fix = (g) => E.btNormalize({ ...g, rule });
  const evalG = (g) => { const k = E.btKey(g); let r = cache.get(k); if (!r) { const m = E.btSimulate(ind, g, costs, E.BT_CFG, i0, i1, false); r = { g, m, f: E.btFitness(m, minTrades) }; cache.set(k, r); } return r; };
  let pop = [], seen = new Set();
  const push = (g) => { const gg = fix(g), k = E.btKey(gg); if (!seen.has(k)) { seen.add(k); pop.push(gg); } };
  for (const s of seeds) if (s) push(s);
  push(E.BT_DEFAULTS[rule]);
  let guard = 0;
  while (pop.length < 40 && guard++ < 1000) push(E.btRandomGenome(rng, rule));
  let ranked = [];
  for (let gen = 0; gen <= gens; gen++) {
    for (const g of pop) evalG(g);
    ranked = [...cache.values()].sort((a, b) => b.f - a.f);
    if (gen === gens) break;
    const el = ranked.slice(0, 8);
    pop = []; seen = new Set(); for (const e of el) push(e.g);
    guard = 0;
    while (pop.length < 40 && guard++ < 600) { const r = rng(); if (r < 0.15) push(E.btRandomGenome(rng, rule)); else if (r < 0.5) push(E.btCrossover(rng, pick(el).g, pick(el).g)); else push(E.btMutate(rng, pick(el).g)); }
  }
  return ranked[0];
}

// Trade (almost) the whole chart:
//   FULL_START: the first candle a strategy may trade. Its indicators need some candles first (RSI, ATR and
//   Bollinger bands use 14-20), so trading starts at candle 30, and nothing before it is ever skipped otherwise.
//   Walk-forward: learn on the first 15% only, then trade the other 85% in 6 back-to-back stretches with no gaps,
//   re-learning before each one on everything before it (never on the stretch itself or anything later).
const FULL_START = 30, WF_LEARN = 0.15, WF_PARTS = 6;
function folds(E, n) {
  const first = FULL_START + Math.floor((n - FULL_START) * WF_LEARN), seg = Math.floor((n - first) / WF_PARTS), out = [];
  for (let f = 0; f < WF_PARTS; f++) {
    const trainEnd = first + f * seg, testEnd = f === WF_PARTS - 1 ? n : trainEnd + seg;
    out.push({ trainEnd, testStart: trainEnd, testEnd });
  }
  return out;
}
const pctile = (arr, v) => arr.filter((x) => x < v).length / Math.max(1, arr.length);
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const thin = (c, k = 300) => { if (!c || c.length <= k) return Array.from(c || []); const out = [], st = c.length / k; for (let i = 0; i < k; i++) out.push(c[Math.floor(i * st)]); out.push(c[c.length - 1]); return out; };

async function runJob({ sym, tf, unit, wpls, breadth, peersSyms }) {
  const { loadEngine } = require("./lib/engine.js");
  const E = loadEngine();
  E.setMarket(wpls, breadth);
  const d = C.load5m(sym);
  const bars = C.candles(sym, tf, unit);
  const n = bars.length;
  if (n - FULL_START < 400) return { sym, tf, skipped: `only ${n} candles` };
  const costs = E.BT_COSTS.realistic, cost1 = costs.fee + costs.slip;
  const ind = E.btBuildIndicatorsRaw(bars, tf);
  const F = folds(E, n), oosStart = F[0].testStart;
  const b = { o: ind.o, h: ind.h, l: ind.l, c: ind.c };
  const hold = runWant(b, new Uint8Array(n).fill(1), oosStart, n, cost1);
  const res = { sym, tf, unit, candles: n, from: bars[0].time, to: bars[n - 1].time, oosFrom: bars[oosStart].time, swaps: d.swaps,
    folds: F.map((f) => ({ from: bars[f.testStart].time, to: bars[f.testEnd - 1].time })),
    hold: { ret: hold.ret, dd: hold.dd, curve: thin(hold.curve) }, rules: {}, simple: {}, closes: thin(Array.from(ind.c), 600), times: thin(Array.from(ind.t), 600) };

  // 1. each AI rule on its own
  for (const rule of E.BT_RULE_KEYS) {
    const runs = []; let carry = null;
    for (let f = 0; f < F.length; f++) {
      const rng = E.btRng(E.btHash(`${sym}|${tf}|${rule}`) + f * 131);
      const best = await optimiseRule(E, ind, FULL_START, F[f].trainEnd, rule, rng, carry ? [carry] : [], GENS, costs);
      carry = best.g;
      const test = E.btSimulate(ind, best.g, costs, E.BT_CFG, F[f].testStart, F[f].testEnd, true);
      runs.push({ genome: best.g, train: best.m, test, trainEnd: F[f].testStart, testEnd: F[f].testEnd });
    }
    const oos = E.btStitch(runs, E.BT_CFG);
    const st = E.btTradeStats(oos.tradeList.map((t) => t.r), 7);
    // the same trades with 1% slippage instead of 0.3%: an edge that only exists with cheap fills isn't trusted
    const harsh = E.btStitch(runs.map((r) => ({ ...r, test: E.btSimulate(ind, r.genome, E.BT_COSTS.harsh, E.BT_CFG, r.trainEnd, r.testEnd, true) })), E.BT_CFG).netRet;
    // luck check: same genomes, same exits, same number of entries per stretch, entries at random times
    // entry chance per candle, tuned so random runs make about as many trades as the strategy did
    const pOf = runs.map((r) => {
      const want = Math.max(1, r.test.trades), span = r.testEnd - r.trainEnd;
      let p = want / span;
      for (let k = 0; k < 4; k++) {
        let got = 0; for (const sd of [11, 22, 33]) got += E.btSimulate(ind, { ...r.genome, rule: "RANDOM", p, seed: sd }, costs, E.BT_CFG, r.trainEnd, r.testEnd, false).trades;
        got /= 3; if (got > 0) p = Math.min(0.9, p * want / got); else p *= 2;
      }
      return p;
    });
    const rnd = [];
    for (let s = 0; s < RAND_RUNS; s++) {
      const rr = runs.map((r, k) => {
        const m = E.btSimulate(ind, { ...r.genome, rule: "RANDOM", p: pOf[k], seed: 1000 + s * 7 + r.trainEnd }, costs, E.BT_CFG, r.trainEnd, r.testEnd, true); return { ...r, test: m }; });
      const so = E.btStitch(rr, E.BT_CFG);
      rnd.push({ ret: so.netRet, expR: so.expR, trades: so.trades });
    }
    res.rules[rule] = {
      name: E.BT_RULES[rule], plain: E.PLAIN_RULES[rule],
      oos: { ret: oos.netRet, trades: oos.trades, winRate: oos.winRate, pf: oos.pf, expR: oos.expR, dd: oos.maxDd, posFolds: oos.posFolds, folds: oos.folds, exposure: oos.exposure },
      learned: { trades: runs.map((r) => r.train.trades), expR: runs.map((r) => r.train.expR) },
      pEdge: st.pEdge, t: st.t, harsh,
      luck: { beat: pctile(rnd.map((x) => x.ret), oos.netRet), randMedRet: med(rnd.map((x) => x.ret)), randMedExpR: med(rnd.map((x) => x.expR)) },
      genomes: runs.map((r) => r.genome),
      foldRet: runs.map((r) => r.test.netRet),
      curve: thin(oos.curve), trades: oos.tradeList.map((t) => ({ a: t.entryTime, b: t.exitTime, ap: t.entryPrice, bp: t.exitPrice, r: +t.r.toFixed(3), why: t.reason })),
    };
    parentPort && parentPort.postMessage({ type: "log", msg: `${sym} ${tf} ${rule}: ${oos.trades} trades, ${oos.netRet.toFixed(1)}%, beat random ${(res.rules[rule].luck.beat * 100).toFixed(0)}%` });
  }

  // 1b. FULL HISTORY, standard settings, nothing learned: from the first candle (from candle 30, once the
  //     indicators have data) to the last, so it can't have peeked at anything. Same luck check.
  res.full = { from: bars[FULL_START].time, hold: (() => { const h = runWant(b, new Uint8Array(n).fill(1), FULL_START, n, cost1); return { ret: h.ret, dd: h.dd, curve: thin(h.curve) }; })(), rules: {}, simple: {} };
  for (const rule of E.BT_RULE_KEYS) {
    const g = E.BT_DEFAULTS[rule];
    const m = E.btSimulate(ind, g, costs, E.BT_CFG, FULL_START, n, true);
    let p = Math.max(1, m.trades) / (n - FULL_START);
    for (let k = 0; k < 4; k++) { let got = 0; for (const sd of [11, 22, 33]) got += E.btSimulate(ind, { ...g, rule: "RANDOM", p, seed: sd }, costs, E.BT_CFG, FULL_START, n, false).trades; got /= 3; if (got > 0) p = Math.min(0.9, p * Math.max(1, m.trades) / got); else p *= 2; }
    const rnd = [];
    for (let s = 0; s < RAND_RUNS; s++) rnd.push(E.btSimulate(ind, { ...g, rule: "RANDOM", p, seed: 5000 + s }, costs, E.BT_CFG, FULL_START, n, false).netRet);
    // the same history cut in 4 equal parts: does it hold up in each, or did one lucky stretch carry it?
    const q4 = [0, 1, 2, 3].map((k) => { const a = FULL_START + Math.floor((n - FULL_START) * k / 4), z = FULL_START + Math.floor((n - FULL_START) * (k + 1) / 4); return E.btSimulate(ind, g, costs, E.BT_CFG, a, z, false).netRet; });
    const harshF = E.btSimulate(ind, g, E.BT_COSTS.harsh, E.BT_CFG, FULL_START, n, false).netRet;
    res.full.rules[rule] = { name: E.BT_RULES[rule], ret: m.netRet, harsh: harshF, trades: m.trades, winRate: m.winRate, pf: m.pf, expR: m.expR, dd: m.maxDd, quarters: q4, luck: { beat: pctile(rnd, m.netRet), randMed: med(rnd) }, curve: thin(m.curve) };
  }
  const DEF = { shield: { n: 50 }, ema: { fast: 9, slow: 21 }, rsi: { low: 30, high: 70 }, supertrend: { p: 10, m: 3 } };   // the Backtest Machine's own defaults
  const rngF = E.btRng(E.btHash(`${sym}|${tf}|full`));
  for (const [key, S] of Object.entries(SIMPLE)) {
    const r = runWant(b, S.want(b, DEF[key]), FULL_START, n, cost1);
    const rnd = [];
    for (let s = 0; s < RAND_RUNS; s++) {
      const w = new Uint8Array(n);
      for (let k = 0; k < r.trades; k++) { const sp = r.spans.length ? r.spans[Math.floor(rngF() * r.spans.length)] : 1, a = FULL_START + Math.floor(rngF() * Math.max(1, n - FULL_START - sp)); for (let i = a; i < Math.min(n, a + sp); i++) w[i] = 1; }
      rnd.push(runWant(b, w, FULL_START, n, cost1).ret);
    }
    const q4 = [0, 1, 2, 3].map((k) => { const a = FULL_START + Math.floor((n - FULL_START) * k / 4), z = FULL_START + Math.floor((n - FULL_START) * (k + 1) / 4); return runWant(b, S.want(b, DEF[key]), a, z, cost1).ret * 100; });
    const harshS = runWant(b, S.want(b, DEF[key]), FULL_START, n, E.BT_COSTS.harsh.fee + E.BT_COSTS.harsh.slip).ret;
    res.full.simple[key] = { name: S.name, params: DEF[key], ret: r.ret, harsh: harshS, trades: r.trades, winRate: r.trades ? r.wins / r.trades : 0, dd: r.dd, quarters: q4, luck: { beat: pctile(rnd, r.ret), randMed: med(rnd) }, curve: thin(r.curve) };
  }

  // 2. the app's own AI learner (all 8 rules + filters mixed), with the other tokens as the portability check
  const peers = peersSyms.filter((p) => p !== sym).map((p) => { const pb = C.candles(p, tf, unit); return pb ? { sym: p, bars: pb } : null; }).filter(Boolean);
  const meta = { key: `${sym}_${tf}`, symbol: sym, tf, tLow: sym, qLow: "usd", epoch: 0, deep: true, peers };
  const rec = await E.btAnalysePair(bars, meta, { epoch: 0, genomesByPair: {}, hallByPair: {} }, costs, E.BT_CFG, () => true, () => {});
  res.ai = { verdict: rec.verdict, genome: rec.genome, oos: { ret: rec.oos.netRet, trades: rec.oos.trades, winRate: rec.oos.winRate, pf: rec.oos.pf, expR: rec.oos.expR, dd: rec.oos.maxDd, posFolds: rec.oos.posFolds, folds: rec.oos.folds },
    pEdge: rec.oosStats.pEdge, stability: rec.oosStats.stability, port: rec.port && { n: rec.port.n, ok: rec.port.ok, avgR: rec.port.avgR }, curve: thin(rec.oosCurve) };

  // 3. the Backtest Machine's simple strategies, walk-forward (best setting on the past, judged on the next stretch)
  const rng = E.btRng(E.btHash(`${sym}|${tf}|simple`));
  for (const [key, S] of Object.entries(SIMPLE)) {
    const wants = S.grid.map((p) => S.want(b, p));
    let eq = 1, eqH = 1, trades = 0, wins = 0; const curve = [], spans = [], picks = [], foldRet = [];
    for (const f of F) {
      let bi = 0, bv = -Infinity;
      wants.forEach((w, k) => { const r = runWant(b, w, FULL_START, f.trainEnd, cost1).ret; if (r > bv) { bv = r; bi = k; } });
      const r = runWant(b, wants[bi], f.testStart, f.testEnd, cost1);
      for (const x of r.curve) curve.push(eq * x);
      eqH *= 1 + runWant(b, wants[bi], f.testStart, f.testEnd, E.BT_COSTS.harsh.fee + E.BT_COSTS.harsh.slip).ret;
      eq *= 1 + r.ret; foldRet.push(r.ret * 100); trades += r.trades; wins += r.wins; spans.push(...r.spans); picks.push(S.grid[bi]);
    }
    let pk = -Infinity, dd = 0; for (const x of curve) { pk = Math.max(pk, x); dd = Math.max(dd, 1 - x / pk); }
    // luck: the same number of trades with the same lengths, placed at random times in the unseen stretches
    const rnd = [];
    for (let s = 0; s < RAND_RUNS; s++) {
      let e2 = 1;
      for (const f of F) {
        const len = f.testEnd - f.testStart, w = new Uint8Array(n);
        const nTr = Math.max(0, Math.round(trades / F.length));
        for (let k = 0; k < nTr; k++) { const sp = spans.length ? spans[Math.floor(rng() * spans.length)] : 1, a = f.testStart + Math.floor(rng() * Math.max(1, len - sp)); for (let i = a; i < Math.min(f.testEnd, a + sp); i++) w[i] = 1; }
        e2 *= 1 + runWant(b, w, f.testStart, f.testEnd, cost1).ret;
      }
      rnd.push(e2 - 1);
    }
    res.simple[key] = { name: S.name, ret: eq - 1, harsh: eqH - 1, foldRet, posFolds: foldRet.filter((x) => x > 0).length, folds: F.length, trades, winRate: trades ? wins / trades : 0, dd, picks, luck: { beat: pctile(rnd, eq - 1), randMed: med(rnd) }, curve: thin(curve) };
  }
  return res;
}

module.exports = { SIMPLE, runWant, folds, optimiseRule, sma, ema, rsi14, supertrend };
if (!isMainThread && workerData && workerData.sym) {
  runJob(workerData).then((r) => parentPort.postMessage({ type: "done", r }), (e) => parentPort.postMessage({ type: "error", msg: e.stack || String(e) }));
} else if (require.main === module) {
  (async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const syms = (process.env.TOKENS || C.SYMS.join(",")).split(",").filter((s) => C.load5m(s) && C.series(s, UNIT));
    const tfs = (process.env.TFS || "1D,4h,1h,15m").split(",");
    // market filters the engine can learn: PLS above its 7-day / 30-day average, and breadth (share of core
    // tokens above their 50-hour EMA), both from the same swap candles
    const pls = C.candles("PLS", "1h", "usd");
    const wpls = pls.map((x) => ({ t: x.time, px: x.close }));
    const bmap = new Map();
    for (const s of C.SYMS) {
      const hb = C.candles(s, "1h", "usd"); if (!hb) continue;
      const cl = hb.map((x) => x.close), e = ema(cl, 50);
      for (let i = 50; i < cl.length; i++) { const m = bmap.get(hb[i].time) || [0, 0]; if (cl[i] > e[i]) m[0]++; m[1]++; bmap.set(hb[i].time, m); }
    }
    const breadth = [...bmap.entries()].sort((a, b) => a[0] - b[0]).filter(([, m]) => m[1] >= 3).map(([t, m]) => ({ t, b: m[0] / m[1], n: m[1] }));
    const jobs = [];
    for (const tf of tfs) for (const sym of syms) jobs.push({ sym, tf, unit: UNIT, wpls, breadth, peersSyms: syms });
    console.log(`${UNIT.toUpperCase()} prices · ${jobs.length} jobs on ${Math.min(4, jobs.length)} threads · ${RAND_RUNS} random runs per result`);
    let next = 0;
    const t0 = Date.now();
    const runOne = () => new Promise((resolve) => {
      if (next >= jobs.length) return resolve(false);
      const j = jobs[next++];
      const w = new Worker(__filename, { workerData: j });
      w.on("message", (m) => {
        if (m.type === "log") console.log(`  ${m.msg}`);
        else if (m.type === "done") { fs.writeFileSync(path.join(OUT, `${j.sym}_${j.tf}.json`), JSON.stringify(m.r)); console.log(`✔ ${j.sym} ${j.tf} (${Math.round((Date.now() - t0) / 1000)}s)`); }
        else if (m.type === "error") console.log(`✘ ${j.sym} ${j.tf}: ${m.msg}`);
      });
      w.on("exit", () => resolve(true));
      w.on("error", (e) => { console.log(`✘ ${j.sym} ${j.tf}: ${e.message}`); resolve(true); });
    });
    await Promise.all(Array.from({ length: 4 }, async () => { while (await runOne()); }));
    console.log("all done");
  })();
}
