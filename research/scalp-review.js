// Run with node research/scalp-review.js path/to/PLSX/pls-15m.json
const fs = require('node:fs');
const { btUnpack } = require('../js/08c-bt-data');
const packed = JSON.parse(fs.readFileSync(process.argv[2]));
if (packed.step !== 900) throw Error('Expected 15m candles');
const bars = btUnpack(packed);
const source = fs.readFileSync(require.resolve('../js/08-backtest'), 'utf8');
const levels = Function(source.match(/const TF_CAPS = [\s\S]*?function tradeLevels[\s\S]*?\n}/)[0] + ';return tradeLevels')();
// Optional sensitivity checks added after the primary run.
const slip = process.argv.includes('--fees-only') ? 0 : 0.001;
const net = (1 - 0.0029) ** 2 * (1 - slip) ** 2;
const skipFilled = process.argv.includes('--skip-filled');
function trial(i, first) {
  const entry = bars[i].open;
  let tr = 0;
  for (let j = i - 60; j < i; j++) {
    const b = bars[j], prev = bars[j - 1].close;
    tr += Math.max(b.high, prev) - Math.min(b.low, prev);
  }
  const { sl, tp1, tp2 } = levels(entry, 1.5 * tr / 60, first, first + 1, '15m');
  const mismatch = net * (tp1 + tp2) / 2 - entry < entry - net * sl;
  let half = false, exit = bars[i + 15].close;
  for (const b of bars.slice(i, i + 16)) {
    if (b.low <= sl) { exit = Math.min(sl, b.open); break; }
    if (b.high >= tp1) half = true;
    if (b.high >= tp2) { exit = tp2; break; }
  }
  return { pnl: net * (half ? (tp1 + exit) / 2 : exit) / entry - 1, mismatch };
}
let seed = 43;
const split = Math.floor(bars.length * 2 / 3);
const rows = {};
for (let i = 61; i + 95 + 16 <= bars.length; i++) {
  if (bars[i].time % 86400 || (i < split && i + 110 >= split)) continue;
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  if (skipFilled && bars.slice(i - 61, i + 111).some(b => b.filled)) continue;
  for (const [when, j] of [['midnight', i], ['random', i + Math.floor(seed / 2 ** 32 * 96)]]) {
    for (const first of [1, 2]) {
      const key = [i < split ? 'early' : 'late', when, first].join('/');
      (rows[key] ||= []).push(trial(j, first));
    }
  }
}
console.log('period/timing/firstTargetR n meanNet% profitable% mismatch%');
for (const [key, runs] of Object.entries(rows)) {
  const pct = fn => (100 * runs.reduce((a, r) => a + Number(fn(r)), 0) / runs.length).toFixed(3);
  console.log(key, runs.length, pct(r => r.pnl), pct(r => r.pnl > 0), pct(r => r.mismatch));
}
