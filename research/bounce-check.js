// How often does the bounce check (js/08i-bt-bounce.js) call a difference on prices that are pure chance? Run: node research/bounce-check.js
// Random walks with a downward drift and the daily swings of a PulseChain token, 1,300 days each; and the same with runs of good and bad months.
const { bcFind, bcSay } = require('../js/08i-bt-bounce.js');
let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, nrm = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
for (const [name, vol, drift, swing] of [['plain, 6% a day', 0.06, -0.002, 0], ['plain, 4% a day', 0.04, -0.001, 0], ['good and bad spells', 0.05, -0.001, 0.008]]) for (const up of [20, 30, 50]) {
  let runs = 0, more = 0, less = 0, cases = 0;
  for (let k = 0; k < 2000; k++) {
    let p = 1, m = 0; const bars = Array.from({ length: 1300 }, (_, i) => { if (i % 45 === 0) m = swing * nrm(); p *= Math.exp(drift + m + vol * nrm()); return { time: 1.68e9 + i * 86400, close: p }; });
    const r = bcFind(bars, up), v = bcSay(r, 'X').tone; if (v === 'few') continue; runs++; cases += r.n; if (v === 'lose') more++; if (v === 'win') less++;
  }
  console.log(`${name}, bounce ${up}%: ${runs} histories with enough bounces (${(cases / runs).toFixed(1)} each); called "falls back more" ${(more / runs * 100).toFixed(1)}%, "keeps going more" ${(less / runs * 100).toFixed(1)}%`);
}
