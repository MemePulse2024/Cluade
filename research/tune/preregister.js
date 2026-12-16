// Writes down EXACTLY what will be judged in the vault, before the vault is opened, from the development part only
// (research/results/tune/refine-<tf>.json). Committed to git before vault.js runs, so nothing can be adjusted after
// seeing the vault's answer.
//   node research/tune/preregister.js   -> research/results/tune/preregistered.json
const fs = require("node:fs"), path = require("node:path");
const F = require("../lib/families.js");
const DIR = path.join(__dirname, "..", "results", "tune");
const lg = (r) => Math.log(Math.max(1e-6, 1 + r / 100));
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const W = 8;   // the whole development part
const out = { made: new Date().toISOString(), note: "Chosen on the first 75% of every chart only. Judged once on the last 25% (the vault).", candidates: [] };
for (const tf of ["4h", "1D"]) {
  const { keys, rows } = JSON.parse(fs.readFileSync(path.join(DIR, `refine-${tf}.json`), "utf8"));
  const sc = (r) => { const per = r.r.map((x) => x[W]); return { pos: per.filter(([v, t]) => v > 0 && t >= 2).length, med: med(per.map(([v]) => lg(v))) }; };
  const scored = rows.map((r) => ({ r, s: sc(r) })).sort((a, b) => b.s.pos - a.s.pos || b.s.med - a.s.med);
  let pool = scored.filter((x) => x.s.pos >= Math.ceil(0.8 * keys.length)).map((x) => x.r); if (pool.length < 20) pool = scored.slice(0, 50).map((x) => x.r);
  out.candidates.push({ name: `SPLIT-ALL-${tf}`, tf, kind: "split", what: `money split evenly across all ${rows.length} slow trend settings with the PLS filter, ${tf} candles (no picking)`, cfgs: rows.map((r) => r.cfg) });
  out.candidates.push({ name: `SPLIT-GOOD-${tf}`, tf, kind: "split", what: `money split evenly across the ${pool.length} settings profitable on 80%+ of charts in development, ${tf}`, cfgs: pool.map((r) => r.cfg) });
  out.candidates.push({ name: `ONE-${tf}`, tf, kind: "one", what: `${F.describe(scored[0].r.cfg)} (${tf}): profitable on ${scored[0].s.pos}/${keys.length} charts in development`, cfgs: [scored[0].r.cfg] });
  out.candidates.push({ name: `PER-TOKEN-${tf}`, tf, kind: "per", what: `per chart, the best of those ${pool.length} on that chart's development part, ${tf}`,
    perChart: Object.fromEntries(keys.map((k, i) => { let b = pool[0]; for (const r of pool) if (r.r[i][W][0] > b.r[i][W][0]) b = r; return [k, b.cfg]; })) });
}
fs.writeFileSync(path.join(DIR, "preregistered.json"), JSON.stringify(out, null, 1));
for (const c of out.candidates) console.log(`${c.name}: ${c.what}`);
