// Builds the Strategy Lab report from research/results/<usd|pls>/*.json:
//   research/RESULTS.md          plain summary
//   research/report.html         the page with charts (self-contained)
//   research/results/best.json   per token: the strategies that passed every check
// Run: node research/report.js
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.join(__dirname, "results");
const NAME = { PLS: "PLS", PLSX: "PLSX", HEX: "HEX", INC: "INC", EHEX: "eHEX", PRVX: "PRVX" };
const ORDER = ["PLS", "PLSX", "HEX", "INC", "EHEX", "PRVX"];
const TFS = ["15m", "1h", "4h", "1D"];
const LUCK = 0.975;

function loadUnit(unit) {
  const dir = path.join(ROOT, unit);
  if (!fs.existsSync(dir)) return null;
  const jobs = fs.readdirSync(dir).filter((f) => /^[A-Z]+_(15m|1h|4h|1D)\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))).filter((j) => !j.skipped && j.full);
  if (!jobs.length) return null;
  const rows = [];
  for (const j of jobs) {
    const base = { sym: j.sym, tf: j.tf, unit };
    // A. learn on the past, judged on the next stretch it never saw (walk-forward)
    const wfHold = j.hold.ret * 100;
    for (const [k, r] of Object.entries(j.rules)) rows.push({ ...base, test: "wf", kind: "rule", key: k, name: r.name, ret: r.oos.ret, harsh: r.harsh, hold: wfHold, trades: r.oos.trades, win: r.oos.winRate, dd: r.oos.dd, pos: r.oos.posFolds, parts: r.oos.folds, beat: r.luck.beat, curve: r.curve.map((x) => x - 100) });
    for (const [k, s] of Object.entries(j.simple)) rows.push({ ...base, test: "wf", kind: "simple", key: k, name: s.name, ret: s.ret * 100, harsh: s.harsh * 100, hold: wfHold, trades: s.trades, win: s.winRate * 100, dd: s.dd * 100, pos: s.posFolds, parts: s.folds, beat: s.luck.beat, curve: s.curve.map((x) => (x - 1) * 100) });
    if (j.ai) rows.push({ ...base, test: "wf", kind: "ai", key: "AI", name: "App AI learner (its own 40/60 split)", ret: j.ai.oos.ret, hold: wfHold, trades: j.ai.oos.trades, win: j.ai.oos.winRate, dd: j.ai.oos.dd, pos: j.ai.oos.posFolds, parts: j.ai.oos.folds, beat: null, verdict: j.ai.verdict, curve: j.ai.curve.map((x) => x - 100) });
    // B. full history, standard settings, nothing learned
    const fHold = j.full.hold.ret * 100;
    for (const [k, r] of Object.entries(j.full.rules)) rows.push({ ...base, test: "full", kind: "rule", key: k, name: r.name, ret: r.ret, harsh: r.harsh, hold: fHold, trades: r.trades, win: r.winRate, dd: r.dd, pos: r.quarters.filter((x) => x > 0).length, parts: 4, beat: r.luck.beat, curve: r.curve.map((x) => (x / 10000 - 1) * 100) });
    for (const [k, s] of Object.entries(j.full.simple)) rows.push({ ...base, test: "full", kind: "simple", key: k, name: s.name, ret: s.ret * 100, harsh: s.harsh * 100, hold: fHold, trades: s.trades, win: s.winRate * 100, dd: s.dd * 100, pos: s.quarters.filter((x) => x > 0).length, parts: 4, beat: s.luck.beat, curve: s.curve.map((x) => (x - 1) * 100) });
  }
  // "works" needs ALL of: profit, beat random entries 97.5%+ of the time, profit in at least 3/4 of the parts (5 of 6 unseen stretches, or 3 of 4 quarters of full history), 20+ trades,
  // and still a profit with 1% slippage instead of 0.3%
  for (const r of rows) {
    if (r.kind === "ai") r.v = r.verdict === "ROBUST" ? "works" : r.ret > 0 ? "maybe" : "fails";
    else if (r.trades < 10) r.v = "too-few";
    else if (r.ret > 0 && r.beat >= LUCK && r.pos >= Math.ceil(r.parts * 0.75) && r.trades >= 20 && r.harsh > 0) r.v = "works";
    else if (r.ret > 0 && r.beat >= 0.9) r.v = "maybe";
    else r.v = "fails";
  }
  return { unit, jobs, rows };
}
const units = ["usd", "pls"].map(loadUnit).filter(Boolean);
if (!units.length) { console.log("no results yet: run research/strategy-lab.js"); process.exit(1); }

const pct = (x, d = 0) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(d)}%`;
const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const UNITNAME = { usd: "US dollars", pls: "PLS" };
const TESTNAME = { wf: "learned on the first 15%, traded on the other 85% (6 unseen stretches)", full: "whole chart, standard settings (from candle 30)" };
const ran = new Date().toISOString().slice(0, 10);

// ---------- best.json ----------
const strip = (r) => ({ test: r.test, unit: r.unit, tf: r.tf, key: r.key, name: r.name, ret: +r.ret.toFixed(1), harshSlippage: +r.harsh.toFixed(1), hold: +r.hold.toFixed(1), trades: r.trades, beatRandom: r.beat == null ? null : +r.beat.toFixed(3), win: +r.win.toFixed(1), worstDrop: +r.dd.toFixed(1), profitableParts: `${r.pos}/${r.parts}` });
const best = {};
for (const U of units) for (const r of U.rows.filter((x) => x.v === "works" && x.kind !== "ai")) (best[r.sym] = best[r.sym] || []).push(strip(r));
fs.writeFileSync(path.join(ROOT, "best.json"), JSON.stringify(best, null, 1));

// ---------- RESULTS.md ----------
let md = `# Strategy Lab results (${ran})\n\n`;
const U0 = units[0];
const swapsAll = Object.fromEntries(U0.jobs.map((j) => [j.sym, j.swaps]));
const total = Object.values(swapsAll).reduce((a, b) => a + b, 0);
md += `Built from **every swap** in each token's main PulseX pool since it opened (${total.toLocaleString("en-GB")} swaps), `;
md += `checked by \`research/verify-data.js\` and \`research/test-lab.js\`. Prices are the pools' own exchange rates, in US dollars from 16 May 2023 `;
md += `(the first day PLS had a dollar price) and in PLS from the very first swap. Costs: PulseX 0.29% fee + 0.3% slippage on every buy and sell. `;
md += `Every result is compared with 200 versions that trade at random times (same exits, same number of trades).\n\n`;
md += `"Works" means ALL of: made money, beat random ${LUCK * 100}%+ of the time, made money in at least 3/4 of the parts (5 of 6 unseen stretches; 3 of 4 quarters of the full history), 20+ trades, and still made money with 1% slippage instead of 0.3%.\n\n`;
for (const U of units) {
  for (const test of ["wf", "full"]) {
    const R = U.rows.filter((r) => r.test === test && r.kind !== "ai");
    const w = R.filter((r) => r.v === "works");
    md += `## ${UNITNAME[U.unit]} · ${TESTNAME[test]}\n\n`;
    md += `${R.length} tests, **${w.length} passed every check**, ${R.filter((r) => r.v === "maybe").length} promising. By chance alone about ${Math.round(R.length * (1 - LUCK))} would pass the luck check.\n\n`;
    if (w.length) { md += `| Token | TF | Strategy | Result | With 1% slippage | Holding | Trades | Beat random | Profitable parts | Worst drop |\n|---|---|---|---|---|---|---|---|---|---|\n`; for (const r of w.sort((a, b) => b.ret - a.ret)) md += `| ${NAME[r.sym]} | ${r.tf} | ${r.name} | ${pct(r.ret, 1)} | ${pct(r.harsh, 1)} | ${pct(r.hold)} | ${r.trades} | ${(r.beat * 100).toFixed(1)}% | ${r.pos}/${r.parts} | ${r.dd.toFixed(0)}% |\n`; md += "\n"; }
  }
}
md += `## Every result\n\n| Unit | Test | Token | TF | Strategy | Result | With 1% slippage | Holding | Trades | Beat random | Profitable parts | Verdict |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
for (const U of units) for (const r of U.rows.slice().sort((a, b) => a.test.localeCompare(b.test) || ORDER.indexOf(a.sym) - ORDER.indexOf(b.sym) || TFS.indexOf(a.tf) - TFS.indexOf(b.tf) || b.ret - a.ret))
  md += `| ${U.unit.toUpperCase()} | ${r.test === "wf" ? "unseen" : "full"} | ${NAME[r.sym]} | ${r.tf} | ${r.name} | ${pct(r.ret, 1)} | ${r.harsh == null ? "" : pct(r.harsh, 1)} | ${pct(r.hold)} | ${r.trades} | ${r.beat == null ? r.verdict : (r.beat * 100).toFixed(0) + "%"} | ${r.pos}/${r.parts} | ${r.v} |\n`;
fs.writeFileSync(path.join(__dirname, "RESULTS.md"), md);

// ---------- report.html ----------
const page = { ran, luck: LUCK, total, units: units.map((U) => {
  const syms = ORDER.filter((s) => U.jobs.some((j) => j.sym === s));
  return { unit: U.unit, tokens: syms.map((s) => {
    const jd = U.jobs.find((j) => j.sym === s && j.tf === "1D") || U.jobs.find((j) => j.sym === s && j.tf === "4h");
    const mine = U.rows.filter((r) => r.sym === s);
    const curves = {};
    for (const test of ["wf", "full"]) for (const tf of TFS) {
      const j = U.jobs.find((x) => x.sym === s && x.tf === tf); if (!j) continue;
      const rank = (r) => ["works", "maybe", "fails"].indexOf(r.v);
      const top = mine.filter((r) => r.test === test && r.tf === tf && r.trades >= 10 && r.v !== "too-few").sort((a, b) => rank(a) - rank(b) || b.ret - a.ret)[0];
      const hold = test === "wf" ? j.hold.curve : j.full.hold.curve;
      curves[`${test}|${tf}`] = { hold: hold.map((x) => +((x - 1) * 100).toFixed(2)), best: top ? { name: top.name, v: top.v, c: top.curve.map((x) => +x.toFixed(2)) } : null, from: test === "wf" ? j.oosFrom : j.full.from, to: j.to };
    }
    return { sym: NAME[s], swaps: jd.swaps, from: jd.from, to: jd.to, price: { t: jd.times, c: jd.closes, oosFrom: jd.oosFrom },
      rows: mine.map((r) => ({ test: r.test, tf: r.tf, kind: r.kind, name: r.name, ret: +r.ret.toFixed(1), harsh: r.harsh == null ? null : +r.harsh.toFixed(1), hold: +r.hold.toFixed(1), trades: r.trades, dd: +r.dd.toFixed(0), pos: r.pos, parts: r.parts, beat: r.beat == null ? null : +(r.beat * 100).toFixed(1), v: r.v })), curves };
  }) };
}) };
const tpl = fs.readFileSync(path.join(__dirname, "lib", "report-template.html"), "utf8");
fs.writeFileSync(path.join(__dirname, "report.html"), tpl.replace("/*DATA*/null", JSON.stringify(page).replace(/</g, "\\u003c")));
for (const U of units) for (const test of ["wf", "full"]) { const R = U.rows.filter((r) => r.test === test && r.kind !== "ai"); console.log(`${U.unit} ${test}: ${R.length} tests, ${R.filter((r) => r.v === "works").length} pass, ${R.filter((r) => r.v === "maybe").length} promising`); }
console.log("→ research/RESULTS.md, research/report.html, research/results/best.json");
