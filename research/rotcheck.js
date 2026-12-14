// Trying to break the hourly rotation result before trusting it.
// Rule: once a week, hold the token with the best return over the last L hours, if it's above its own
// 50-hour average and that return is positive; otherwise hold USD. Costs on every buy and sell.
const fs = require("node:fs");
const path = require("node:path");
const TOKENS = ["PLS", "PLSX", "HEX", "INC", "EHEX"];
const load = (s) => JSON.parse(fs.readFileSync(path.join(__dirname, "data", s + ".json")));
const raw = Object.fromEntries(TOKENS.map((t) => [t, new Map(load(t).map(([t2, p]) => [t2, p]))]));
const hours = [...raw.PLS.keys()].filter((h) => TOKENS.every((t) => raw[t].has(h))).sort((a, b) => a - b);
const P = TOKENS.map((t) => hours.map((h) => raw[t].get(h)));
const n = hours.length;
const START = hours.findIndex((h) => h >= Date.UTC(2024, 0, 27) / 1000);   // same out-of-sample start as test.js

function sim({ L = 56, ma = 50, week = 168, offset = 0, cost = 0.006, from = START, to = n, exclude = -1, filter = true }) {
  let eq = 1, held = -1, trades = 0, peak = 1, dd = 0;
  const sma = (p, i) => { let s = 0; for (let j = i - ma + 1; j <= i; j++) s += p[j]; return s / ma; };
  let want = -1;
  for (let i = Math.max(from, ma + L); i < to; i++) {
    if ((i - offset) % week === 0) {
      let best = -1, bestR = 0;
      P.forEach((p, k) => { if (k === exclude) return; const r = p[i - 1] / p[i - 1 - L] - 1; if (r > bestR && (!filter || p[i - 1] > sma(p, i - 1))) { best = k; bestR = r; } });
      want = best;                                         // decided on the previous hour's close
    }
    if (want !== held) { eq *= (1 - cost) ** ((held >= 0) + (want >= 0)); held = want; trades++; }
    if (held >= 0) eq *= P[held][i] / P[held][i - 1];
    peak = Math.max(peak, eq); dd = Math.min(dd, eq / peak - 1);
  }
  return { eq, trades, dd };
}
const pct = (x) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(0)}%`;
const base = sim({});
console.log(`Base (L=56h, weekly): ${pct(base.eq - 1)} · worst drop ${pct(base.dd)} · ${base.trades} switches`);

const offs = [];
for (let o = 0; o < 168; o += 6) offs.push(sim({ offset: o }).eq);
offs.sort((a, b) => a - b);
console.log(`Switch day/hour moved (28 different starts): worst ${pct(offs[0] - 1)}, middle ${pct(offs[14] - 1)}, best ${pct(offs[27] - 1)}; ${offs.filter((x) => x > 1).length}/28 made money`);

for (const c of [0.01, 0.015]) console.log(`Costs ${c * 100}% per side: ${pct(sim({ cost: c }).eq - 1)}`);
for (const L of [24, 48, 72, 96, 168]) console.log(`Lookback ${L}h: ${pct(sim({ L }).eq - 1)}`);
for (const w of [24, 72, 336]) console.log(`Switch every ${w}h: ${pct(sim({ week: w }).eq - 1)}`);
console.log(`Without the uptrend filter: ${pct(sim({ filter: false }).eq - 1)}`);
TOKENS.forEach((t, k) => console.log(`Without ${t}: ${pct(sim({ exclude: k }).eq - 1)}`));

// by period
const yrs = [[Date.UTC(2024, 0, 27), Date.UTC(2024, 6, 1)], [Date.UTC(2024, 6, 1), Date.UTC(2025, 0, 1)], [Date.UTC(2025, 0, 1), Date.UTC(2025, 6, 1)], [Date.UTC(2025, 6, 1), Date.UTC(2026, 0, 1)], [Date.UTC(2026, 0, 1), Date.UTC(2026, 6, 1)], [Date.UTC(2026, 6, 1), Date.UTC(2027, 0, 1)]];
for (const [a, b] of yrs) {
  const from = hours.findIndex((h) => h >= a / 1000), to = Math.max(from + 1, hours.findIndex((h) => h >= b / 1000) === -1 ? n : hours.findIndex((h) => h >= b / 1000));
  const r = sim({ from, to });
  const hold = TOKENS.map((_, k) => P[k][to - 1] / P[k][from]).reduce((x, y) => x + y) / TOKENS.length;
  console.log(`${new Date(a).toISOString().slice(0, 7)} → ${new Date(b).toISOString().slice(0, 7)}: rotation ${pct(r.eq - 1)} · holding all 5 ${pct(hold - 1)}`);
}
// biggest single gains: is it a handful of lucky weeks?
{
  const gains = [];
  let held = -1, entry = 0, want = -1;
  const L = 56, ma = 50;
  const sma = (p, i) => { let s = 0; for (let j = i - ma + 1; j <= i; j++) s += p[j]; return s / ma; };
  for (let i = START; i < n; i++) {
    if (i % 168 === 0) { let best = -1, bestR = 0; P.forEach((p, k) => { const r = p[i - 1] / p[i - 1 - L] - 1; if (r > bestR && p[i - 1] > sma(p, i - 1)) { best = k; bestR = r; } }); want = best; }
    if (want !== held) { if (held >= 0) gains.push({ t: TOKENS[held], g: P[held][i] / entry - 1, at: new Date(hours[i] * 1000).toISOString().slice(0, 10) }); held = want; entry = held >= 0 ? P[held][i] : 0; }
  }
  gains.sort((a, b) => b.g - a.g);
  let all = 1, noTop = 1;
  gains.forEach((x, i) => { all *= 1 + x.g; if (i >= 5) noTop *= 1 + x.g; });
  console.log(`\n${gains.length} holds. Top 5: ${gains.slice(0, 5).map((x) => `${x.t} ${pct(x.g)} (${x.at})`).join(", ")}`);
  console.log(`Without the 5 best weeks (before costs): ${pct(noTop - 1)} (with them: ${pct(all - 1)})`);
}
