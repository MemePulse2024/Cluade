// Tests for the Strategy Lab itself: if any of these fail, its results can't be trusted.
//   1. candles are built correctly from 5-minute rows (open/high/low/close, volume, gaps, unfinished candle)
//   2. the all-in/all-out simulator gets a hand-worked example exactly right (costs included)
//   3. learning and testing stretches never overlap, and the tests cover everything after the first 40%
//   4. NO PEEKING: change every price after a point, and nothing any strategy did before that point may change
//      (every AI rule with hundreds of random settings and filters, every simple strategy, the market filters,
//      and the candle builder itself)
//   5. the random-entry luck check is repeatable and makes about as many trades as it is asked to
// Run: node research/test-lab.js
const assert = require("node:assert/strict");
const C = require("./lib/candles.js");
const L = require("./strategy-lab.js");
const { loadEngine } = require("./lib/engine.js");
const E = loadEngine();
let passed = 0;
const ok = (name, fn) => { fn(); passed++; console.log("✔ " + name); };

// ---------- 1. candles ----------
ok("candles: 5-minute rows combine into 15m candles, gaps filled flat, unfinished candle dropped", () => {
  const T = 1699999200;   // on an hour boundary
  // [t, o, h, l, c, buyVol, sellVol, trades]
  const rows = [
    [T, 10, 12, 9, 11, 100, 50, 3],
    [T + 300, 11, 15, 10, 14, 10, 0, 1],
    [T + 600, 14, 14, 8, 9, 0, 20, 2],
    [T + 2700, 20, 21, 19, 20, 5, 5, 1],          // 15m candle T+2700; T+900 and T+1800 had no trades
  ];
  const b = C.build(rows, "15m");
  assert.equal(b.length, 4);
  assert.deepEqual([b[0].time, b[0].open, b[0].high, b[0].low, b[0].close, b[0].volume, b[0].trades], [T, 10, 15, 8, 9, 180, 6]);
  assert.deepEqual([b[1].time, b[1].open, b[1].high, b[1].low, b[1].close, b[1].volume, !!b[1].filled], [T + 900, 9, 9, 9, 9, 0, true]);
  assert.equal(b[2].time, T + 1800); assert.equal(b[2].close, 9);
  assert.deepEqual([b[3].time, b[3].open, b[3].close, b[3].volume], [T + 2700, 20, 20, 10]);
  const now = Math.floor(Date.now() / 1000), cur = now - (now % 900);
  assert.equal(C.build([[cur, 1, 1, 1, 1, 0, 0, 1]], "15m").length, 0, "the candle still forming must not be used");
  const h = C.build(rows, "1h");
  assert.equal(h.length, 1); assert.deepEqual([h[0].open, h[0].high, h[0].low, h[0].close], [10, 21, 8, 20]);
});
ok("prices: dollars = the pool's own rate x PLS's dollar price; PLS prices = the pool's rate (from the first swap)", () => {
  const raw = C.load5m("HEX").rows.filter((r) => r[1] > 0 && r[0] >= C.load5m("HEX").opensAt), pls = C.load5m("PLS").rows.filter((r) => r[0] >= C.load5m("PLS").opensAt);
  const usd = C.series("HEX", "usd"), inPls = C.series("HEX", "pls");
  assert.equal(inPls.length, raw.length, "every slot with a real (non-dust) swap after the opening hour has a PLS price, launch day included");
  assert.equal(inPls[0][4], raw[0][4]);
  const real = C.load5m("HEX").rows.filter((r) => r[1] > 0), firstAfter = real.find((r) => r[0] >= real[0][0] + 3600);
  assert.equal(raw[0][0], firstAfter[0], "starts at the first real swap after the pool's opening hour");
  assert.equal(inPls[0][0], raw[0][0], "PLS prices start at the first real swap");
  const firstPlsUsd = pls.find((r) => r[4] > 0)[0];
  assert.ok(usd[0][0] >= firstPlsUsd, "no dollar price before PLS had one");
  // spot check: a slot's dollar close = its PLS close x PLS's last dollar rate at or before it
  const s = usd[Math.floor(usd.length / 2)], r = raw.find((x) => x[0] === s[0]);
  let p = 0; for (const x of pls) { if (x[0] > s[0]) break; if (x[4] > 0) p = x[4]; }
  assert.ok(Math.abs(s[4] / (r[4] * p) - 1) < 1e-12);
  assert.ok(Math.abs(s[3] / (r[3] * p) - 1) < 1e-12, "lows are kept as they are");
  assert.ok(Math.abs(s[5] / (r[5] * p) - 1) < 1e-12 || r[5] === 0, "volume converted the same way");
  assert.equal(C.series("PLS", "pls"), null);
  const prvx = C.series("PRVX", "usd"), pr = C.load5m("PRVX").rows.filter((r) => r[1] > 0 && r[0] >= C.load5m("PRVX").opensAt);
  assert.equal(prvx[0][4], pr[0][4], "PRVX trades against USDC: its rate is already dollars");
});
ok("no fake highs: no upward wick beyond 50% of the body; the opening hour and the conversion are right", () => {
  for (const sym of C.SYMS) for (const unit of ["usd", "pls"]) {
    const rows = C.series(sym, unit); if (!rows) continue;
    assert.ok(rows.every((r) => r[2] <= Math.max(r[1], r[4]) * C.WICK_CAP * (1 + 1e-12) && r[3] <= Math.min(r[1], r[4]) && r[3] > 0), `${sym} ${unit}`);
    assert.ok(rows[0][0] >= C.load5m(sym).opensAt, `${sym} ${unit}: starts after the pool's opening hour`);
  }
  const pls = C.series("PLS", "usd");
  assert.ok(pls[0][4] > 1e-5 && pls[0][4] < 1e-3, `PLS's first dollar price looks like a real one (${pls[0][4]})`);
  for (const sym of ["PLSX", "HEX", "INC"]) {
    const u = C.series(sym, "usd"), p = C.series(sym, "pls");
    // dollars must start only once PLS has a settled dollar price, and agree with PLS price x PLS dollars
    assert.ok(u[0][0] >= C.load5m("PLS").opensAt, sym);
    const daily = C.build(u, "1D"), dp = C.build(p, "1D"), pd = C.build(pls, "1D");
    const m = new Map(dp.map((x) => [x.time, x.close])), mp = new Map(pd.map((x) => [x.time, x.close]));
    let worst = 0; for (const x of daily.slice(1)) { const a = m.get(x.time), b = mp.get(x.time); if (a && b) worst = Math.max(worst, Math.abs(Math.log(x.close / (a * b)))); }
    assert.ok(worst < 0.15, `${sym}: daily dollar close vs PLS close x PLS dollars, worst ${(worst * 100).toFixed(1)}%`);
  }
});

// ---------- 2. all-in / all-out simulator ----------
ok("simple strategies: hand-worked example, 1% cost each way, fills at the next open", () => {
  const b = { o: [1, 1, 1.1, 1.21, 1.21], c: [1, 1.1, 1.21, 1.21, 1.3] };
  const r = L.runWant(b, Uint8Array.from([0, 1, 1, 0, 0]), 0, 5, 0.01);
  // decided at candle 1's close -> buy at candle 2's open (1.1), sell at candle 4's open (1.21): 0.99 * 1.1 * 0.99
  assert.ok(Math.abs(r.ret - (0.99 * 1.1 * 0.99 - 1)) < 1e-12, String(r.ret));
  assert.equal(r.trades, 1); assert.equal(r.wins, 1);
  const r2 = L.runWant(b, Uint8Array.from([1, 1, 1, 1, 1]), 1, 5, 0.01);   // still holding at the end: sold at the last candle's CLOSE (1.3), cost paid
  assert.ok(Math.abs(r2.ret - (0.99 * 1.3 * 0.99 - 1)) < 1e-12, String(r2.ret));
  // a window that stops early never uses a price after it: holding through candle 2 ends at candle 2's close (1.21), not candle 3's open
  const r3 = L.runWant(b, Uint8Array.from([1, 1, 1, 1, 1]), 1, 3, 0.01);
  assert.ok(Math.abs(r3.ret - (0.99 * 1.21 * 0.99 - 1)) < 1e-12, String(r3.ret));
});

// ---------- 3. learning / testing stretches ----------
ok("walk-forward: learns on the first 15% only, then trades the other 85% in 6 back-to-back stretches to the last candle", () => {
  for (const n of [600, 1300, 3200, 9000, 125000]) {
    const F = L.folds(E, n);
    assert.equal(F.length, 6);
    assert.equal(F[0].trainEnd, 30 + Math.floor((n - 30) * 0.15));
    assert.equal(F[F.length - 1].testEnd, n, "reaches the last candle");
    for (let k = 0; k < F.length; k++) {
      assert.equal(F[k].testStart, F[k].trainEnd, "each stretch is traded from the candle after its learning ends");
      assert.ok(F[k].testEnd > F[k].testStart);
      if (k) assert.equal(F[k].testStart, F[k - 1].testEnd, "no gaps: every candle after the first 15% is traded");
    }
  }
});
ok("learning never sees the stretch it is judged on: every learning score is the same whatever comes after", () => {
  // the search only ever scores settings with btSimulate(learning window); if those scores can't change, nor can what it learns
  const bars = realBars("HEX", "1D", 2000), n = bars.length, F = L.folds(E, n), cut = F[1].trainEnd;
  const changed = bars.map((b, i) => (i >= cut ? { ...b, open: b.open * 3, high: b.high * 3.3, low: b.low * 2.5, close: b.close * 2.9, volume: b.volume * 7 } : b));
  const i1 = E.btBuildIndicatorsRaw(bars, "1D"), i2 = E.btBuildIndicatorsRaw(changed, "1D"), rng = E.btRng(42);
  let same = 0;
  for (let k = 0; k < 300; k++) {
    const g = E.btRandomGenome(rng);
    const a1 = E.btSimulate(i1, g, E.BT_COSTS.realistic, E.BT_CFG, 30, cut, false), a2 = E.btSimulate(i2, g, E.BT_COSTS.realistic, E.BT_CFG, 30, cut, false);
    assert.equal(a1.netRet, a2.netRet, `${g.rule} learned from the future`); assert.equal(a1.trades, a2.trades); same++;
  }
  for (const [key, S] of Object.entries(L.SIMPLE)) for (const p of S.grid) {
    const w1 = S.want({ o: i1.o, h: i1.h, l: i1.l, c: i1.c }, p), w2 = S.want({ o: i2.o, h: i2.h, l: i2.l, c: i2.c }, p);
    assert.equal(L.runWant(i1, w1, 30, cut, 0.006).ret, L.runWant(i2, w2, 30, cut, 0.006).ret, `${key} learned from the future`);
  }
  assert.equal(same, 300);
});

// ---------- 4. no peeking ----------
function realBars(sym, tf, max) { const b = C.candles(sym, tf, "usd"); assert.ok(b, `no data for ${sym}: run fetch-swaps.js first`); return b.slice(Math.max(0, b.length - max)); }
function scramble(bars, k, seed) {
  // every candle from k on is replaced by a made-up random walk with made-up volume
  const rng = E.btRng(seed), out = bars.slice(0, k); let p = bars[k - 1].close;
  for (let i = k; i < bars.length; i++) { const o = p, c = p * Math.exp((rng() - 0.5) * 0.2); const h = Math.max(o, c) * (1 + rng() * 0.05), l = Math.min(o, c) * (1 - rng() * 0.05); out.push({ time: bars[i].time, open: o, high: h, low: l, close: c, volume: rng() * 1e5 }); p = c; }
  return out;
}
ok("no peeking: AI rules, every filter, 300 random settings each on 1h and 4h", () => {
  for (const tf of ["1h", "4h"]) {
    const bars = realBars("HEX", tf, 3000), n = bars.length, k = Math.floor(n * 0.6);
    const pls = realBars("PLS", "1h", 30000);
    const mk = (cut) => pls.map((x) => ({ t: x.time, px: cut != null && x.time >= cut ? x.close * (1.5 + Math.sin(x.time)) : x.close }));
    const br = (cut) => pls.map((x, i) => ({ t: x.time, b: cut != null && x.time >= cut ? (i % 2) : 0.6, n: 5 }));
    const cut = bars[k].time;
    E.setMarket(mk(null), br(null));
    const ind1 = E.btBuildIndicatorsRaw(bars, tf);
    const res1 = [];
    const rng = E.btRng(99);
    const gs = [...E.BT_RULE_KEYS.map((r) => E.BT_DEFAULTS[r])];
    for (let i = 0; i < 300; i++) { const g = E.btRandomGenome(rng); g.regime = [0, 1, 2][i % 3]; g.breadth = i % 2; gs.push(g); }
    for (const g of gs) res1.push(E.btSimulate(ind1, g, E.BT_COSTS.realistic, E.BT_CFG, 100, k, true));
    E.setMarket(mk(cut), br(cut));
    const ind2 = E.btBuildIndicatorsRaw(scramble(bars, k, 7), tf);
    gs.forEach((g, i) => {
      const r2 = E.btSimulate(ind2, g, E.BT_COSTS.realistic, E.BT_CFG, 100, k, true), r1 = res1[i];
      // trades closed before the cut must be identical (the one still open at the cut is valued at its price then)
      const closed = (r) => r.tradeList.filter((t) => t.exitIdx < k - 1).map((t) => [t.entryIdx, t.exitIdx, t.reason, t.r.toFixed(10)].join());
      assert.deepEqual(closed(r2), closed(r1), `${tf} ${g.rule} ${JSON.stringify(g)} changed when only the future changed`);
    });
  }
});
ok("no peeking: simple strategies (Trend Shield, EMA, RSI, Supertrend) at every setting", () => {
  for (const tf of ["1h", "1D"]) {
    const bars = realBars("PLSX", tf, 3000), n = bars.length, k = Math.floor(n * 0.6);
    const toB = (bs) => ({ o: bs.map((x) => x.open), h: bs.map((x) => x.high), l: bs.map((x) => x.low), c: bs.map((x) => x.close) });
    const b1 = toB(bars), b2 = toB(scramble(bars, k, 3));
    for (const [key, S] of Object.entries(L.SIMPLE)) for (const p of S.grid) {
      const w1 = S.want(b1, p), w2 = S.want(b2, p);
      assert.deepEqual(Array.from(w1.slice(0, k)), Array.from(w2.slice(0, k)), `${tf} ${key} ${JSON.stringify(p)}`);
    }
  }
});
ok("no peeking: candles before a moment don't change when later swaps change", () => {
  const rows = C.series("INC", "usd").slice(-20000), cutT = rows[15000][0];
  const later = rows.map((r) => (r[0] >= cutT ? [r[0], r[1] * 3, r[2] * 3, r[3] * 3, r[4] * 3, ...r.slice(5)] : r));
  for (const tf of ["15m", "1h", "4h", "1D"]) {
    const step = C.TF_SEC[tf], a = C.build(rows, tf).filter((x) => x.time + step <= cutT), b = C.build(later, tf).filter((x) => x.time + step <= cutT);
    assert.deepEqual(b, a, tf);
  }
});

ok("the no-peeking check has teeth: it catches the app's candle cleaner peeking, and the lab's raw candles don't", () => {
  const { despikeBars } = require("../js/03b-clean-candles.js");
  const rows = C.series("INC", "usd").slice(-20000);
  let leak = 0, raw = 0, N = 0;
  for (let s = 1000; s < 19000; s += 1000) {
    const cutT = rows[s][0] - (rows[s][0] % 900), x2 = (r) => [r[0], r[1] * 2, r[2] * 2, r[3] * 2, r[4] * 2, ...r.slice(5)];
    const A = rows.map((r) => (r[0] >= cutT - 900 && r[0] < cutT ? x2(r) : r));   // a spike that comes back down
    const B = rows.map((r) => (r[0] >= cutT - 900 ? x2(r) : r));                   // the same spike that stays up
    const past = (bs) => JSON.stringify(bs.filter((c) => c.time + 900 <= cutT));
    N++;
    if (past(despikeBars(C.build(A, "15m"))) !== past(despikeBars(C.build(B, "15m")))) leak++;
    if (past(C.build(A, "15m")) !== past(C.build(B, "15m"))) raw++;
  }
  assert.ok(leak >= N / 2, `expected the cleaner to be caught peeking (${leak}/${N})`);
  assert.equal(raw, 0);
});

// ---------- 5. luck check ----------
ok("luck check: random entries are repeatable per seed and differ between seeds", () => {
  const bars = realBars("HEX", "1h", 3000), ind = E.btBuildIndicatorsRaw(bars, "1h");
  const g = { ...E.BT_DEFAULTS.PULLBACK, rule: "RANDOM", p: 0.02 };
  const a = E.btSimulate(ind, { ...g, seed: 5 }, E.BT_COSTS.realistic, E.BT_CFG, 100, bars.length, false);
  const a2 = E.btSimulate(ind, { ...g, seed: 5 }, E.BT_COSTS.realistic, E.BT_CFG, 100, bars.length, false);
  const c = E.btSimulate(ind, { ...g, seed: 6 }, E.BT_COSTS.realistic, E.BT_CFG, 100, bars.length, false);
  assert.equal(a.netRet, a2.netRet); assert.notEqual(a.netRet, c.netRet); assert.ok(a.trades > 10);
});
ok("the app's engine is unchanged apart from the wick switch (same strategies, costs and settings)", () => {
  assert.deepEqual(Object.keys(E.BT_RULES), ["PULLBACK", "RECLAIM", "SNAPBACK", "BREAKOUT", "MACD", "SUPERTREND", "STOCH", "SQUEEZE"]);
  assert.equal(E.BT_COSTS.realistic.fee, 0.0029); assert.equal(E.BT_COSTS.realistic.slip, 0.003);
  assert.equal(E.BT_WARMUP, 100); assert.equal(E.BT_EMBARGO, 24);
});
// ---------- 5. tuner: hold-while-it-lasts families and the vault ----------
{
  const F = require("./lib/families.js"), V = require("./lib/vault.js");
  ok("families: hand-worked example (fills at the next open, trailing stop at its level or the open if it gaps, cost each side)", () => {
    const bars = [100, 100, 110, 120, 100, 90].map((x, i) => ({ time: i * 3600, open: x, high: x * 1.01, low: i === 4 ? 80 : x * 0.99, close: x }));
    const b = F.view(bars), want = Uint8Array.from([0, 1, 1, 1, 1, 1]);
    // no stop: buy at candle 2's open (110), hold to the last candle's close (90)
    const r = F.simulate(b, want, 0, 6, 0.01, 0);
    assert.ok(Math.abs(r.ret - (0.99 * (90 / 110) * 0.99 - 1)) < 1e-12, String(r.ret)); assert.equal(r.trades, 1);
    // with a stop: candle 4 opens at 100 and its low (80) goes through the stop -> sold at the stop level, never bought back
    const A = b.atr(), r2 = F.simulate(b, want, 0, 6, 0.01, 1);
    let stop = 110 - A[1]; stop = Math.max(stop, 110 - A[2]); stop = Math.max(stop, 120 - A[3]);
    assert.ok(Math.abs(r2.ret - (0.99 * (Math.min(100, stop) / 110) * 0.99 - 1)) < 1e-12, `${r2.ret} stop ${stop}`); assert.equal(r2.trades, 1);
  });
  ok("families: no peeking, every family and setting (what's held before a moment never changes when later prices change)", () => {
    const bars = realBars("HEX", "4h", 3000), cut = 2000, step = 14400;
    const later = bars.map((x, i) => (i >= cut ? { ...x, open: x.open * 2.7, high: x.high * 3.1, low: x.low * 0.4, close: x.close * (i % 2 ? 0.3 : 3) } : x));
    const pl = C.candles("PLS", "1h", "usd"), ph = { t: Float64Array.from(pl, (x) => x.time), c: Float64Array.from(pl, (x) => x.close) };
    const b1 = F.view(bars), b2 = F.view(later);
    const grid = F.grid().filter((_, k) => k % 7 === 0);
    for (const cfg of grid) {
      const r1 = F.regimeFor(b1, ph, cfg.regime, step), r2 = F.regimeFor(b2, ph, cfg.regime, step);
      const w1 = F.wantOf(b1, cfg, r1), w2 = F.wantOf(b2, cfg, r2);
      for (let i = 0; i < cut; i++) if (w1[i] !== w2[i]) throw new Error(`${cfg.id} peeked at candle ${i}`);
      assert.equal(F.simulate(b1, w1, 30, cut, 0.0059, cfg.trail).ret, F.simulate(b2, w2, 30, cut, 0.0059, cfg.trail).ret, cfg.id);
    }
  });
  ok("vault: tuning only ever gets the first 75% of a chart, as a separate copy", () => {
    const bars = realBars("PLSX", "1D", 5000), d = V.devBars(bars);
    assert.equal(d.length, 30 + Math.floor((bars.length - 30) * 0.75)); assert.notEqual(d, bars);
    assert.equal(d[d.length - 1].time, bars[d.length - 1].time); d.pop(); assert.equal(bars.length > d.length + 1, true);
  });
}
console.log(`\nstrategy lab: all ${passed} checks passed`);
