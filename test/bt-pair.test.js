// HEX ⇄ eHEX switching in the Backtest Machine (PUL-2) gives Strategy Lab 2's results and never peeks.
//   1. with the Lab's flat cost: the same walk-forward result and the same switches as research/lab2 (evaluate)
//   2. with real slippage through both pools: the same HEX-equivalent as research/lab2/pair-real.js at 1M to 1B PLS
//   3. no peeking: changing later candles (of either token) never changes an earlier switch
//   4. the chart token can be eHEX: the same switches, mirrored
// Needs the research data (research/data/swaps5m) and data/bt; run: node test/bt-pair.test.js
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../js/08b-backtest-machine.js');

let pass = 0;
const check = (name, fn) => { fn(); pass++; console.log('  ✔', name); };
const ROOT = path.join(__dirname, '..');
const haveData = fs.existsSync(path.join(ROOT, 'research', 'data', 'swaps5m', 'EHEX.jsonl')) && fs.existsSync(path.join(ROOT, 'data', 'bt', 'index.json'));
if (haveData) {
  const C = require('../research/lib/candles.js'), L = require('../research/lab2/lab2.js'); L.init();
  const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/bt/index.json'))), res = (s) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/bt', idx.tokens[s].reserves.file)));
  const H = C.candles('HEX', '1D', 'pls'), E = C.candles('EHEX', '1D', 'pls'), RH = res('HEX'), RE = res('EHEX');
  const run = (bars, alt, mainSym, cfg = {}) => M.rpRunAll(M.rpNew(bars, { strat: 'pair', unit: 'pls', startBal: 1, cost: 0.0059, ext: { mainSym, alt: { sym: mainSym === 'HEX' ? 'EHEX' : 'HEX', bars: alt } }, ...cfg }));
  const swaps = (s) => s.events.map((e) => `${s.b.t[e.i]}|${e.side}|${e.sym}`);

  check('flat cost: the same walk-forward result, start day and switches as Strategy Lab 2', () => {
    const PL = L.PLSD, ch = L.FAM.PAIR.charts(PL)[0], lab = L.evaluate(PL, 'PAIR', ch, L.COST);
    const s = run(H, E, 'HEX'), last = s.bars.length - 1, px = s.pos.alt ? s.ind.A.c[last] : s.b.c[last];
    const ret = s.cash + s.pos.qty * px * (1 - 0.0059) - 1;
    assert.strictEqual(s.b.t[s.start], lab.from, 'first day');
    assert.strictEqual(s.events.length, lab.trades, 'number of swaps');
    // the Lab charges cost × turnover (1 − 2c for a switch), the machine two swaps ((1 − c)²): a hair apart per switch
    assert.ok(Math.abs(ret - lab.wf) < 0.002 * (1 + lab.wf), `${ret} vs ${lab.wf}`);
  });

  check('real slippage: the same HEX-equivalent as research/lab2/pair-real.js (1M, 10M, 100M, 1B PLS)', () => {
    const want = { 1e6: 4.944, 1e7: 4.214, 1e8: 1.704, 1e9: 0.246 };   // research/lab2/SUMMARY.md
    for (const [size, x] of Object.entries(want)) {
      const s = M.rpRunAll(M.rpNew(H, { strat: 'pair', unit: 'pls', startBal: +size, market: { ...M.rpRoute('pls', 'pls'), res: RH, altRes: RE }, ext: { mainSym: 'HEX', alt: { sym: 'EHEX', bars: E } } }));
      const st = M.rpStats(s), r = st.value / s.b.c[s.bars.length - 1] / s.hold.qty;
      assert.ok(Math.abs(r / x - 1) < 0.03, `${size}: ×${r.toFixed(3)} vs ×${x}`);
    }
  });

  check('no peeking: changing later candles of either token never changes an earlier switch', () => {
    const base = run(H, E, 'HEX'), ev = swaps(base);
    for (const cut of [400, 700, 1000]) {
      const tCut = H[cut].time, bend = (b, k) => b.map((x) => (x.time > tCut ? { ...x, open: x.open * k, high: x.high * k * 1.1, low: x.low * k * 0.9, close: x.close * k } : x));
      for (const [h, e] of [[bend(H, 3), E], [H, bend(E, 0.3)], [bend(H, 0.5), bend(E, 2)]]) {
        const got = swaps(run(h, e, 'HEX')).filter((k) => +k.split('|')[0] <= tCut);
        assert.deepStrictEqual(got, ev.filter((k) => +k.split('|')[0] <= tCut), `cut at ${cut}`);
      }
    }
  });

  check('chart token eHEX: the same switches, mirrored', () => {
    const a = run(H, E, 'HEX'), b = run(E, H, 'EHEX');
    assert.deepStrictEqual(swaps(b), swaps(a));
    assert.ok(b.trades.length === a.trades.length && b.trades.length > 10);
  });
} else console.log('  (research data not here: skipped)');
console.log(`bt-pair: all ${pass} checks passed`);
