// The Backtest result card: verdict, months, skill or luck, test links (js/08e-bt-insights.js).
const assert = require('node:assert/strict');
const D = require('../js/08c-bt-data.js'), M = require('../js/08b-backtest-machine.js');
Object.assign(globalThis, D, M, { btSymOf: (a) => Object.keys(D.BT_TOKENS).find((s) => D.BT_TOKENS[s].token === a) || null });
const { rpVerdict, rpMonths, rpMoreNumbers, rpLuck, rpLuckAll, rpShiftLuck, rpHoldUp, rpHoldVerdict, rpNearValues, rpNearPlan, rpNearRun, rpNearSum, rpTrust, rpTrustSay, rpTrustOf, rpCmpAnswer, rpCfgText, rpCfgParse } = require('../js/08e-bt-insights.js');
const st = (o) => ({ unit: 'pls', trades: 3, open: false, ret: 0, bh: 0, ...o });
assert.equal(rpVerdict(st({ ret: 5, bh: -10 }), 'HEX').tone, 'win');
assert.equal(rpVerdict(st({ ret: -5, bh: -10 }), 'HEX').tone, 'mixed');          // beat holding but lost PLS: not a win
assert.match(rpVerdict(st({ ret: -5, bh: -10 }), 'HEX').title, /lost PLS/);
assert.equal(rpVerdict(st({ ret: 5, bh: 10 }), 'HEX').tone, 'mixed');
assert.equal(rpVerdict(st({ ret: -20, bh: -10 }), 'HEX').tone, 'lose');
assert.equal(rpVerdict(st({ trades: 0 }), 'HEX').title, 'It never traded');
{ const v = rpVerdict(st({ ret: 36.7, bh: 36.7, trades: 0, open: true }), 'HEX'); assert.equal(v.title, 'Matched just holding HEX'); assert.equal(v.tone, 'mixed'); assert.match(v.text, /never sold/); }   // a tie, not a loss
// a wave: price goes up for 10 candles, down for 10
const px = (i) => 100 + 20 * Math.sin((i / 20) * 2 * Math.PI);
const bars = Array.from({ length: 700 }, (_, i) => ({ time: 1700006400 + i * 86400, open: px(i), close: px(i + 1), high: Math.max(px(i), px(i + 1)), low: Math.min(px(i), px(i + 1)), volume: 1 }));
const cfg = { startBal: 1000, unit: 'usd', strat: 'manual', startIdx: 60 };
function play(buyAt, sellAt) {   // buys and sells at fixed points of each wave
  const s = M.rpNew(bars, cfg);
  while (!s.done) { M.rpStep(s); if (s.done) break; const k = (s.i + 1) % 20; if (k === buyAt) M.rpOrder(s, 'buy'); if (k === sellAt) M.rpOrder(s, 'sell'); }
  return s;
}
const good = play(15, 5), bad = play(5, 15);                                      // bottom to top, and top to bottom
const g = rpLuck(good), w = rpLuck(bad);
assert(g.beat > 99, `perfect timing beats random (${g.beat})`); assert(w.beat < 1, `worst timing loses to random (${w.beat})`);
assert.deepEqual(rpLuck(good), g);                                                // the same answer every time
assert.equal(rpLuck(M.rpRunAll(M.rpNew(bars, cfg))), null);                       // no trades: nothing to compare
// the months multiply up to the whole result, for you and for holding
for (const s of [good, bad]) {
  const all = M.rpStats(s), mo = rpMonths(s), prod = (k) => (mo.reduce((a, m) => a * (1 + m[k] / 100), 1) - 1) * 100;
  assert(Math.abs(prod('you') - all.ret) < 1e-6 && Math.abs(prod('hold') - all.bh) < 1e-6);
  assert.equal(new Set(mo.map((m) => m.key)).size, mo.length);
}
const n = rpMoreNumbers(bad); assert.equal(n.streak, bad.trades.length); assert.equal(n.won, 0); assert.equal(n.withoutBest, null); assert(n.waitOpen);
const n2 = rpMoreNumbers(good); assert.equal(n2.streak, 0); assert.equal(n2.factor, null); assert(n2.withoutBest < M.rpStats(good).ret);
// does it hold up: separate equal stretches, each the same as testing that stretch on its own
{
  const ec = { startBal: 1000, unit: 'usd', strat: 'ema', params: { fast: 3, slow: 8 }, startIdx: 600 }, s = M.rpRunAll(M.rpNew(bars, ec)), H = rpHoldUp(s);
  assert.equal(H.n, 6); assert.equal(H.parts.length, 6);
  for (let k = 0; k < 6; k++) {
    const p = H.parts[k], a = bars.findIndex((x) => x.time === p.t0), z = bars.findIndex((x) => x.time === p.t1);
    if (k) assert.equal(p.t0, H.parts[k - 1].t1 + 86400);                          // no gap, no overlap
    const alone = M.rpStats(M.rpRunAll(M.rpNew(bars.slice(0, z + 1), { ...ec, startIdx: a })));   // later candles don't exist here
    assert(Math.abs(alone.ret - p.ret) < 1e-9 && Math.abs(alone.bh - p.bh) < 1e-9, `stretch ${k}`);
  }
  assert.equal(H.parts[5].t1, bars.at(-1).time);
  assert.equal(H.beat, H.parts.filter((p) => p.ret > p.bh + 1e-9).length); assert(H.coin > 0 && H.coin <= 100);
  assert.equal(rpHoldUp(M.rpRunAll(M.rpNew(bars.slice(0, 200), { ...ec, startIdx: 50 }))), null);   // too little history
  assert.equal(rpHoldUp(good), null);                                              // your own trades can't be run again
  const v = (beat, up) => rpHoldVerdict({ n: 6, beat, up, traded: 6 }, true).tone;
  assert.deepEqual([v(5, 4), v(5, 2), v(3, 6), v(2, 6), v(2, 2)], ['win', 'mixed', 'mixed', 'mixed', 'lose']);
}
// nearby settings: small nudges, yours included, all from the same candle
{
  assert.deepEqual(rpNearValues('n', 50, true), [40, 42, 45, 47, 50, 53, 55, 58, 60]); assert.deepEqual(rpNearValues('fast', 9), [7, 8, 9, 10, 11]);
  assert.deepEqual(rpNearValues('fast', 2), [2, 3, 4]); assert.deepEqual(rpNearValues('low', 30), [24, 27, 30, 33, 36]); assert.deepEqual(rpNearValues('regime', 0), [0]);
  const s = M.rpRunAll(M.rpNew(bars, { startBal: 1000, unit: 'usd', strat: 'ema', params: { fast: 3, slow: 8 }, startIdx: 100, stopPct: 5 })), plan = rpNearPlan(s), runs = plan.list.map((x) => rpNearRun(s, plan, x));
  assert.equal(plan.start, 100); assert.equal(runs.filter((r) => r.mine).length, 1); assert(runs.every((r) => r.params.fast < r.params.slow));
  assert(Math.abs(runs.find((r) => r.mine).ret - M.rpStats(s).ret) < 1e-9);           // your box is your result
  assert(runs.every((r) => Math.abs(r.bh - runs[0].bh) < 1e-9));                       // one yardstick for all
  assert.equal(rpNearPlan(M.rpNew(bars, { ...cfg, strat: 'supertrend' })), null); assert.equal(rpNearPlan(good), null);
  const f = (mine, near) => rpNearSum([{ mine: true, beat: mine, ret: 1, bh: 0, traded: true }, ...near.map((b) => ({ beat: b, ret: 0, bh: 0, traded: true }))]).tone;
  assert.equal(rpNearSum([{ mine: true, beat: true, ret: -5, bh: -9, traded: true }, { beat: true, ret: -4, bh: -9 }]).tone, 'mixed');   // beat holding but lost
  assert.deepEqual([f(true, [1, 1, 1, 1, 0]), f(true, [1, 1, 1, 0]), f(true, [1, 0, 0]), f(false, [1, 1, 0]), f(false, [0, 0, 1])], ['win', 'mixed', 'lose', 'mixed', 'lose']);
}
// the trust summary: never better than its weakest check, and never "good" on one check or a poor result
{
  const t = (...a) => rpTrust(...a).tone, W = 'win', X = 'mixed', L = 'lose';
  assert.equal(t(W, true, [W, W, W], W), W); assert.equal(t(W, true, [W, null, W], W), W); assert.equal(t(W, true, [W], W), X); assert.equal(t(W, true, [W, X, W], W), W);
  assert.equal(t(W, true, [W, W, X], X), X); assert.equal(t(W, true, [W, W, null], null), X);        // never without skill or luck passing
  assert.equal(t(W, true, [null, W, W], W, false), X); assert.equal(t(W, true, [null, L, W], W, false), L);   // or without separate periods
  assert.equal(t(W, true, [W, W, L], L), L); assert.equal(t(W, true, [L, W, W], W), L); assert.equal(t(L, true, [W, W, W], W), L); assert.equal(t(X, true, [W, W, W], W), X); assert.equal(t(W, true, [null]), X); assert.equal(t(W, false, [W, W]), X);
  assert.match(rpTrust(W, true, [W, L, null]).text, /^1 of 2 checks passed/); assert.match(rpTrust(W, true, [W]).text, /^1 of 1 check passed/);
}
// Compare's answer: only strategies that were checked count, and nothing passing is said plainly
{
  const c = (name, tone, title) => ({ name, trust: tone && { tone, title } }), no = c('A', 'lose', 'Probably not'), np = c('B', 'mixed', 'Not proven'), ok = c('C', 'win', 'Good signs so far');
  assert.equal(rpCmpAnswer([no, no, c('X')], 'HEX').title, 'None of the 2 strategies tested passed on HEX.'); assert.equal(rpCmpAnswer([no], 'HEX').tone, 'lose');
  assert.match(rpCmpAnswer([no, np, { ...np, name: 'D' }], 'HEX').text, /^Not proven either way: B and D\./); assert.equal(rpCmpAnswer([no, np], 'HEX').tone, 'mixed');
  assert.equal(rpCmpAnswer([no, ok, np], 'HEX').title, '1 of 3 shows good signs so far:'); assert.equal(rpCmpAnswer([ok, { ...ok, name: 'E' }], 'HEX').tone, 'win');
  assert.equal(rpCmpAnswer([c('X')], 'HEX').tone, 'mixed');
}
// luck for part-positions and two-token switching: the same holdings slid to other dates
{
  const slow = (i) => 100 * Math.exp(0.5 * Math.sin((i / 100) * 2 * Math.PI)), W = Array.from({ length: 1300 }, (_, i) => ({ time: 1700006400 + i * 86400, open: slow(i), close: slow(i + 1), high: Math.max(slow(i), slow(i + 1)), low: Math.min(slow(i), slow(i + 1)), volume: 1 }));
  const one = (b, x) => M.rpRunAll(M.rpNew(b, { startBal: 1000, unit: 'usd', startIdx: 900, tfSec: 86400, ...x })), tr = one(W, { strat: 'trend', params: { p: 20, regime: 0 } }), L = rpShiftLuck(tr);
  assert(L.shift && L.beat > 95 && L.n >= 8, `riding long waves is timing (${L.beat})`); assert.deepEqual(rpShiftLuck(tr), L); assert.equal(rpLuckAll(tr), rpLuckAll(tr));
  // the share it tracks is the one really held: with one setting and no stop, all in or all out, as in the account itself
  const w = M.rpNew(W, { ...tr.cfg, startIdx: 0 }); w.track = new Float64Array(W.length); M.rpRunAll(w); for (const q of w.equity) assert(Math.abs(q.sh - w.track[q.i]) < 1e-9);
  // two forms of one token whose gap swings: switching catches it; with no gap at all there is nothing to switch on
  const alt = (f) => W.map((x, i) => ({ ...x, open: x.open * f(i), close: x.close * f(i + 1), high: x.high * 2, low: x.low / 2 })), P = (f) => rpShiftLuck(one(W, { strat: 'pair', ext: { mainSym: 'HEX', alt: { sym: 'EHEX', bars: alt(f) } } }));
  const jump = (i) => { const h = Math.sin(i * 12.9898) * 43758.5453; return Math.exp(0.1 * (h - Math.floor(h) - 0.5)); };
  const G = P(jump); assert(G.beat > 95, `switching on a gap that closes is timing (${G.beat})`); assert.equal(P(() => 1), null);
  assert.equal(rpShiftLuck(one(W.slice(0, 300), { strat: 'trend', startIdx: 100, params: { p: 20, regime: 0 } })), null);   // too few trades
}
// links: a round trip, and nothing unexpected gets through
const c = { t: D.BT_TOKENS.HEX.token, q: 'pls', tf: '4h', days: 180, strat: 'ema', params: { fast: 12, slow: 50 }, stopPct: 10, tpPct: 0, sizing: { mode: 'fixed', pct: 25, adjust: false }, size: { ...M.RP_DEFAULT_SIZE }, against: 'rsi', end: 1714176000, from: 0, to: 0 };
assert.deepEqual(rpCfgParse(rpCfgText(c)), c); assert.deepEqual(rpCfgParse(rpCfgText({ ...c, end: 0 })), { ...c, end: 0 });
for (const e of ['random', '-5', '1e9', '99', '1714176000x', '<b>']) assert.equal(rpCfgParse(rpCfgText({ ...c, end: 0 }) + '&e=' + encodeURIComponent(e)).end, 0, e);
// a shared test carries the day it ends, so the numbers match the post; the settings themselves don't change, and old links (no e) run up to today
{ const { rpLink } = require('../js/08e-bt-insights.js'); globalThis.psSite = () => 'garage369.win'; const mine = { ...c, end: 0 }, hash = (u) => u.split('#bt=')[1];
  assert.deepEqual(rpCfgParse(hash(rpLink(mine, 1792454400))), { ...mine, end: 1792454400 }); assert.equal(mine.end, 0); assert.equal(rpCfgParse(hash(rpLink(mine, 1792454400)) + '&all=1').end, 1792454400); assert.equal(rpCfgParse('t=HEX&q=pls&tf=1D&d=365&s=ema&b=10000000').end, 0); }
const base = rpCfgText(c), swap = (k, v) => { const q = new URLSearchParams(base); q.set(k, v); return rpCfgParse(q.toString()); };
for (const [k, v] of [['t', '__proto__'], ['t', 'SCAM'], ['s', 'constructor'], ['tf', '5m'], ['d', '7000'], ['d', ''], ['q', 'btc'], ['s', 'pair'], ['s', 'tscore']]) assert.equal(swap(k, v), null, `${k}=${v}`);
assert.equal(swap('p', 'fast.9999_slow.0_evil.5').params.fast, 400); assert.deepEqual(Object.keys(swap('p', 'evil.5').params), ['fast', 'slow']);
assert.equal(swap('sl', '7').stopPct, 0); assert.equal(swap('vs', '<img>').against, ''); assert.equal(swap('b', '5').size.pls, M.RP_DEFAULT_SIZE.pls);
assert.equal(rpCfgParse(''), null);
// the whole answer, as the shared picture asks for it: every check in, matching the checks run on their own
(async () => {
  const s = M.rpRunAll(M.rpNew(bars, { startBal: 1000, unit: 'usd', strat: 'ema', params: { fast: 3, slow: 8 }, startIdx: 100 }));
  const [A, B] = await Promise.all([rpTrustOf(s), rpTrustOf(s)]);
  assert.deepEqual(A, B); assert.deepEqual(A.lines.map((l) => l.key), ['hold', 'near', 'luck']);
  assert(A.lines[0].short.startsWith(`beat holding in ${rpHoldUp(s).beat} of 6`));
  const N = rpNearSum(s.near); assert(A.lines[1].short.startsWith(`${N.beat} of ${N.n} beat holding`)); assert.equal(A.lines[1].tone, N.tone);
  assert.deepEqual({ tone: A.tone, title: A.title, text: A.text }, rpTrust(s.trust.result, true, A.lines.map((l) => l.tone), A.lines[2].tone, true));
  const whole = rpLuck(M.rpRunAll(M.rpNew(bars, { ...s.cfg, startIdx: 0 })), 1000, 8); assert.deepEqual(s.luckAll, whole); assert(whole.n > s.trades.length);   // luck looks at all the history
  const left = M.rpRunAll(M.rpNew(bars, s.cfg)); assert.equal(await rpTrustOf(left, () => true), null);   // changed meanwhile: no answer, no half answer
  assert.equal((await rpTrustOf(left)).lines.length, 3);                             // and it can still be asked again
  { // days when the pool was too small for this balance are left out of every check, not only out of the test
    const f = M.rpRunAll(M.rpNew(bars, { startBal: 1000, unit: 'usd', strat: 'ema', params: { fast: 3, slow: 8 }, startIdx: 200, floor: 200 })), H = rpHoldUp(f);
    assert(H.parts[0].t0 >= bars[200].time, 'no period before the floor'); assert.deepEqual(rpLuckAll(f), rpLuck(f, 1000, 8));
  }
  assert.match(rpTrustSay({ keys: ['luck'], done: { luck: { tone: 'win' } }, result: 'mixed', traded: true, lost: 'money' }).text, /^1 of 1 check passed\. It still lost money here, just less than holding\.$/);
  assert.equal(rpTrustSay({ keys: ['hold', 'luck'], done: { hold: { tone: 'win' }, luck: { tone: 'win' } }, result: 'win', traded: true, unfit: true }).title, 'Not proven');
  assert.equal((await rpTrustOf(good)).lines.map((l) => l.key).join(), 'luck');       // your own trades
  console.log('bt-insights: verdict, months, luck, numbers, trust and links OK');
})().catch((e) => { console.error(e); process.exit(1); });
