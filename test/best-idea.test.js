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
