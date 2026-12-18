// Trying to break Strategy Lab 2's results before trusting them.  node research/lab2/check.js
//  1. no peeking: changing every price and volume after a day never changes a weight decided up to that day
//  2. fills: the same walk-forward holdings filled at the next day's average price, or a whole day later (its close)
//  3. by year: is the result spread over time or one lucky stretch?
const L = require('./lab2.js'); L.init();
const pc = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;
const clone = (D, k, f) => ({ ...D, A: Object.fromEntries(Object.entries(D.A).map(([s, a]) => [s, { ...a, ...Object.fromEntries(['o', 'h', 'l', 'c', 'buy', 'sell'].map((key) => [key, Float64Array.from(a[key], (x, i) => (i > k ? x * f(i, key) : x))])) }])) });
let bad = 0;
for (const fk of (process.env.FAMS || 'PAIR,FLOW,REGIME,ROT').split(',')) for (const D of [L.USD, L.PLSD]) for (const ch of L.FAM[fk].charts(D)) {
  const grid = L.FAM[fk].grid(), pick = [grid[0], grid[Math.floor(grid.length / 2)], grid[grid.length - 1]];
  for (const g of pick) {
    const W = L.FAM[fk].weights(D, ch, g);
    for (const k of [ch.start + 300, ch.start + 600]) {
      if (k >= D.n - 5) continue;
      const D2 = clone(D, k, (i, key) => (key === 'buy' ? (i % 3 ? 4 : 0.1) : key === 'sell' ? (i % 2 ? 0.2 : 5) : i % 2 ? 2.5 : 0.3));
      const ch2 = L.FAM[fk].charts(D2).find((c) => c.name === ch.name);
      const W2 = L.FAM[fk].weights(D2, ch2, g);
      for (let a = 0; a < W.length; a++) for (let i = 0; i <= k; i++) if (W[a][i] !== W2[a][i]) { bad++; if (bad < 5) console.log('PEEK', fk, ch.name, JSON.stringify(g), 'day', i, 'cut', k); break; }
    }
  }
}
console.log(bad ? `NO-PEEKING CHECK FAILED (${bad})` : '✔ no peeking: later prices and volumes never change an earlier weight (every family, every chart, 3 settings × 2 cut days)');
// 2 + 3 on the walk-forward results
for (const fk of ['PAIR', 'FLOW']) for (const D of [L.USD, L.PLSD]) for (const ch of L.FAM[fk].charts(D)) {
  const r = L.evaluate(D, fk, ch, L.COST); if (!r) continue;
  const W = ch.stitched, first = ch.first, n = D.n;
  const alt = (mode) => ch.assets.map((a) => ({ ...a, o: Float64Array.from(a.o, (x, i) => (mode === 'avg' ? (a.o[i] + a.h[i] + a.l[i] + a.c[i]) / 4 : a.c[i])) }));
  const avg = L.sim(alt('avg'), W, first, n, L.COST).ret, late = L.sim(alt('close'), W, first, n, L.COST).ret;
  const years = []; for (let y = 2023; y <= 2026; y++) { const a = Math.max(first, D.t.findIndex((t) => t >= Date.UTC(y, 0, 1) / 1000)), b = D.t.findIndex((t) => t >= Date.UTC(y + 1, 0, 1) / 1000); const z = b < 0 ? n : b; if (a < 0 || z - a < 20) continue; const hold = L.sim(ch.assets, ch.assets.map((_, j) => new Float64Array(n).fill(j === 0 ? 1 : 0)), a, z, L.COST).ret; years.push(`${y}: ${pc(L.sim(ch.assets, W, a, z, L.COST).ret)} (hold ${pc(hold)})`); }
  console.log(`${fk} ${ch.name.padEnd(22)} next open ${pc(r.wf).padEnd(9)} day's average ${pc(avg).padEnd(9)} a day later ${pc(late).padEnd(9)} | ${years.join(' · ')}`);
}
