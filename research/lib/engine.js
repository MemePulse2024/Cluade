// Runs the app's own strategy engine (js/08-backtest.js, unchanged) in Node, so research results are produced by
// exactly the code the app trades with: the same 8 entry rules, the same stops/targets, fees, slippage and
// walk-forward. Adds one research-only rule, RANDOM (entries at random, the same exits), used as the luck check.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadEngine() {
  let src = fs.readFileSync(path.join(__dirname, "..", "..", "js", "08-backtest.js"), "utf8");
  // The app gives wickless candles (old hourly snapshots) made-up wicks sized from the WHOLE history's typical
  // wick: that peeks at the future, and swap candles have real wicks anyway (a 1-trade candle really has none).
  // Switched off here; the rest of the engine is used exactly as written.
  const WICK = "if (realShare < 0.97) {";
  if (src.split(WICK).length !== 2) throw new Error("engine changed: wick-fill line not found exactly once");
  src = src.replace(WICK, "if (realShare < 0.97 && !NO_WICK_FILL) {");
  const ctx = vm.createContext({ console, performance, setTimeout, Math, Float64Array, Float32Array, Int32Array, Uint8Array, Map, Set, JSON, Number, Array, Object, Infinity, NaN, isFinite, Promise, Error, String });
  vm.runInContext(`'use strict';
let wplsHourlyRows = [], wplsHourlyVer = 0, breadthRows = [], breadthVer = 0;
const NO_WICK_FILL = true;
function getTimeframeSeconds(tf) { return { '15m': 900, '1h': 3600, '4h': 14400, '1D': 86400 }[tf] || 900; }
${src}
// research only: RANDOM entries (probability g.p per candle, own seeded generator g.seed) with the rule's exits
const __base = btMakeBaseSignal;
btMakeBaseSignal = function (ind, g) {
  if (g.rule !== 'RANDOM') return __base(ind, g);
  const rng = btRng(g.seed || 1), p = g.p || 0.01, n = ind.n, fire = new Uint8Array(n);
  for (let i = 0; i < n; i++) fire[i] = rng() < p ? 1 : 0;
  return (i) => fire[i] === 1;
};
globalThis.__eng = {
  BT_RULES, BT_RULE_KEYS, BT_DEFAULTS, BT_SPACE, BT_COSTS, BT_CFG, BT_WARMUP, BT_EMBARGO, PLAIN_RULES,
  btBuildIndicatorsRaw, btSimulate, btFitness, btRandomGenome, btMutate, btCrossover, btNormalize, btKey, btRng, btHash,
  btAnalysePair, btStitch, btTradeStats, btVerdict, getMarketRegime, getBreadth,
  HOLD_CAP, TF_CAPS,   // the app's caps on how long a trade is held and how far its targets are (the tuner can test lifting them)
  setMarket(wpls, breadth) { wplsHourlyRows = wpls; wplsHourlyVer++; breadthRows = breadth; breadthVer++; regimeCache = null; breadthCache = null; },
};`, ctx, { filename: "08-backtest.js" });
  return ctx.__eng;
}
module.exports = { loadEngine };
