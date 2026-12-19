// Real slippage in the Backtest Machine: x·y = k with PulseX's 0.29% fee, sized by the pool's reserves.
//   1. the formula gives exactly what real PulseX swaps got (test/fixtures/bt-real-swaps.json, tools/bt-slip-sample.js)
//   2. with the reserves the app actually uses (the last finished hour), the price impact is close to the real one
//   3. one-pool and two-pool trades worked out by hand
//   4. bigger trades lose more; the hold comparison pays the same costs
//   5. no peeking: reserves from later hours never change a trade
// Run: node test/bt-slippage.test.js
const assert = require('node:assert');
const { btSwapOut, btReservesAt, BT_FEE } = require('../js/08c-bt-data.js');
const M = require('../js/08b-backtest-machine.js');
const real = require('./fixtures/bt-real-swaps.json').swaps;

let pass = 0;
const check = (name, fn) => { fn(); pass++; console.log('  ✔', name); };
const near = (a, b, rel, msg) => assert.ok(Math.abs(a / b - 1) <= rel, `${msg}: ${a} vs ${b}`);

check(`formula = what ${real.length} real PulseX swaps got ($300 to $10,000, all six pools, buys and sells)`, () => {
  assert.ok(real.length >= 50 && new Set(real.map((s) => s.sym)).size === 6);
  for (const s of real) {
    const [ri, ro] = s.side === 'buy' ? [s.before.quo, s.before.tok] : [s.before.tok, s.before.quo];
    near(btSwapOut(s.amountIn, ri, ro), s.amountOut, 1e-8, `${s.sym} ${s.tx}`);
  }
});

check('with the last finished hour\'s reserves (what the app knows), price impact is within 0.5 points of the real one', () => {
  const errs = [];
  for (const s of real) {
    const [ri, ro] = s.side === 'buy' ? [s.before.quo, s.before.tok] : [s.before.tok, s.before.quo];
    const realImpact = (1 - s.amountOut / (s.amountIn * (1 - BT_FEE) * ro / ri)) * 100;
    const [hi, ho] = s.side === 'buy' ? [s.hour.quo, s.hour.tok] : [s.hour.tok, s.hour.quo];
    const estImpact = (1 - btSwapOut(s.amountIn, hi, ho) / (s.amountIn * (1 - BT_FEE) * ho / hi)) * 100;
    errs.push(Math.abs(estImpact - realImpact));
  }
  errs.sort((a, b) => a - b);
  assert.ok(errs[errs.length - 1] < 0.5, `worst ${errs[errs.length - 1]}`);
  assert.ok(errs[Math.floor(errs.length / 2)] < 0.02, `median ${errs[Math.floor(errs.length / 2)]}`);
});

// candles every hour from T0; reserves known from the hour before T0
const T0 = 1_700_000_000 - (1_700_000_000 % 3600);
const mkBars = (prices) => prices.map((p, i) => ({ time: T0 + i * 3600, open: p, high: p, low: p, close: p }));
const flatRes = (tok, quo, n = 50) => ({ t0: T0 - 3600, n, tok: Array(n).fill(tok), quo: Array(n).fill(quo) });

check('one pool, by hand: 1,000,000 PLS into a pool of 100,000,000 PLS / 1,000,000 HEX', () => {
  const bars = mkBars([100, 100, 100, 110, 110, 110]);
  const s = M.rpNew(bars, { strat: 'manual', unit: 'pls', startBal: 1e6, startIdx: 1, market: { ...M.rpRoute('pls', 'pls'), res: flatRes(1e6, 1e8), plsRes: null } });
  M.rpOrder(s, 'buy'); M.rpStep(s); M.rpStep(s);
  // in after fee: 997,100 PLS; k = 1e8 / (1e8 + 997,100) = 0.9901274...; HEX = 997,100 × k / 100 = 9,872.5607
  const k = 1e8 / (1e8 + 997100);
  near(s.pos.qty, 997100 * k / 100, 1e-12, 'HEX bought');
  near(s.pos.qty, 9872.5607, 1e-8, 'HEX bought, by hand');
  near(s.pos.feeIn, 2900, 1e-12, 'fee');
  near(s.pos.slipIn, 997100 * (1 - k), 1e-12, 'slippage');
  near(s.pos.impactIn, (1 - k) * 100, 1e-12, 'impact');
  near(s.pos.feeIn + s.pos.slipIn + s.pos.qty * 100, 1e6, 1e-12, 'fee + slippage + what you got = what you spent');
  // same reserves when selling at 110: price impact on 9,872.56 HEX into 1,000,000 HEX
  M.rpOrder(s, 'sell'); M.rpStep(s);
  const k2 = 1e6 / (1e6 + s.trades[0].qty * (1 - BT_FEE));
  near(s.trades[0].got, s.trades[0].qty * 110 * (1 - BT_FEE) * k2, 1e-12, 'PLS back');
});

check('two pools, by hand: $1,000 -> PLS -> HEX (dollar mode, HEX quoted in PLS)', () => {
  const bars = mkBars([0.004, 0.004, 0.004, 0.004]);   // HEX at $0.004
  const plsRes = flatRes(2e9, 1e5);                     // PLS pool: 2,000,000,000 PLS / 100,000 DAI (PLS = $0.00005)
  const res = flatRes(5e6, 4e8);                        // HEX pool: 5,000,000 HEX / 400,000,000 PLS (HEX = 80 PLS)
  const s = M.rpNew(bars, { strat: 'manual', unit: 'usd', startBal: 1000, startIdx: 1, market: { ...M.rpRoute('pls', 'usd'), res, plsRes } });
  M.rpOrder(s, 'buy'); M.rpStep(s); M.rpStep(s);
  const f = 1 - BT_FEE, k1 = 1e5 / (1e5 + 1000 * f), plsIn = 1000 * f * k1 * 2e9 / 1e5, k2 = 4e8 / (4e8 + plsIn * f);
  near(s.pos.qty, 1000 * f * k1 * f * k2 / 0.004, 1e-12, 'HEX bought');
  near(s.pos.feeIn, 1000 * (1 - f * f), 1e-12, 'two fees');
  near(s.pos.feeIn + s.pos.slipIn + s.pos.qty * 0.004, 1000, 1e-12, 'everything adds up');
  assert.strictEqual(M.rpSwap(s, 'buy', 1000, bars[1].time).hops, 2);
});

check('routes: one pool when the pool is quoted in your currency, two otherwise', () => {
  assert.deepStrictEqual(M.rpRoute('pls', 'pls').buy, [{ pool: 'own', in: 'quo' }]);
  assert.deepStrictEqual(M.rpRoute('usd', 'usd').sell, [{ pool: 'own', in: 'tok' }]);
  assert.deepStrictEqual(M.rpRoute('pls', 'usd').buy, [{ pool: 'pls', in: 'quo' }, { pool: 'own', in: 'quo' }]);   // DAI -> PLS, PLS -> token
  assert.deepStrictEqual(M.rpRoute('usd', 'pls').buy, [{ pool: 'pls', in: 'tok' }, { pool: 'own', in: 'quo' }]);   // PLS -> DAI, $ -> token
  assert.deepStrictEqual(M.rpRoute('usd', 'pls').sell, [{ pool: 'own', in: 'tok' }, { pool: 'pls', in: 'quo' }]);
});

check('bigger trades lose more to slippage; a tiny trade pays about the fee only; holding pays the same costs', () => {
  const bars = mkBars(Array(10).fill(100));
  const mk = (bal) => M.rpNew(bars, { strat: 'manual', unit: 'pls', startBal: bal, startIdx: 1, market: { ...M.rpRoute('pls', 'pls'), res: flatRes(1e6, 1e8), plsRes: null } });
  const imp = [1e3, 1e5, 1e6, 1e7].map((bal) => M.rpSwap(mk(bal), 'buy', bal, bars[1].time).impact);
  for (let j = 1; j < imp.length; j++) assert.ok(imp[j] > imp[j - 1]);
  assert.ok(imp[0] < 0.002);
  const s = mk(1e7);
  M.rpOrder(s, 'buy'); M.rpStep(s); M.rpStep(s);
  const point = s.equity.at(-1);
  near(point.v, M.rpStats(s).value, 1e-12, 'chart matches sale proceeds in a thin pool');
  near(point.v, M.rpHoldValue(s, point.i), 1e-12, 'identical purchase matches holding');
  near(point.mark, s.pos.qty * 100, 1e-12, 'drawdown keeps its historical price basis');
  assert.ok(point.v < point.mark * (1 - BT_FEE));
  M.rpOrder(s, 'sell'); M.rpStep(s);
  near(s.equity.at(-1).v, s.cash, 1e-12, 'no second fee on cash');
  near(M.rpStats(s).bhValue, M.rpHoldValue(s, s.start), 1e-12, 'hold value');
  const q = M.rpSwap(s, 'buy', 1e7, bars[1].time), qty = 1e7 * q.m / 100, back = M.rpSwap(s, 'sell', qty, bars[1].time);
  near(M.rpHoldValue(s, s.start), qty * 100 * back.m, 1e-12, 'holding = buy and sell with the same costs');
  assert.ok(M.rpStats(s).bh < -15, 'a 10% of the pool round trip loses a lot');
});

check('no peeking: a trade uses the last hour that had FINISHED; later reserves (even the hour in progress) never change it', () => {
  const bars = mkBars([100, 100, 100, 100, 100]);
  const run = (res) => { const s = M.rpNew(bars, { strat: 'manual', unit: 'pls', startBal: 1e6, startIdx: 1, market: { ...M.rpRoute('pls', 'pls'), res, plsRes: null } }); M.rpOrder(s, 'buy'); M.rpStep(s); M.rpStep(s); return s.pos; };
  const base = flatRes(1e6, 1e8), a = run(base);
  // the buy fills at bars[2].time = T0 + 7200; the last finished hour is the one ending exactly then (index 2)
  assert.deepStrictEqual(btReservesAt(base, bars[2].time), { tok: 1e6, quo: 1e8 });
  const later = JSON.parse(JSON.stringify(base)); for (let j = 3; j < later.n; j++) { later.tok[j] = 1; later.quo[j] = 1e20; }
  const b = run(later);
  assert.strictEqual(a.qty, b.qty);
  const used = JSON.parse(JSON.stringify(base)); used.quo[2] = 5e7;                                   // the hour it used: does change it
  assert.notStrictEqual(run(used).qty, a.qty);
});

console.log(`bt-slippage: all ${pass} checks passed`);
