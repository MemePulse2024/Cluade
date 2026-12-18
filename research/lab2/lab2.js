// Strategy Lab 2: new kinds of strategy, tested walk-forward. The plan (families, settings, tests, what counts as
// "works") was committed before this was run: research/lab2/PLAN.md.  Run: node research/lab2/lab2.js
// Writes research/lab2/RESULTS.md and research/lab2/results.json.
const fs = require('node:fs'), path = require('node:path');
const C = require('../lib/candles.js'), T = require('../../js/13c-trend-score.js');

const COST = Number(process.env.COST || 0.0059), HARSH = 0.0129, DAY = 86400, WARM = 180, WIN = 91, SLIDES = 200;
const TOK = ['PLS', 'PLSX', 'HEX', 'INC', 'EHEX', 'PRVX'];

// ---------- data: every token's daily candles on one shared day grid ----------
function load(unit) {
  const bars = {}; for (const s of TOK) { const b = C.candles(s, '1D', unit); if (b && b.length) bars[s] = b; }
  const t0 = Math.min(...Object.values(bars).map((b) => b[0].time)), t1 = Math.max(...Object.values(bars).map((b) => b[b.length - 1].time));
  const n = Math.round((t1 - t0) / DAY) + 1, t = Array.from({ length: n }, (_, i) => t0 + i * DAY);
  const A = {};
  for (const [s, b] of Object.entries(bars)) {
    const o = new Float64Array(n).fill(NaN), h = o.slice(), l = o.slice(), c = o.slice(), buy = new Float64Array(n), sell = new Float64Array(n);
    for (const x of b) { const i = Math.round((x.time - t0) / DAY); o[i] = x.open; h[i] = x.high; l[i] = x.low; c[i] = x.close; buy[i] = x.buy || 0; sell[i] = x.sell || 0; }
    const start = b.findIndex(() => true) >= 0 ? Math.round((b[0].time - t0) / DAY) : n;
    A[s] = { o, h, l, c, buy, sell, start, bars: b };
  }
  return { unit, n, t, A };
}
const ema = (a, p) => { const o = new Float64Array(a.length).fill(NaN), k = 2 / (p + 1); let e = NaN; for (let i = 0; i < a.length; i++) { if (!isFinite(a[i])) continue; e = isFinite(e) ? a[i] * k + e * (1 - k) : a[i]; o[i] = e; } return o; };
const sma = (a, p) => { const o = new Float64Array(a.length).fill(NaN); let s = 0, m = 0; for (let i = 0; i < a.length; i++) { if (!isFinite(a[i])) { s = 0; m = 0; continue; } s += a[i]; m++; if (m > p) { s -= a[i - p]; m--; } if (m === p) o[i] = s / p; } return o; };
function rsi(c, p = 14) { const o = new Float64Array(c.length).fill(NaN); let g = 0, l = 0, m = 0; for (let i = 1; i < c.length; i++) { if (!isFinite(c[i]) || !isFinite(c[i - 1])) continue; const d = c[i] - c[i - 1]; m++; if (m <= p) { g += Math.max(d, 0) / p; l += Math.max(-d, 0) / p; if (m === p) o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } else { g = (g * (p - 1) + Math.max(d, 0)) / p; l = (l * (p - 1) + Math.max(-d, 0)) / p; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } return o; }

// ---------- the portfolio: weights decided at a close, traded at the next open ----------
// W: Float64Array per asset (weight wanted after candle i's close); assets: their o/c arrays. Out = cash (flat).
function sim(assets, W, i0, i1, cost) {
  const K = assets.length, w = new Float64Array(K); let eq = 1, peak = 1, dd = 0, turn = 0, trades = 0;
  for (let i = i0; i < i1; i++) {
    let tv = 0; for (let k = 0; k < K; k++) { const tg = i > 0 && isFinite(W[k][i - 1]) ? W[k][i - 1] : 0; tv += Math.abs(tg - w[k]); if (Math.abs(tg - w[k]) > 1e-12) trades++; w[k] = tg; }
    eq *= 1 - cost * tv; turn += tv;
    let G = 1; for (let k = 0; k < K; k++) if (w[k]) { const a = assets[k], nx = i + 1 < i1 && isFinite(a.o[i + 1]) ? a.o[i + 1] : a.c[i]; G += w[k] * (nx / a.o[i] - 1); }
    eq *= G; for (let k = 0; k < K; k++) if (w[k]) { const a = assets[k], nx = i + 1 < i1 && isFinite(a.o[i + 1]) ? a.o[i + 1] : a.c[i]; w[k] = w[k] * (nx / a.o[i]) / G; }
    peak = Math.max(peak, eq); dd = Math.min(dd, eq / peak - 1);
  }
  let tv = 0; for (let k = 0; k < K; k++) tv += w[k]; eq *= 1 - cost * tv;   // sold at the end
  return { ret: eq - 1, dd, turn, trades };
}

// ---------- families: each setting -> weights (from that candle and earlier ones only) ----------
// 1 while PLS (in dollars) closes above its N-day average, on chart D's own day grid
function plsUp(D, days = 30) {
  const e = ema(plsUsd.c, days), shift = Math.round((D.t[0] - USD.t[0]) / DAY);
  return Float64Array.from({ length: D.n }, (_, i) => { const j = i + shift; return j >= 0 && j < plsUsd.c.length && plsUsd.c[j] > e[j] ? 1 : 0; });
}
let plsUsd = null, plsHourly = null;
const FAM = {
  TREND: {
    charts: (D) => single(D),
    grid: () => T.tsGrid(),
    weights(D, ch, cfg) {   // the Trend Score family, signals from the token's dollar chart and PLS's hourly prices
      const u = ch.usd; const key = `tsv|${ch.sym}`; const v = (FAM.TREND.cache[key] = FAM.TREND.cache[key] || T.tsView(u.bars));
      const rk = `${ch.sym}|${cfg.regime}`, reg = (FAM.TREND.reg[rk] = FAM.TREND.reg[rk] || T.tsRegime(v, plsHourly, cfg.regime, DAY));
      const pos = T.tsPositions(v, T.tsWant(v, cfg, reg), T.TS_START, cfg.trail), out = new Float64Array(D.n);
      for (let j = 0; j < v.n; j++) out[u.start + j] = pos[j];
      return [out];
    },
    cache: {}, reg: {},
  },
  ROT: {
    charts: (D) => [{ name: `rotation (${D.unit === 'usd' ? 'dollars' : 'PLS'})`, assets: (D.unit === 'usd' ? ['PLS', 'PLSX', 'HEX', 'INC', 'EHEX'] : ['PLSX', 'HEX', 'INC', 'EHEX']).map((s) => ({ sym: s, ...D.A[s] })), start: Math.max(...(D.unit === 'usd' ? ['PLS', 'PLSX', 'HEX', 'INC', 'EHEX'] : ['PLSX', 'HEX', 'INC', 'EHEX']).map((s) => D.A[s].start)) }],
    grid: () => { const g = []; for (const R of [1, 7]) for (const L of [7, 14, 30, 60, 90]) for (const k of [1, 2]) for (const M of [0, 20, 50]) g.push({ R, L, k, M }); return g; },
    weights(D, ch, p) {
      const K = ch.assets.length, out = Array.from({ length: K }, () => new Float64Array(D.n)), ma = ch.assets.map((a) => (p.M ? sma(a.c, p.M) : null));
      let cur = new Float64Array(K);
      for (let i = 0; i < D.n; i++) {
        if (i % p.R === 0) {
          const sc = ch.assets.map((a, k) => { const r = i >= p.L && a.c[i - p.L] > 0 ? a.c[i] / a.c[i - p.L] - 1 : NaN; return isFinite(r) && r > 0 && (!p.M || a.c[i] > ma[k][i]) ? r : -Infinity; });
          const order = sc.map((v, k) => [v, k]).filter((x) => x[0] > -Infinity).sort((a, b) => b[0] - a[0]).slice(0, p.k);
          cur = new Float64Array(K); for (const [, k] of order) cur[k] = 1 / p.k;
        }
        for (let k = 0; k < K; k++) out[k][i] = cur[k];
      }
      return out;
    },
  },
  PAIR: {
    charts: (D) => (D.unit === 'pls' ? [{ name: 'HEX ⇄ eHEX (in PLS)', assets: [{ sym: 'HEX', ...D.A.HEX }, { sym: 'EHEX', ...D.A.EHEX }], start: Math.max(D.A.HEX.start, D.A.EHEX.start), pair: true }] : []),
    grid: () => { const g = []; for (const N of [20, 40, 80]) for (const Z of [1, 1.5, 2]) g.push({ N, Z }); return g; },
    weights(D, ch, p) {
      const [H, E] = ch.assets, lr = Float64Array.from(H.c, (x, i) => (x > 0 && E.c[i] > 0 ? Math.log(x / E.c[i]) : NaN));
      const m = sma(lr, p.N), sq = sma(Float64Array.from(lr, (x) => x * x), p.N), wh = new Float64Array(D.n), we = new Float64Array(D.n);
      let inE = 0;
      for (let i = 0; i < D.n; i++) {
        if (i < ch.start) continue;
        const sd = Math.sqrt(Math.max(0, sq[i] - m[i] * m[i])), z = sd > 0 ? (lr[i] - m[i]) / sd : 0;
        if (isFinite(z)) { if (z > p.Z) inE = 1; else if (z < -p.Z) inE = 0; }
        wh[i] = inE ? 0 : 1; we[i] = inE ? 1 : 0;
      }
      return [wh, we];
    },
  },
  FLOW: {
    charts: (D) => single(D),
    grid: () => { const g = []; for (const N of [3, 7, 14]) for (const Tt of [0.5, 0.52, 0.55]) for (const M of [0, 20, 50]) for (const P of [0, 1]) g.push({ N, T: Tt, M, P }); return g; },
    weights(D, ch, p) {
      const a = ch.a, out = new Float64Array(D.n), ma = p.M ? sma(a.c, p.M) : null, up = p.P ? plsUp(D) : null;
      let sb = 0, ss = 0;
      for (let i = 0; i < D.n; i++) {
        sb += a.buy[i]; ss += a.sell[i]; if (i >= p.N) { sb -= a.buy[i - p.N]; ss -= a.sell[i - p.N]; }
        if (!isFinite(a.c[i]) || i < a.start + p.N) continue;
        const share = sb + ss > 0 ? sb / (sb + ss) : 0.5;
        out[i] = share > p.T && (!p.M || a.c[i] > ma[i]) && (!p.P || up[i]) ? 1 : 0;
      }
      return [out];
    },
  },
  REGIME: {
    charts: (D) => single(D),
    grid: () => { const g = []; for (const E of [0.2, 0.3, 0.4]) for (const B of [25, 30, 35]) for (const P of [0, 1]) g.push({ E, B, P }); return g; },
    weights(D, ch, p) {
      const c = ch.a.c, e20 = ema(c, 20), r = rsi(c, 14), up = p.P ? plsUp(D) : null, out = new Float64Array(D.n);
      let held = 0;
      for (let i = 0; i < D.n; i++) {
        if (!isFinite(c[i]) || i < ch.a.start + 31) continue;
        let path = 0; for (let j = i - 29; j <= i; j++) path += Math.abs(c[j] - c[j - 1]);
        const er = path > 0 ? Math.abs(c[i] - c[i - 30]) / path : 0;
        if (er > p.E) held = c[i] > e20[i] ? 1 : 0;
        else if (!held && r[i] < p.B) held = 1; else if (held && r[i] > 55) held = 0;
        if (p.P && !up[i]) held = 0;
        out[i] = held;
      }
      return [out];
    },
  },
};
function single(D) {
  return Object.keys(D.A).filter((s) => !(D.unit === 'pls' && s === 'PLS')).map((s) => ({ name: `${s} (${D.unit === 'usd' ? 'dollars' : 'PLS'})`, sym: s, a: D.A[s], assets: [{ sym: s, ...D.A[s] }], start: D.A[s].start, usd: USD.A[s] }));
}

// ---------- walk-forward, split, luck check ----------
function evaluate(D, famKey, ch, cost) {
  const F = FAM[famKey], grid = F.grid(), first = ch.start + WARM, end = D.n;
  if (end - first < WIN) return null;
  const Ws = grid.map((g) => F.weights(D, ch, g));
  // walk-forward: every 91 days pick the setting with the best return on everything before
  const K = ch.assets.length, stitched = Array.from({ length: K }, () => new Float64Array(D.n)), picks = [];
  for (let ws = first; ws < end; ws += WIN) {
    let best = -1, bestR = -Infinity;
    Ws.forEach((W, g) => { const r = sim(ch.assets, W, ch.start + 30, ws, cost).ret; if (r > bestR) { bestR = r; best = g; } });
    picks.push(best);
    for (let k = 0; k < K; k++) for (let i = ws - 1; i < Math.min(end, ws + WIN) - 1; i++) stitched[k][i] = Ws[best][k][i];
  }
  const wf = sim(ch.assets, stitched, first, end, cost);
  // split: money spread over every setting (average of their results)
  let split = 0; for (const W of Ws) split += sim(ch.assets, W, first, end, cost).ret + 1; split = split / Ws.length - 1;
  // luck: the same walk-forward holdings slid in time
  let rng = 12345; const rnd = () => ((rng = (rng * 1103515245 + 12345) % 2147483648) / 2147483648);
  let beat = 0; const len = end - first;
  for (let s = 0; s < SLIDES; s++) {
    const off = 1 + Math.floor(rnd() * (len - 2)), slid = stitched.map((w) => { const o = new Float64Array(D.n); for (let i = 0; i < len; i++) o[first + ((i + off) % len)] = w[first + i]; return o; });
    if (sim(ch.assets, slid, first, end, cost).ret < wf.ret) beat++;
  }
  // holding (each asset, equal split) over the same stretch
  const holds = ch.assets.map((a, k) => { const W = ch.assets.map((_, j) => new Float64Array(D.n).fill(j === k ? 1 : 0)); return sim(ch.assets, W, first, end, cost).ret; });
  Object.defineProperty(ch, 'stitched', { value: stitched, enumerable: false, configurable: true }); ch.first = first;
  const res = { chart: ch.name, from: D.t[first], days: len, wf: wf.ret, wfDd: wf.dd, trades: wf.trades, split, luck: beat / SLIDES, hold: ch.assets.length === 1 ? holds[0] : Math.max(...holds), holds, picks: [...new Set(picks)].length };
  if (ch.pair) {   // in HEX held: the result measured in HEX at the end vs holding HEX
    const H = ch.assets[0], hexGrowth = H.c[end - 1] / H.o[first];
    res.hexUnits = (1 + wf.ret) / hexGrowth; res.ehexHoldInHex = (1 + holds[1]) / hexGrowth; res.mixInHex = (1 + (holds[0] + holds[1]) / 2) / hexGrowth;
  }
  return res;
}

let USD, PLSD;
function init() {
  if (USD) return; USD = load('usd'); PLSD = load('pls');
  plsUsd = USD.A.PLS; const ph = C.candles('PLS', '1h', 'usd'); plsHourly = { t: ph.map((x) => x.time), c: ph.map((x) => x.close) };
  for (const D of [USD, PLSD]) for (const s of Object.keys(D.A)) if (USD.A[s]) D.A[s].usdShift = Math.round((D.t[0] - USD.t[0]) / DAY);
}
module.exports = { init, load, sim, FAM, evaluate, ema, sma, rsi, get USD() { return USD; }, get PLSD() { return PLSD; }, DAY, WARM, WIN, COST, HARSH };
if (require.main === module) {
init();
// TREND needs each token's dollar chart on the dollar grid: lined up per chart (dollar grid index = PLS-grid index shift)
const fams = (process.env.FAMS || 'TREND,ROT,PAIR,FLOW,REGIME').split(',');
const out = {};
for (const fk of fams) for (const D of [USD, PLSD]) for (const ch of FAM[fk].charts(D)) {
  if (fk === 'TREND') { const u = USD.A[ch.sym]; ch.usd = { bars: u.bars, start: u.start - (ch.a.usdShift || 0) }; if (ch.usd.start < 0) continue; }
  for (const [label, cost] of [['real', COST], ['harsh', HARSH]]) {
    const r = evaluate(D, fk, ch, cost); if (!r) continue;
    ((out[fk] = out[fk] || {})[label] = out[fk][label] || []).push(r);
    if (label === 'real') console.log(fk.padEnd(6), ch.name.padEnd(24), `wf ${(r.wf * 100).toFixed(1)}%`.padEnd(12), `hold ${(r.hold * 100).toFixed(1)}%`.padEnd(13), `split ${(r.split * 100).toFixed(1)}%`.padEnd(14), `luck ${(r.luck * 100).toFixed(0)}%`, r.hexUnits ? `HEX held x${r.hexUnits.toFixed(3)} (eHEX hold x${r.ehexHoldInHex.toFixed(3)})` : '');
  }
}
fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(out, null, 1));
// ---------- the report ----------
const pc = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;
let md = `# Strategy Lab 2 results (${new Date().toISOString().slice(0, 10)})\n\nPlan (committed before running): [PLAN.md](PLAN.md). Daily candles, walk-forward (settings re-picked every 91 days on earlier data only), costs 0.59% per side (harsh: 1.29%). "Luck" = share of 200 time-slid versions it beat.\n`;
for (const fk of Object.keys(out)) {
  const R = out[fk].real, H = out[fk].harsh, n = R.length;
  const ok = (f) => R.filter(f).length;
  const works = ok((r) => r.wf > 0) > n / 2 && ok((r) => r.wf > r.hold) > n / 2 && ok((r) => r.luck >= 0.975) > n / 2 && H.filter((r) => r.wf > 0).length > n / 2;
  md += `\n## ${fk}: ${fk === 'PAIR' ? '' : works ? '**met the bar**' : "didn't meet the bar"}\n\nMade money ${ok((r) => r.wf > 0)}/${n} · beat holding ${ok((r) => r.wf > r.hold)}/${n} · beat luck (97.5%) ${ok((r) => r.luck >= 0.975)}/${n} · money at harsh cost ${H.filter((r) => r.wf > 0).length}/${n}\n\n| Chart | From | Walk-forward | Worst drop | Holding | Split (no picking) | Luck | Harsh cost |${fk === 'PAIR' ? ' HEX held vs holding HEX |' : ''}\n|---|---|---|---|---|---|---|---|${fk === 'PAIR' ? '---|' : ''}\n`;
  R.forEach((r, j) => { md += `| ${r.chart} | ${new Date(r.from * 1000).toISOString().slice(0, 10)} | ${pc(r.wf)} | ${pc(r.wfDd)} | ${pc(r.hold)} | ${pc(r.split)} | ${(r.luck * 100).toFixed(0)}% | ${pc(H[j].wf)} |${r.hexUnits ? ` ×${r.hexUnits.toFixed(3)} (eHEX ×${r.ehexHoldInHex.toFixed(3)}, 50/50 ×${r.mixInHex.toFixed(3)}) |` : ''}\n`; });
}
fs.writeFileSync(path.join(__dirname, 'RESULTS.md'), md);
console.log('\nwrote research/lab2/RESULTS.md');

}
