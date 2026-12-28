// "Find a strategy" (js/08g-bt-finder.js). Run: node test/bt-finder.test.js      How often chance gets through: research/finder-check.js
const assert = require('node:assert/strict');
Object.assign(globalThis, require('../js/08c-bt-data.js'), require('../js/08b-backtest-machine.js')); Object.assign(globalThis, require('../js/08e-bt-insights.js'));
globalThis.rpLuckPct = (L) => String(Math.floor(L.beat));
const F = require('../js/08g-bt-finder.js');
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
let c = 1; const bars = Array.from({ length: 900 }, (_, i) => { const o = c; c *= Math.exp((rnd() - 0.5) * 0.1 + (Math.floor(i / 60) % 2 ? 0.02 : -0.018)); return { time: 1.6e9 + i * 86400, open: o, close: c, high: Math.max(o, c) * 1.01, low: Math.min(o, c) * 0.99, volume: 1 }; });
const cfg = { unit: 'usd', startBal: 1000, tfSec: 86400 }, first = 155, cut = F.fdCut(bars.length, first);
assert.equal(cut, 155 + Math.floor(745 * 0.7));
// every strategy and setting in the plan is a real one, and none is listed twice
assert.equal(new Set(F.FD_PLAN.map((x) => JSON.stringify(x))).size, F.FD_PLAN.length);
for (const [k, p] of F.FD_PLAN) { assert.ok(RP_STRATS[k]); for (const x of Object.keys(p)) assert.ok(x in RP_STRATS[k].params, `${k}.${x}`); }
const tries = F.FD_PLAN.filter(([k, p]) => k !== 'trend' || !p.regime).map(([strat, params]) => ({ strat, params, ...F.fdMarks(F.fdRun(bars.slice(0, cut), cfg, strat, params, first), 50, 10) }));
const best = F.fdPick(tries); assert.ok(best && best.met === 4); assert.ok(tries.every((x) => x.met < 4 || x.lead <= best.lead));
assert.equal(F.fdPick(tries.map((x) => ({ ...x, met: 3 }))), null);                 // nothing met every mark: nothing is picked, however far ahead
// the exam starts at the hidden part: changing prices before the warm-up can't change it, changing the hidden prices does
const ex = F.fdExam(bars, cfg, best, cut, 50), wild = bars.map((b, i) => (i > cut + 20 ? { ...b, open: 1, close: 1, high: 1, low: 1 } : b)), ex2 = F.fdExam(wild, cfg, best, cut, 50);
assert.notEqual(ex.ret, ex2.ret); assert.equal(ex2.held, false);
assert.equal(ex.held, ex.met === 4 && ex.luck != null && ex.luck >= F.FD_LUCK);
// a young token starts on candles it has enough of (LEND, 28 Dec 2026: 4-hour ones led to a dead end)
globalThis.BT_TF = globalThis.BT_TF || { '1h': 3600, '4h': 14400, '1D': 86400 };
assert.deepEqual([F.fdTfFor('4h', 26), F.fdTfFor('1D', 200), F.fdTfFor('1D', 900), F.fdTfFor('4h', 0), F.fdTfFor('4h', 5)], ['1h', '4h', '1D', '4h', '4h']);
// the words
const say = (best, exam) => F.fdSay({ name: 'HEX', tries, best, exam }).title;
assert.match(say(null), /Nothing passed on HEX/); assert.match(say(best, { met: 4, held: true, luck: 95 }), /held up/); assert.match(say(best, { met: 4, held: false, luck: 70 }), /could be luck/);
assert.match(say(best, { met: 4, held: false, luck: null }), /could be luck/); assert.match(say(best, { met: 2, held: false, luck: 99 }), /failed the hidden part/);
console.log('bt-finder: plan, hidden part, choice and wording OK');
