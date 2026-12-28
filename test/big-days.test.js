// "Its past big days" (js/08j-big-days.js). Run: node test/big-days.test.js
const assert = require('node:assert/strict');
Object.assign(globalThis, require('../js/08i-bt-bounce.js')); globalThis.BC_ODDS = 0.05; globalThis.bcShare = (v) => `${Math.round(v * 100)}%`;
const { bdFind, bdPick, bdSay, bdMid } = require('../js/08j-big-days.js');
const DAY = 86400, bars = (c, t0 = 1700006400) => c.map((close, i) => ({ time: t0 + i * DAY, close }));
const flat = (n, v = 100) => Array(n).fill(v);

{ const c = [...flat(10), 120, ...flat(6, 130), 90, ...flat(10, 90)], r = bdFind(bars(c), 20);
  assert.equal(r.n, 1); assert.equal(Math.round(r.done[0].day), 20); assert.equal(Math.round(r.done[0].ret), -25, '7 days after that close, not after the day before'); assert.equal(r.lower, 1); assert.equal(r.open, null);
  assert.equal(bdFind(bars(c), 30).n, 0, 'a 20% day is not a 30% day'); assert.equal(bdFind(bars(c), -20).n, 1, 'the drop is counted the other way round'); }
{ const c = [...flat(5), 120, 150, 190, 240, 300, 380, 470, 470, 470, ...flat(10, 470)], r = bdFind(bars(c), 20);
  assert.deepEqual(r.done.map((k) => k.t), [1700006400 + 5 * DAY], 'one wild week counts once'); }
{ const c = [...flat(20), 130, 140, 150], r = bdFind(bars(c), 20); assert.equal(r.n, 0, 'an unfinished week is never counted'); assert.equal(r.open.days, 2); assert.equal(Math.round(r.open.ret), 15); }
{ const b = bars([...flat(10), 200, ...flat(20, 200)]); for (const x of b.slice(10)) x.time += 5 * DAY; const r = bdFind(b, 20); assert.equal(r.n, 0, 'a jump across missing days is not a one-day jump'); assert.equal(r.base, 2 + 14, 'nor is a week with days missing: days 1-2 before the gap, 10-23 after it'); }
assert.equal(bdMid([3, 1, 2]), 2); assert.equal(bdMid([4, 1, 2, 3]), 2.5); assert.equal(bdMid([]), null);
// the size follows today's move, and steps down only when there are too few
{ const one = (x) => [...flat(8), 100 * (1 + x / 100), ...flat(8, 100 * (1 + x / 100)).map((v, i) => (i < 7 ? v : 100))], many = (x, n) => bars(Array.from({ length: n }, () => one(x)).flat());
  assert.equal(bdPick(many(35, 9), 56).step, 30, 'no 50% days: the 30% ones'); assert.equal(bdPick(many(35, 9), 56).rarer, true); assert.equal(bdPick(many(35, 9), 33).rarer, false); assert.equal(bdPick(many(35, 9), 22).step, 20); assert.equal(bdPick(many(35, 3), 56).step, 10, 'too few anywhere: the smallest'); assert.ok(bdPick(many(35, 9), -12).step < 0); }
// words: always beside ordinary days, and never a verdict from a handful
const R = (step, n, lower, baseLower) => ({ step, n, lower, baseLower, done: [] });
assert.equal(bdSay(R(20, 0, 0, .5), 'X').tone, 'few'); assert.equal(bdSay(R(20, 7, 7, .5), 'X').tone, 'few'); assert.match(bdSay(R(20, 1, 1, .5), 'X').text, /after the only one, X was lower\. After any ordinary day it was lower 50%/);
{ const m = bdSay(R(20, 38, 32, .55), 'X'); assert.equal(m.tone, 'lose'); assert.match(m.title, /fell back more often/); assert.match(m.text, /lower after 32 of 38 days like that \(84%\)\. After any ordinary day it was lower 55%/); }
assert.match(bdSay(R(-20, 38, 32, .55), 'X').title, /kept falling/); assert.match(bdSay(R(-20, 38, 8, .55), 'X').title, /recovered/); assert.match(bdSay(R(20, 38, 8, .55), 'X').title, /held up/);
assert.equal(bdSay(R(10, 70, 40, .58), 'HEX').tone, 'mixed'); assert.match(bdSay(R(10, 70, 40, .58), 'HEX').text, /could easily be chance/);
// on prices with no memory at all it should almost never claim to see something
{ let s = 7; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }, nrm = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()); let said = 0, judged = 0;
  for (let k = 0; k < 600; k++) { let p = 100; const c = Array.from({ length: 1000 }, () => (p *= Math.exp(nrm() * 0.08 - 0.004))), r = bdPick(bars(c), k % 2 ? 22 : -22), t = bdSay(r, 'X').tone; if (t !== 'few') judged++; if (t === 'win' || t === 'lose') said++; }
  assert.ok(judged > 500); assert.ok(said / judged < 0.1, `${said} of ${judged}`); console.log(`big days: on random prices it spoke up ${said} times in ${judged}`); }
console.log('big days: counting, gaps, sizes, wording and chance OK');
