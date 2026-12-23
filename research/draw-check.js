// How often does "Draw this chart for me" (js/05c) find lines in pure chance? Made-up random prices only.   node research/draw-check.js [charts, default 2000] [candles on screen, default 140] [seed]
const { cdRead } = require('../js/05c-chart-draw.js'), N = +process.argv[2] || 2000, W = +process.argv[3] || 140; let a = +process.argv[4] || 1;
const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, n = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const real = process.argv[5] === 'real' ? realCharts() : null;   // real 4-hour charts of the core tokens, the same length, for comparison
const c = {}, shapes = {}; let any = 0;
for (let k = 0; k < N; k++) { let p = 1; const bars = real ? real(k) : Array.from({ length: W }, (_, i) => { const o = p; let h = p, l = p; for (let j = 0; j < 6; j++) { p *= Math.exp(n() * 0.008); h = Math.max(h, p); l = Math.min(l, p); } return { time: i * 900, open: o, close: p, high: h, low: l, volume: Math.exp(n()) }; }); const R = cdRead(bars); for (const x of R.items) c[x.key] = (c[x.key] || 0) + 1; shapes[R.shape[0]] = (shapes[R.shape[0]] || 0) + 1; if (R.items.some((x) => x.kind !== 'dot')) any++; }
const pc = (v) => `${(v / N * 100).toFixed(0)}%`; console.log(`${N} ${real ? 'real' : 'random'} charts of ${W} candles: any line or level ${pc(any)}`, Object.fromEntries(Object.entries(c).map(([k, v]) => [k, pc(v)])), Object.fromEntries(Object.entries(shapes).map(([k, v]) => [k, pc(v)])));
function realCharts() {
  const fs = require('node:fs'), { btUnpack } = require('../js/08c-bt-data.js'), idx = JSON.parse(fs.readFileSync('data/bt/index.json')), sets = [];
  for (const s of Object.keys(idx.tokens)) { const u = idx.tokens[s].units; for (const q of Object.keys(u)) for (const tf of ['1h', '4h', '1D']) if (u[q][tf]) { const raw = fs.readFileSync('data/bt/' + u[q][tf].file), j = JSON.parse(raw[0] === 31 ? require('node:zlib').gunzipSync(raw) : raw), b = btUnpack(j); if (b.length > W * 2) sets.push(b); } }
  return (k) => { const b = sets[k % sets.length], i = Math.floor(r() * (b.length - W)); return b.slice(i, i + W); };
}
