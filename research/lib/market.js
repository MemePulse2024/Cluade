// The market filters the engine can use, built from the same swap candles as everything else:
//   wpls: PLS's hourly dollar price (for "PLS above its 7-day / 30-day average")
//   breadth: share of the core tokens above their 50-hour EMA, per hour
const C = require("./candles.js");
const ema = (a, n) => { const o = new Float64Array(a.length), k = 2 / (n + 1); o[0] = a[0]; for (let i = 1; i < a.length; i++) o[i] = a[i] * k + o[i - 1] * (1 - k); return o; };
function market() {
  const pls = C.candles("PLS", "1h", "usd");
  const wpls = pls.map((x) => ({ t: x.time, px: x.close }));
  const bmap = new Map();
  for (const s of C.SYMS) {
    const hb = C.candles(s, "1h", "usd"); if (!hb) continue;
    const cl = hb.map((x) => x.close), e = ema(cl, 50);
    for (let i = 50; i < cl.length; i++) { const m = bmap.get(hb[i].time) || [0, 0]; if (cl[i] > e[i]) m[0]++; m[1]++; bmap.set(hb[i].time, m); }
  }
  const breadth = [...bmap.entries()].sort((a, b) => a[0] - b[0]).filter(([, m]) => m[1] >= 3).map(([t, m]) => ({ t, b: m[0] / m[1], n: m[1] }));
  return { wpls, breadth };
}
module.exports = { market };
