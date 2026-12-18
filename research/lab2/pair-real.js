// HEX ⇄ eHEX with REAL costs: every switch is two PulseX swaps (sell one into its WPLS pool, buy the other from its
// WPLS pool), each sized against that pool's real reserves at the end of the last finished hour (x·y = k, 0.29% fee),
// using the same walk-forward holdings as Strategy Lab 2. Prices come from the reserves too, not from candles.
// Compared with buying HEX (or eHEX) once and holding, with the same real costs. Needs data/bt (reserves).
//   node research/lab2/pair-real.js
const fs = require('node:fs'), path = require('node:path');
const D = require('../../js/08c-bt-data.js'), L = require('./lab2.js'); L.init();
const ROOT = path.join(__dirname, '..', '..'), idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/bt/index.json')));
const res = (s) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/bt', idx.tokens[s].reserves.file)));
const RH = res('HEX'), RE = res('EHEX');
const PL = L.PLSD, ch = L.FAM.PAIR.charts(PL)[0];
L.evaluate(PL, 'PAIR', ch, L.COST);
const W = ch.stitched, first = ch.first, n = PL.n, delay = Number(process.env.DELAY_H || 0) * 3600;
const at = (R, t) => D.btReservesAt(R, t + delay);
const sell = (R, qty, t) => { const r = at(R, t); return r ? D.btSwapOut(qty, r.tok, r.quo) : NaN; };   // tokens -> PLS
const buy = (R, pls, t) => { const r = at(R, t); return r ? D.btSwapOut(pls, r.quo, r.tok) : NaN; };     // PLS -> tokens
const spot = (R, t) => { const r = at(R, t); return r ? r.quo / r.tok : NaN; };
const pc = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;
console.log(`walk-forward from ${new Date(PL.t[first] * 1000).toISOString().slice(0, 10)} to ${new Date(PL.t[n - 1] * 1000).toISOString().slice(0, 10)}${delay ? `, every swap ${delay / 3600}h later than planned` : ''}`);
for (const size of [1e6, 1e7, 1e8, 1e9]) {
  const t0 = PL.t[first];
  let side = W[0][first - 1] ? 'H' : 'E', qty = buy(side === 'H' ? RH : RE, size, t0), switches = 0;
  for (let i = first + 1; i < n; i++) {
    const want = W[0][i - 1] ? 'H' : 'E'; if (want === side) continue;
    const t = PL.t[i], pls = sell(side === 'H' ? RH : RE, qty, t), q2 = buy(want === 'H' ? RH : RE, pls, t);
    if (!(q2 > 0)) continue;   // no reserves for that hour: stay put
    qty = q2; side = want; switches++;
  }
  const tEnd = PL.t[n - 1] + 86400, endPls = sell(side === 'H' ? RH : RE, qty, tEnd);
  const holdH = sell(RH, buy(RH, size, t0), tEnd), holdE = sell(RE, buy(RE, size, t0), tEnd);
  const hexNow = endPls / spot(RH, tEnd), hexHold = buy(RH, size, t0);
  console.log(`${(size / 1e6).toLocaleString('en-GB')}M PLS: switching ${pc(endPls / size - 1)} in PLS (${switches} switches) · holding HEX ${pc(holdH / size - 1)} · holding eHEX ${pc(holdE / size - 1)} · HEX-equivalent ×${(hexNow / hexHold).toFixed(3)} vs holding HEX`);
}
