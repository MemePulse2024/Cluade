// Does position sizing help? Every Backtest Machine strategy × every sizing rule (fixed BEFORE this was run; see
// RP_SIZING in js/08b-backtest-machine.js) on the six core tokens, in dollars and in PLS, daily and 4h candles, full
// history and the last 25% (the part the Strategy Lab kept as its unseen "vault"), with real fees and slippage from
// the pools' reserves. Compared with going all in. Writes research/SIZING.md.
//   node research/sizing-check.js        (needs data/bt: node tools/bt-build-history.js)
const fs = require('node:fs'), path = require('node:path');
const D = require('../js/08c-bt-data.js'), M = require('../js/08b-backtest-machine.js');
const ROOT = path.join(__dirname, '..'), idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/bt/index.json')));
const rd = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/bt', f)));
const memo = new Map(), once = (k, fn) => (memo.has(k) ? memo.get(k) : (memo.set(k, fn()), memo.get(k)));
const bars = (sym, unit, tf) => once(`${sym}|${unit}|${tf}`, () => D.btUnpack(rd(idx.tokens[sym].units[unit][tf].file)));
const res = (sym) => once('r' + sym, () => rd(idx.tokens[sym].reserves.file));
const STRATS = ['shield', 'ema', 'rsi', 'supertrend'];
const MODES = [['fixed', { mode: 'fixed', pct: 50 }], ['trend', { mode: 'trend' }], ['trend+adj', { mode: 'trend', adjust: true }], ['vol', { mode: 'vol' }], ['vol+adj', { mode: 'vol', adjust: true }], ['pls', { mode: 'pls' }], ['pls+adj', { mode: 'pls', adjust: true }]];
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
const out = {};   // window -> mode -> [{dRet, dDd, ratioAll, ratioSized}]
for (const win of ['full', 'last25']) for (const tf of ['1D', '4h']) for (const sym of Object.keys(D.BT_TOKENS)) for (const unit of sym === 'PLS' ? ['usd'] : ['usd', 'pls']) {
  const b = bars(sym, unit, tf), n = b.length, tfSec = D.BT_TF[tf];
  const plsUsd = bars('PLS', 'usd', tf), byT = new Map(plsUsd.map((x) => [x.time, x.close])); let last = null;
  const plsClose = b.map((x) => { const v = byT.get(x.time); if (v > 0) last = v; return last; });
  const startIdx = win === 'full' ? 210 : Math.max(210, 30 + Math.floor((n - 30) * 0.75));
  if (n - startIdx < 60) continue;
  const market = { ...M.rpRoute(D.BT_TOKENS[sym].quote, unit), res: res(sym), plsRes: res('PLS') };
  const startBal = unit === 'usd' ? 1000 : 1e8;
  for (const strat of STRATS) {
    const run = (sizing) => M.rpStats(M.rpRunAll(M.rpNew(b, { strat, unit, startBal, market, startIdx, tfSec, plsClose, usdPerUnit: unit === 'pls' ? plsClose : null, sizing })));
    const base = run({ mode: 'all' });
    for (const [name, sz] of MODES) {
      const st = run(sz), k = `${win}`;
      // the fair yardstick: the same trades with a FIXED size equal to this rule's average size while in a trade
      const same = sz.mode === 'fixed' || st.avgShareIn == null ? base : run({ mode: 'fixed', pct: st.avgShareIn });
      ((out[k] = out[k] || {})[name] = out[k][name] || []).push({ dRet: st.ret - base.ret, dDd: st.maxDd - base.maxDd, betterRet: st.ret > base.ret, betterDd: st.maxDd > base.maxDd, avg: st.avgShareIn,
        vsSame: sz.mode === 'fixed' ? null : st.ret - same.ret, beatSame: st.ret > same.ret, ddVsSame: st.maxDd - same.maxDd, smallerDdSame: st.maxDd > same.maxDd });
    }
  }
}
const f1 = (x) => (x >= 0 ? '+' : '') + x.toFixed(1);
let md = `# Does position sizing help? (Backtest Machine, ${new Date().toISOString().slice(0, 10)})\n\nEvery strategy (Trend Shield 50, EMA 9/21, RSI 30/70, Supertrend 10×3) × every sizing rule, on PLS, PLSX, HEX, INC, eHEX and PRVX, in dollars and in PLS, daily and 4h candles, real PulseX fees and slippage (trade size $1,000 / 100M PLS). The rules were fixed before this was run. Compared with going all in on the same trades.\n\n"Better return" / "smaller drop" = in how many of the runs the sized version did better than all-in. Points = percentage points.\n`;
for (const win of ['full', 'last25']) {
  md += `\n## ${win === 'full' ? 'Full history' : 'Last 25% of each chart (the Strategy Lab\'s unseen part)'}\n\n| Sizing | Runs | vs all in: median return change | better return | median worst-drop change | smaller drop | Avg. size while in | vs the same average size, fixed: median return change | better return | smaller drop |\n|---|---|---|---|---|---|---|---|---|---|\n`;
  for (const [name] of MODES) { const r = out[win][name]; md += `| ${name} | ${r.length} | ${f1(med(r.map((x) => x.dRet)))} pts | ${r.filter((x) => x.betterRet).length}/${r.length} | ${f1(med(r.map((x) => x.dDd)))} pts | ${r.filter((x) => x.betterDd).length}/${r.length} | ${med(r.map((x) => x.avg)).toFixed(0)}% | ${name === 'fixed' ? '–' : f1(med(r.map((x) => x.vsSame))) + ' pts'} | ${name === 'fixed' ? '–' : r.filter((x) => x.beatSame).length + '/' + r.length} | ${name === 'fixed' ? '–' : r.filter((x) => x.smallerDdSame).length + '/' + r.length} |\n`; }
}
md += `\n**How to read it.** These strategies lost money over most of this history (a falling market), so putting LESS in "improves" them just by losing less: that is not skill. The fair test is the last three columns: does the rule beat simply putting the same average amount in every trade? A rule that can't beat that is only a slower way of trading smaller.\n`;
fs.writeFileSync(path.join(__dirname, 'SIZING.md'), md);
console.log(md);
