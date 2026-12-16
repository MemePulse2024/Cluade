// Candles for the Strategy Lab, from the 5-minute swap candles made by research/fetch-swaps.js.
//
// Prices come ONLY from real swaps' own exchange rates (amount of quote token / amount of token):
//   • in PLS:  the pool's rate itself (PLSX, HEX, INC and eHEX trade against WPLS), from the very first swap;
//   • in US$:  that rate × PLS's dollar price in the same 5 minutes, from the WPLS/DAI pool (DAI from Ethereum).
//     PLS itself = the WPLS/DAI rate; PRVX trades against USDC from Ethereum, so its rate is already dollars.
// The subgraph's own dollar figures are NOT used for prices: they were 10-15% off in the first days after launch.
// A dollar price exists from 16 May 2023, when the WPLS/DAI pool opened; before that only PLS prices exist.
//
// Two conservative rules (they can only make results worse, never better; every strategy here buys, then sells):
//   • a pool's first hour is skipped: its opening price is whatever ratio the liquidity was added at, and traders
//     arbitrage it into line within minutes (the WPLS/DAI pool opened at 0.0000001 DAI per PLS). So dollar prices
//     start at 03:00 UTC on 16 May 2023.
//   • an upward wick more than 50% above the candle's body is cut to 50%: those are single swaps where one buyer
//     paid far over the price (the pool's price didn't move), and nobody could have SOLD there. Downward wicks are
//     kept, so stops are still hit by them. (About 50 of 1.75 million 5-minute candles, mostly launch hours.)
//
// Raw otherwise: every price is a real swap. The app's candle cleaner (despikeBars) decides whether a candle is a
// bad print by looking at the NEXT candles, which a trader at that moment couldn't see, so it isn't used here.
const fs = require("node:fs");
const path = require("node:path");

const DIR = path.join(__dirname, "..", "data", "swaps5m");
const TF_SEC = { "15m": 900, "1h": 3600, "4h": 14400, "1D": 86400 };
const SYMS = ["PLS", "PLSX", "HEX", "INC", "EHEX", "PRVX"];
const QUOTE = { PLS: "usd", PLSX: "pls", HEX: "pls", INC: "pls", EHEX: "pls", PRVX: "usd" };   // what each pool trades against

// saved rows: [t, o, h, l, c, buyQuote, sellQuote, trades, dustTrades, buyUsdSubgraph, sellUsdSubgraph]
//   o..c = the pool's own rate (quote token per token), swaps under $1 left out; volumes in the quote token
const cache = new Map();
const OPENING = 3600, WICK_CAP = 1.5;
function load5m(sym) {
  if (cache.has(sym)) return cache.get(sym);
  const file = path.join(DIR, `${sym}.jsonl`);
  if (!fs.existsSync(file)) return null;
  const rows = [];
  let swaps = 0, days = 0;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (!line) continue;
    let d; try { d = JSON.parse(line); } catch (_) { continue; }   // a line still being written
    days++; swaps += d.swaps;
    for (const r of d.rows) rows.push(r);
  }
  rows.sort((a, b) => a[0] - b[0]);
  const first = rows.find((r) => r[1] > 0);
  const out = { rows, swaps, days, opensAt: first ? first[0] + OPENING : Infinity };   // the pool's first hour is skipped
  cache.set(sym, out);
  return out;
}

// 5-minute rows in the chosen unit: [t, o, h, l, c, buyVol, sellVol, trades]
//   price and volume: from the pool's own amounts (see top), converted with PLS's dollar price where needed.
//   PLS's dollar price for a slot = the WPLS/DAI pool's last rate in that slot, or the last one before it.
function series(sym, unit = "usd") {
  const d = load5m(sym);
  if (!d) return null;
  if (unit === "pls" && sym === "PLS") return null;                     // PLS priced in PLS is always 1
  const P = load5m("PLS");
  if (!P) throw new Error("PLS data missing: run research/fetch-swaps.js");
  const ref = P.rows, q = QUOTE[sym];
  const out = [];
  let k = 0, px = 0;                                                     // px = PLS in dollars, as of this slot
  for (const r of d.rows) {
    const t = r[0];
    while (k < ref.length && ref[k][0] <= t) { if (ref[k][4] > 0 && ref[k][0] >= P.opensAt) px = ref[k][4]; k++; }
    if (t < d.opensAt) continue;                                         // the pool's opening hour
    let mul;
    if (unit === "usd") mul = q === "usd" ? 1 : px;                      // pls-quoted pool -> dollars
    else mul = q === "pls" ? 1 : (px > 0 ? 1 / px : 0);                  // dollar-quoted pool -> PLS
    if (!(mul > 0)) continue;                                            // no dollar price yet (before 16 May 2023)
    const o = r[1] * mul, l = r[3] * mul, c = r[4] * mul, h = Math.min(r[2] * mul, Math.max(o, c) * WICK_CAP);
    if (!(o > 0 && c > 0)) continue;                                     // only dust swaps in this slot: no price
    out.push([t, o, h, l, c, r[5] * mul, r[6] * mul, r[7]]);
  }
  return out;
}

// rows: [t, o, h, l, c, buyVol, sellVol, trades] -> { time, open, high, low, close, volume, buy, sell, trades }.
// A period with no trades is a flat candle at the last price with volume 0 (nobody traded, so the price didn't move).
// Only finished candles: the one still forming is dropped.
function build(rows, tf) {
  const step = TF_SEC[tf];
  const out = [];
  let cur = null, last = 0;
  for (const r of rows) {
    const [t0, o, h, l, c, bv, sv, n] = r;
    const t = t0 - (t0 % step);
    if (!cur || cur.time !== t) {
      if (cur) { out.push(cur); for (let k = cur.time + step; k < t; k += step) out.push({ time: k, open: last, high: last, low: last, close: last, volume: 0, buy: 0, sell: 0, trades: 0, filled: true }); }
      cur = { time: t, open: o, high: h, low: l, close: c, volume: 0, buy: 0, sell: 0, trades: 0 };
    }
    if (h > cur.high) cur.high = h;
    if (l < cur.low) cur.low = l;
    cur.close = c; cur.volume += bv + sv; cur.buy += bv; cur.sell += sv; cur.trades += n;
    last = c;
  }
  if (cur) out.push(cur);
  const nowSec = Math.floor(Date.now() / 1000);
  while (out.length && out[out.length - 1].time + step > nowSec) out.pop();
  return out;
}
const candles = (sym, tf, unit = "usd") => { const s = series(sym, unit); return s ? build(s, tf) : null; };

module.exports = { load5m, series, build, candles, TF_SEC, SYMS, QUOTE, DIR, OPENING, WICK_CAP };
