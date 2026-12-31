// How often does "Buy weekly" (js/08m) call one way better when there is nothing to find? Hourly prices that wander at random, calm and wild
// months mixed, no costs. Weekly ends ahead on about 6 in 10 starts even then: falls are common and small, rises rare and big, and all at once
// gets more of the rises. So "better" needs t 3.5 for weekly (3 let 1 in 18 through). Run: node research/weekly-buy.js [runs]
Object.assign(globalThis, require('../js/08l-test-my-trade.js'));
const { wkbRun } = require('../js/08m-weekly-buy.js'), N = +process.argv[2] || 200;
let seed = 11; const u = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }, g = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(6.283185307 * u());
const walk = (H) => { let p = 1, v = 0; return Array.from({ length: H }, (_, i) => { v = 0.995 * v + 0.07 * g(); const s = 0.008 * Math.exp(v - 0.25), o = p; p *= Math.exp(s * g() - s * s / 2); return { time: 1.6e9 - 1.6e9 % 86400 + i * 3600, open: o, high: o, low: o, close: p }; }); };
for (const [years, days, every] of [[4, 91, 'w'], [4, 91, 'm'], [6, 91, 'w'], [8, 182, 'w']]) {
  const R = Array.from({ length: N }, () => wkbRun(walk(Math.round(years * 8766)), { days, every, amt: 1 })), pc = (f) => `${(R.filter(f).length / N * 100).toFixed(1)}%`;
  console.log(`${years} years, ${days} days, ${every}: spread out ahead on ${(R.reduce((a, r) => a + r.ahead / r.n, 0) / N * 100).toFixed(0)}% of starts. Called better: spread out ${pc((r) => r.tone === 'win')}, all at once ${pc((r) => r.tone === 'lose')}`);
}
