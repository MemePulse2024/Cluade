// Verifies the backtest engine (the exact code the app runs, js/08-backtest.js) on price series where the right
// answer is known.   node test/backtest-engine.test.js        (FAKE_EDGE_RUNS=40 for a longer no-fake-edges run)
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Load the engine the same way the app's background worker does: the code from BT_RULES to the end of 08.
const src = fs.readFileSync(path.join(__dirname, "..", "js", "08-backtest.js"), "utf8");
const engine = src.slice(src.search(/^const BT_RULES = \{/m));
const ctx = { console, Math, Date, Float64Array, Float32Array, Int32Array, Uint8Array, Map, Set, JSON, Number, Object, Array, Infinity, NaN, isFinite, Promise, setTimeout,
  performance: { now: () => Date.now() }, wplsHourlyRows: [], wplsHourlyVer: 0, breadthRows: [], breadthVer: 0,
  getTimeframeSeconds: (tf) => ({ "15m": 900, "1h": 3600, "4h": 14400, "1D": 86400 })[tf] || 900 };
vm.createContext(ctx);
vm.runInContext(engine + "\n;this.E = { BT_DEFAULTS, BT_COSTS, BT_CFG, BT_WARMUP, btBuildIndicatorsRaw, btSimulate, btAnalysePair, btTradeStats, tConfidence, tradeLevels };", ctx);
const E = ctx.E;
const costs = E.BT_COSTS.realistic, cfg = E.BT_CFG;

let seed = 1;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
function randomWalk(n, vol = 0.01, drift = 0) {
  const bars = []; let p = 1;
  for (let i = 0; i < n; i++) {
    const o = p, c = p * Math.exp(drift + vol * gauss());
    bars.push({ time: 1700000000 + i * 3600, open: o, close: c, high: Math.max(o, c) * (1 + Math.abs(vol * 0.5 * gauss())), low: Math.min(o, c) * (1 - Math.abs(vol * 0.5 * gauss())), volume: 1000 + rnd() * 1000 });
    p = c;
  }
  return bars;
}
const sim = (bars, g, detail = true) => { const ind = E.btBuildIndicatorsRaw(bars, "1h"); return E.btSimulate(ind, g, costs, cfg, E.BT_WARMUP, bars.length, detail); };
const ALL = Object.values(E.BT_DEFAULTS);

// 1. No peeking at the future: change every candle after k; trades that finished before k must not change.
{
  let checked = 0;
  for (let run = 0; run < 6; run++) {
    const a = randomWalk(1500, 0.012);
    for (const g of ALL) {
      const ta = sim(a, g).tradeList;
      const k = 900;
      const b = a.map((x, i) => (i < k ? x : { ...x, open: x.open * 1.3, close: x.close * 0.7, high: x.high * 1.4, low: x.low * 0.6 }));
      const tb = sim(b, g).tradeList;
      const before = (list) => list.filter((t) => t.exitIdx < k - 1).map((t) => JSON.stringify(t));
      assert.deepStrictEqual(before(tb), before(ta), `${g.rule}: future candles changed a past trade`);
      checked += before(ta).length;
    }
  }
  assert.ok(checked > 50, "enough trades checked: " + checked);
  console.log(`  ✔ no peeking at the future (${checked} trades unchanged when every later candle was altered)`);
}

// 2-4. Fills and costs. The test decides exactly when the signal fires (candle 159, so the trade opens at 160's
// open), then hand-makes the candles that follow, so the right answer is known exactly.
const realSignal = ctx.btMakeSignal;
const at = (k) => { ctx.btMakeSignal = () => (i) => i === k; };
function handMade(after) {
  const bars = [];
  let p = 1;
  for (let i = 0; i < 160; i++) { const o = p, c = p * (1 + (i % 2 ? 0.003 : -0.002)); bars.push({ time: 1700000000 + i * 3600, open: o, close: c, high: Math.max(o, c) * 1.002, low: Math.min(o, c) * 0.998, volume: 1000 }); p = c; }
  for (const x of after(p)) bars.push({ time: 1700000000 + bars.length * 3600, volume: 1000, ...x });
  return bars;
}
const g = { ...E.BT_DEFAULTS.PULLBACK, maxHold: 10 };
const tradeAt160 = (bars) => { at(159); const t = sim(bars, g).tradeList.find((x) => x.entryIdx === 160); ctx.btMakeSignal = realSignal; return t; };
{
  // 2a. sells at exactly the entry price -> loses exactly the costs
  const t2 = tradeAt160(handMade((p) => Array.from({ length: 30 }, () => ({ open: p, high: p, low: p, close: p }))));
  const expected = (1 - costs.slip) / (1 + costs.slip) * (1 - costs.fee) - 1 - costs.fee;   // buy & sell slippage, both fees
  assert.ok(t2 && t2.reason === "TIME" && Math.abs(t2.retPct / 100 - expected) < 1e-9, `flat trade lost ${t2 && t2.retPct}%, expected ${expected * 100}%`);
  console.log(`  ✔ costs: a trade that sells at its buy price loses exactly ${(-expected * 100).toFixed(3)}% (2 × 0.29% fee + 2 × 0.3% slippage)`);
  // 2b. every random-market trade without a partial exit matches the cost formula exactly
  let n = 0;
  for (let run = 0; run < 3; run++) {
    const bars = randomWalk(1500, 0.012);
    for (const gg of ALL) for (const t of sim(bars, gg).tradeList) {
      if (t.tp1) continue;
      const want = (t.exitPrice / t.entryPrice) * (1 - costs.fee) - 1 - costs.fee;
      assert.ok(Math.abs(t.retPct / 100 - want) < 1e-9, "cost formula");
      assert.ok(Math.abs(t.entryPrice - bars[t.entryIdx].open * (1 + costs.slip)) < 1e-12, "buys at the next candle's open plus slippage");
      n++;
    }
  }
  console.log(`  ✔ costs and fills match the formula exactly on ${n} random-market trades (buy at the next open + slippage)`);

  // 3. one candle touches both the stop and target 1 -> counted as a stop-out
  const t3 = tradeAt160(handMade((p) => [{ open: p, high: p * 1.2, low: p * 0.8, close: p }, ...Array.from({ length: 20 }, () => ({ open: p, high: p, low: p, close: p }))]));
  assert.ok(t3 && t3.reason === "SL" && t3.r < -0.9, `stop and target in one candle: ${t3 && t3.reason} ${t3 && t3.r}`);
  console.log("  ✔ worst case: a candle that hits both the stop and the target counts as a stop-out");

  // 4. target 1 reached and the same candle dips back to the entry (above the stop) -> the rest closes at entry
  const t4 = tradeAt160(handMade((p) => {
    const e = p * (1 + costs.slip);
    return [{ open: p, high: e * 1.2, low: e * 0.9995, close: e * 1.01 }, ...Array.from({ length: 20 }, () => ({ open: e * 1.5, high: e * 1.6, low: e * 1.4, close: e * 1.5 }))];
  }));
  assert.ok(t4 && t4.reason === "BE" && t4.bars === 1, `target 1 then back to entry in one candle should close at break-even, got ${t4 && t4.reason}`);
  console.log("  ✔ worst case: target 1 then back to the entry in one candle closes the rest at break-even (no imaginary target 2)");

  // 4b. a gap down through the stop fills at the (worse) open, not the stop price
  const t5 = tradeAt160(handMade((p) => [{ open: p, high: p * 1.001, low: p * 0.999, close: p }, { open: p * 0.7, high: p * 0.71, low: p * 0.69, close: p * 0.7 }]));
  assert.ok(t5 && t5.reason === "SL" && t5.exitPrice <= p0(t5) * 0.7 * (1 - costs.slip) + 1e-12, "gap through the stop fills at the open");
  console.log("  ✔ worst case: a gap down through the stop fills at the gap price, not the stop");
}
function p0(t) { return t.entryPrice / (1 + costs.slip); }

// 5. Small-sample confidence: fewer trades = less sure
{
  assert.ok(E.tConfidence(2, 9) < E.tConfidence(2, 200), "10 trades should be less convincing than 200");
  assert.ok(Math.abs(E.tConfidence(2.262, 9) - 0.975) < 0.004, "matches Student's t (2.262 at 9 df = 97.5%)");
  console.log("  ✔ confidence uses the small-sample (Student t) formula");
}

// 6. No fake edges: on random walks (where no strategy can have a real edge) the walk-forward + the app's pass
//    rules (as many setups as the app tests at once) should almost never declare an edge.
(async () => {
  const runs = Number(process.env.FAKE_EDGE_RUNS || 12), setups = 24, need = 1 - 0.2 / setups;
  let robust = 0, passedOld = 0, passedNew = 0;
  const t0 = Date.now();
  for (let r = 0; r < runs; r++) {
    const bars = randomWalk(3200, 0.01);
    const rec = await E.btAnalysePair(bars, { key: "rw" + r, symbol: "RW", tf: "1h", tLow: "x", qLow: "y", epoch: 1 },
      { epoch: 1, genomesByPair: {}, hallByPair: {} }, costs, cfg, () => true, () => {});
    const st = rec.oosStats, o = rec.oos;
    const base = st.n >= 15 && o.pf >= 1.15 && o.expR >= 0.05 && o.folds > 0 && o.posFolds / o.folds >= 0.5 && (st.stability || 0) >= 0.5;
    if (rec.verdict === "ROBUST") robust++;
    if (base && st.pEdge >= 0.8) passedOld++;
    if (base && st.pEdge >= need) passedNew++;
  }
  console.log(`  · ${runs} random markets (${Math.round((Date.now() - t0) / 1000)}s): 'ROBUST' ${robust}, passed the old 80% rule ${passedOld}, passed the new rule ${passedNew}`);
  assert.ok(passedNew <= Math.ceil(runs * 0.05), "the new rule should almost never find an edge in random data");
  console.log("  ✔ no fake edges: random markets don't pass the app's (new) edge test");
  console.log("backtest-engine: all checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
