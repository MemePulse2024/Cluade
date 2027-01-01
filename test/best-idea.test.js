// The Best trade card always has a trade to show (owner, 19 Dec): js/13-best-trade.js rankTrendIdeas picks the token
// in the strongest uptrend, and never one with a safety alarm, a thin pool, a stale price or broken levels.
// Run: node test/best-idea.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const src = fs.readFileSync(require.resolve('../js/13-best-trade.js'), 'utf8');
const ctx = vm.createContext({}); vm.runInContext(src.slice(src.indexOf('function rankTrendIdeas'), src.indexOf('function trendIdea')) + '\nthis.f = rankTrendIdeas;', ctx);
const rank = ctx.f;
const ok = { fresh: true, danger: false, liq: 500000, spot: 1, entry: 1, sl: 0.95, tp1: 1.05, tp2: 1.1, checks: 3, ts: 0.2, up: true };
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
t('strongest Trend Score comes first', () => assert.equal(rank([{ ...ok, low: 'a', ts: 0.2 }, { ...ok, low: 'b', ts: 0.8 }])[0].low, 'b'));
t('above its trend line beats a small Trend Score lead', () => assert.equal(rank([{ ...ok, low: 'a', ts: 0.3, up: false }, { ...ok, low: 'b', ts: 0.25, up: true }])[0].low, 'b'));
t('no Trend Score yet: ranked by the trade plan checks', () => assert.equal(rank([{ ...ok, low: 'a', ts: -1, up: null, checks: 2 }, { ...ok, low: 'b', ts: -1, up: null, checks: 5 }])[0].low, 'b'));
t('never a token with a safety alarm', () => assert.equal(rank([{ ...ok, low: 'x', ts: 0.9, danger: true }, { ...ok, low: 'y', ts: 0.1 }])[0].low, 'y'));
t('never a pool under $20K', () => assert.equal(rank([{ ...ok, low: 'x', ts: 0.9, liq: 5000 }]).length, 0));
t('never a stale price', () => assert.equal(rank([{ ...ok, low: 'x', fresh: false }]).length, 0));
t('never broken levels (stop above price, targets below)', () => { assert.equal(rank([{ ...ok, low: 'x', sl: 1.1 }]).length, 0); assert.equal(rank([{ ...ok, low: 'x', tp1: 0.9 }]).length, 0); });
t('something to show whenever one token qualifies', () => assert.equal(rank([{ ...ok, low: 'only', ts: 0 }]).length, 1));
console.log(`best-idea: all ${n} checks passed`);
const live = vm.createContext({priceAgeOk:a=>a!=='stale',safetyOf:()=>null,poolLiquidityUsd:()=>30000,
  contractChecks:{unsafe:{verdict:{lvl:'danger'}}},LG_TOKENS:['token'],league:{},openLeague(){},renderLeague(){},renderBestTrade(){}});
vm.runInContext(src,live);
assert.deepEqual([{grade:'E',score:400},{grade:'B',score:20},{grade:'D',score:30},{grade:'A',score:10}].sort(live.bestOrder).map(x=>x.grade),['B','A','D','E']);
for(const low of ['unsafe','stale']) {
  assert.equal(live.bestQuoteOk(low,'quote'),false);
  assert.equal(live.bestQuoteOk('token',low),false);
}
assert.equal(rank([{...ok,entry:0}]).length,0);
assert.equal(rank([{...ok,tp2:Infinity}]).length,0);
live.state={tradeCurrency:'quote'};
live.practiseInLeague('token');
assert.equal(live.league.sel,'token');
assert.equal(live.league.tab,'trade');
console.log('Qualification tiers, source safety and practice passed');
assert(live.bestLosingIdea({grade:'E',st:{n:3,expR:-.01}}));
assert(!live.bestLosingIdea({grade:'E',st:{n:2,expR:-.01}}));
assert(!live.bestLosingIdea({grade:'E',st:{n:3,expR:0}}));
assert(!live.bestLosingIdea({grade:'A',st:{n:3,expR:-.01}}));
assert(!src.includes('safest token'));

// Trend Shield ride (20 Dec): the idea follows the tested rule's exit line, not 15-minute scalp levels
{
  const src2 = require('node:fs').readFileSync('js/13-best-trade.js', 'utf8');
  const c2 = vm.createContext({}); vm.runInContext(src2.slice(src2.indexOf('function shieldRide'), src2.indexOf('function rankTrendIdeas')) + '\nthis.f = shieldRide;', c2);
  const ride = c2.f({ shield_live: true, line_usd: 0.0011, shield_n: 20 }, 240, 0.000005);   // HEX 240 PLS, PLS $0.000005
  assert.ok(Math.abs(ride.sl - 220) < 1e-9, 'exit line in PLS = $0.0011 / $0.000005');
  assert.ok(Math.abs(ride.riskPct - (20 / 240) * 100) < 1e-9);
  assert.ok(Math.abs(ride.tp1 - 270) < 1e-9 && Math.abs(ride.tp2 - 300) < 1e-9);
  assert.equal(ride.nDays, 20); assert.equal(ride.lineUsd, 0.0011);
  assert.equal(c2.f({ shield_live: false, line_usd: 0.0011 }, 240, 0.000005), null, 'Shield off: no ride');
  assert.equal(c2.f({ shield_live: true, line_usd: 0.0013 }, 240, 0.000005), null, 'price below its line: no ride');
  assert.equal(c2.f({ shield_live: true, line_usd: 0.0005 }, 240, 0.000005), null, 'more than 40% above its line: no ride');
  assert.equal(c2.f({ shield_live: true, line_usd: 0.0011 }, 240, 0), null, 'no pay-with price: no guess');
  assert.equal(c2.f(null, 240, 1), null);
  console.log('Trend Shield ride levels passed');
}
// A setup tested without the cut a token keeps of every trade (pTGC: 5% each way) is no evidence: it is tested again, and not shown until then.
{ const learn = fs.readFileSync(require.resolve('../js/10-learning.js'), 'utf8'), cc = fs.readFileSync(require.resolve('../js/11b-contract-check.js'), 'utf8'), one = (x, re) => { const m = x.match(re); assert.ok(m, String(re)); return m[0]; };
  const c = vm.createContext({ contractChecks: {}, state: { backtestLab: { cost: 'realistic' }, clipAmount: 0 }, BT_COSTS: { realistic: { fee: 0.0029, slip: 0.003 } }, poolLiquidityUsd: () => 5e5, getQuoteUsdPrice: () => 1 });
  vm.runInContext(`${one(cc, /const feeKnown = [^\n]+/)}\n${one(learn, /function pairCosts[\s\S]*?\n}\n/)}\n${one(learn, /const modelFeeOld = [^\n]+/)}\nthis.costs = pairCosts; this.old = modelFeeOld; this.known = feeKnown;`, c);
  assert.equal(c.costs('t', 'q').fee, 0.0029); assert.equal(c.old('t', 'q', {}), false);
  c.known.t = { buy: 0.05, sell: 0.05 }; assert.ok(Math.abs(c.costs('t', 'q').fee - 0.0529) < 1e-12); assert.equal(c.old('t', 'q', {}), true, 'tested before its cut was known'); assert.equal(c.old('t', 'q', { fee: 0.0529 }), false);
  c.known.t = { buy: null, sell: 0.02 }; assert.ok(Math.abs(c.costs('t', 'q').fee - 0.0129) < 1e-12);
  assert.match(src, /if \(modelFeeOld\(tLow, qLow, b\)\) return null;/); assert.match(learn, /if \(modelFeeOld\(tLow, qLow, b\)\) return true;/); }
console.log('best-idea: a token\'s own cut is part of the evidence');
