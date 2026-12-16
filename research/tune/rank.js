// Ranks the combinations from combos.js: one setting for every chart, scored by how many charts it makes money on
// and its typical (median) growth. Prints the top settings per timeframe, per family.
const fs = require("node:fs"), path = require("node:path");
const F = require("../lib/families.js");
const DIR = path.join(__dirname, "..", "results", "tune");
const lg = (r) => Math.log(Math.max(1e-6, 1 + r / 100));
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
function score(row, keys, only) {
  const idx = keys.map((k, i) => [k, i]).filter(([k]) => !only || only(k)).map(([, i]) => i);
  const per = idx.map((i) => row.per[i]);
  const pos = per.filter(([r, tr]) => r > 0 && tr >= 5).length;
  const beat = per.filter(([r, , , h]) => r > h).length;
  return { pos, n: per.length, med: Math.exp(med(per.map(([r]) => lg(r)))) - 1, worst: Math.min(...per.map(([r]) => r)), trades: med(per.map(([, t]) => t)), beat };
}
module.exports = { score };
if (require.main === module) {
  for (const tf of (process.env.TFS || "1D,4h,1h").split(",")) {
    const { keys, res } = JSON.parse(fs.readFileSync(path.join(DIR, `combos-${tf}.json`), "utf8"));
    console.log(`\n=== ${tf}: ${res.length} settings × ${keys.length} charts (${keys.join(" ")})`);
    for (const fam of ["TREND", "DIP", "MOM", "ENGINE"]) {
      const rows = res.filter((r) => r.cfg.fam === fam).map((r) => ({ r, s: score(r, keys) })).sort((a, b) => b.s.pos - a.s.pos || b.s.med - a.s.med);
      console.log(`  ${fam}: best of ${rows.length}`);
      for (const { r, s } of rows.slice(0, 5)) console.log(`    ${s.pos}/${s.n} charts profitable · median ${(s.med * 100).toFixed(0)}% · worst ${s.worst.toFixed(0)}% · ~${s.trades} trades · ${fam === "ENGINE" ? r.cfg.rule + " " + r.id.slice(0, 90) : F.describe(r.cfg)}`);
    }
  }
}
