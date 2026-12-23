// Can "Test these levels" (js/05e) be trusted?   node research/level-check.js [histories, default 150] [candles, default 3000] [seed]
// 1. Random prices, where no level can work: how often does it claim one did? Should be about 1 in 100 a side.
// 2. Prices built to bounce at the levels: does it notice?   3. The core tokens' real history.
const D = require('../js/05c-chart-draw.js'); Object.assign(globalThis, { cdSwings: D.cdSwings, cdZones: D.cdZones, cdMed: D.cdMed });
const { ltRun, ltSay } = require('../js/05e-level-test.js');
const N = +process.argv[2] || 150, W = +process.argv[3] || 3000; let a = +process.argv[4] || 7000001;
const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const n = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
// bounce > 0: each time the price reaches a support this app would draw, it is pushed up over the next 20 candles, by
// bounce times the usual 20-candle move. That is a support that really works, so the test ought to notice.
function make(bounce, drift = 0) {
  let p = 1, push = 0, left = 0; const out = [], usual = 0.008 * Math.sqrt(6 * 20);
  for (let i = 0; i < W; i++) {
    const o = p; let h = p, l = p;
    for (let j = 0; j < 6; j++) { p *= Math.exp(n() * 0.008 + drift + (left > 0 ? push / 120 : 0)); h = Math.max(h, p); l = Math.min(l, p); }
    out.push({ time: i * 3600, open: o, high: h, low: l, close: p, volume: 1 }); left--;
    if (bounce && i > 140) {
      const past = out.slice(i - 140, i), Z = D.cdZones(past, D.cdSwings(past), past[139].close), S = Z.support[0];
      if (S && l <= S.hi && left <= 0) { push = bounce * usual; left = 20; }   // support only: if both sides worked, each bounce would run straight into the other
    }
  }
  return out;
}
for (const [name, bounce, drift] of [['random', 0, 0], ['random, rising', 0, 0.0004], ['weak bounce', 0.25, 0], ['clear bounce', 0.5, 0], ['strong bounce', 1, 0]]) {
  const c = { s: [0, 0, 0, 0], r: [0, 0, 0, 0], touch: 0 }, t = Date.now();
  for (let k = 0; k < N; k++) { const R = ltRun(make(bounce, drift)); for (const [q, z] of [['s', R.support], ['r', R.resistance]]) c[q][z.verdict == null ? 3 : z.verdict + 1]++; c.touch += R.support.n + R.resistance.n; }
  const pc = (v) => (v / N * 100).toFixed(1) + '%';
  console.log(`${name}: support worked ${pc(c.s[2])}, opposite ${pc(c.s[0])}, too few ${pc(c.s[3])} | resistance worked ${pc(c.r[2])}, opposite ${pc(c.r[0])}, too few ${pc(c.r[3])} | ${(c.touch / N / 2).toFixed(0)} touches a side, ${((Date.now() - t) / N).toFixed(0)} ms each`);
}
if (process.argv[5] === 'real') {
  const fs = require('node:fs'), { btUnpack } = require('../js/08c-bt-data.js'), idx = JSON.parse(fs.readFileSync('data/bt/index.json'));
  for (const s of Object.keys(idx.tokens)) for (const q of Object.keys(idx.tokens[s].units)) for (const tf of ['1h', '4h']) {
    const u = idx.tokens[s].units[q][tf]; if (!u) continue;
    const raw = fs.readFileSync('data/bt/' + u.file), b = btUnpack(JSON.parse(raw[0] === 31 ? require('node:zlib').gunzipSync(raw) : raw)), R = ltRun(b); if (!R) continue;
    console.log(s, q, tf, R.candles, 'any', (R.any * 100).toFixed(0) + '%', ...['support', 'resistance'].map((k) => `| ${k} ${R[k].n} up ${(R[k].up * 100).toFixed(0)}% z ${R[k].z.toFixed(1)} ${ltSay(k, R[k], R.any)[0]}`));
  }
}
