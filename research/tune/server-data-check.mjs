// How closely the server's Trend Score (from PulseX's hourly pool snapshots, supabase/functions/shield-daily/
// trend-data.mjs) matches the one built from every swap (what the Strategy Lab tested). Per token: the daily score
// over the last year, and the vault-period result of following it.
//   NODE_USE_ENV_PROXY=1 node research/tune/server-data-check.mjs
import { createRequire } from "node:module";
import { trendData } from "../../supabase/functions/shield-daily/trend-data.mjs";
import { SHIELD_TOKENS } from "../../supabase/functions/shield-daily/daily.mjs";
const require = createRequire(import.meta.url);
const C = require("../lib/candles.js"), V = require("../lib/vault.js"), T = require("../../js/13c-trend-score.js");
const SYM = { PLS: "PLS", PLSX: "PLSX", HEX: "HEX", INC: "INC", eHEX: "EHEX", PRVX: "PRVX" };
const t0 = Date.now();
// same end as the swap data (yesterday)
const srv = await trendData(SHIELD_TOKENS);
console.log(`server data fetched in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
const plsH = C.candles("PLS", "1h", "usd"), ph = { t: Float64Array.from(plsH, (x) => x.time), c: Float64Array.from(plsH, (x) => x.close) };
const sph = { t: Float64Array.from(srv.plsHourly.t), c: Float64Array.from(srv.plsHourly.c) };
let worst = 0;
for (const tk of SHIELD_TOKENS) {
  const swap = C.candles(SYM[tk.sym], "1D", "usd"), mine = srv.daily[tk.sym];
  const end = Math.min(swap[swap.length - 1].time, mine[mine.length - 1].time);
  const sw = swap.filter((x) => x.time <= end), sv = mine.filter((x) => x.time <= end);
  const a = T.trendScore(sw, ph), b = T.trendScore(sv, sph);
  const byT = new Map(sv.map((x, i) => [x.time, b.series[i]]));
  const diffs = [];
  sw.forEach((x, i) => { if (x.time > end - 365 * 86400 && byT.has(x.time)) diffs.push(Math.abs(a.series[i] - byT.get(x.time))); });
  const mean = diffs.reduce((s, d) => s + d, 0) / diffs.length, max = Math.max(...diffs);
  const closeDiff = Math.abs(Math.log(sw[sw.length - 1].close / sv[sv.length - 1].close));
  // the vault period, followed with each set of candles
  const va = V.devEnd(sw.length), from = sw[va].time, vb = sv.findIndex((x) => x.time >= from);
  const rSwap = T.tsBacktest(sw, ph, va, sw.length), rSrv = T.tsBacktest(sv, sph, vb, sv.length);
  worst = Math.max(worst, mean);
  console.log(`${tk.sym.padEnd(5)} ${sv.length} vs ${sw.length} days · last close differs ${(closeDiff * 100).toFixed(2)}% · score last 365 days: typical gap ${(mean * 100).toFixed(1)} points, largest ${(max * 100).toFixed(0)} · today ${(a.score * 100).toFixed(0)}% vs ${(b.score * 100).toFixed(0)}% · vault result ${(rSwap * 100).toFixed(1)}% (swaps) vs ${(rSrv * 100).toFixed(1)}% (server)`);
}
console.log(worst < 0.05 ? "\n✔ server scores track the tested ones closely" : "\n✘ server scores drift from the tested ones");
