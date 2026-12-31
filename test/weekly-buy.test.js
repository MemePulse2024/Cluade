// "Buy weekly" beside "Test my trade" (js/08m-weekly-buy.js). Run: node test/weekly-buy.test.js      How often chance gets through: research/weekly-buy.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const D = require('../js/08c-bt-data.js'), T = require('../js/08l-test-my-trade.js'), M = require('../js/08b-backtest-machine.js'); Object.assign(globalThis, D, T, M);
const { wkbSteps, wkbRun, wkbSay, wkbPost, wkbParse, wkbText } = require('../js/08m-weekly-buy.js');
const DAY = 86400, T0 = 1.7e9 - 1.7e9 % DAY, near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const bars = (days, px) => Array.from({ length: days * 24 }, (_, i) => { const p = px(Math.floor(i / 24)); return { time: T0 + i * 3600, open: p, high: p, low: p, close: p }; });
const W = { days: 91, every: 'w', amt: 1300 };

// when it buys: 13 weeks in 3 months, 52 in a year, 12 months, never on or after the day it sells
assert.deepEqual(wkbSteps(91, 'w'), [0, 7, 14, 21, 28, 35, 42, 49, 56, 63, 70, 77, 84]); assert.deepEqual(wkbSteps(91, 'm'), [0, 30, 61]);
assert.deepEqual([wkbSteps(182, 'w').length, wkbSteps(365, 'w').length, wkbSteps(182, 'm').length, wkbSteps(365, 'm').length], [26, 52, 6, 12]);
for (const d of [91, 182, 365, 400, 1311]) for (const e of ['w', 'm']) assert.ok(wkbSteps(d, e).at(-1) < d);

// by hand: $1 for 7 weeks, then $0.50. Weekly: 7 x 100 at 1 and 6 x 100 at 0.5 = 1,900 tokens = $950 of $1,300. All at once: 1,300 tokens = $650.
let r = wkbRun(bars(91, (d) => (d < 49 ? 1 : 0.5)), W);
assert.equal(r.n, 1); near(r.last.bit, (950 / 1300 - 1) * 100); near(r.last.once, -50); near(r.last.px, -50); assert.deepEqual([r.ahead, r.fell, r.rose], [1, { n: 1, ahead: 1 }, { n: 0, ahead: 0 }]);
// the mirror: it doubles after 7 weeks. 700 + 300 = 1,000 tokens = $2,000; all at once $2,600
r = wkbRun(bars(91, (d) => (d < 49 ? 1 : 2)), W); near(r.last.bit, (2000 / 1300 - 1) * 100); near(r.last.once, 100); assert.equal(r.ahead, 0);
// nothing moves, nothing costs: the same, and that is not "ahead"
r = wkbRun(bars(100, () => 1), W); assert.equal(r.n, 10); near(r.bit.mid, 0); near(r.once.mid, 0); assert.equal(r.ahead, 0);

// costs: every buy pays at its own time and size, both sell once, on the last hour, what was really bought
const seen = [], swap = (side, amt, t) => { seen.push([side, +amt.toFixed(6), (t - T0) / 3600]); return side === 'buy' ? 0.98 : 0.95; };
r = wkbRun(bars(91, () => 2), W, swap); near(r.last.bit, (0.98 * 0.95 - 1) * 100); near(r.last.once, r.last.bit);
assert.deepEqual(seen.filter((x) => x[0] === 'buy').slice(0, 3), [['buy', 100, 0], ['buy', 100, 168], ['buy', 100, 336]]); assert.equal(seen.filter((x) => x[0] === 'buy').length, 14); assert.deepEqual(seen.filter((x) => x[0] === 'sell'), [['sell', 637, 2183], ['sell', 637, 2183]]);
// a small pool: 13 small buys move the price less than one big one
const pool = (side, amt) => 1 / (1 + (side === 'buy' ? amt : amt * 1) / 10000); r = wkbRun(bars(91, () => 1), W, pool); assert.ok(r.last.bit > r.last.once && r.last.bit < 0);

// only finished periods, starts at midnight UTC, too little or no history, gaps, zero prices
assert.equal(wkbRun(bars(90, () => 1), W).n, 0); assert.equal(wkbRun([], W).n, 0); assert.equal(wkbRun(bars(0, () => 1), { ...W, days: 0 }).n, 0);
assert.equal(wkbRun(bars(100, () => 1).slice(1), W).n, 9); assert.equal(wkbRun(bars(100, () => 1).slice(0, -1), W).n, 9);
assert.match(wkbSay(wkbRun(bars(40, () => 1), W), W, 'NEW').text, /NEW has 40 days of prices we can read, and this needs 91/); assert.match(wkbSay(wkbRun([], W), W, 'X').text, /X has 0 days/);
const holed = bars(120, (d) => 1 + d / 100).filter((b) => { const d = (b.time - T0) / DAY; return d < 6.5 || d > 8; }); r = wkbRun(holed, W); assert.equal(r.n, 28); assert.ok(r.tries === undefined && isFinite(r.bit.avg) && isFinite(r.once.avg));   // day 7 missing: bought at the next price
const zero = bars(91, () => 1).map((b) => (b.time >= T0 + 84 * DAY ? { ...b, open: 0 } : b)); r = wkbRun(zero, W); near(r.last.bit, 0);          // no price to buy at in the last week: that part stays unspent
const dead = bars(91, (d) => (d < 90 ? 1 : 1e-12)); r = wkbRun(dead, W); assert.ok(r.last.bit < -99.99 && r.last.once < -99.99);

// all history: one start, only when clearly longer than a year, never a verdict
r = wkbRun(bars(500, (d) => 1 + d / 500), { ...W, days: 0 }); assert.deepEqual([r.n, r.days, r.all, r.steps.length], [1, 500, true, 71]); assert.match(wkbSay(r, W, 'X').title, /not proof/); assert.match(wkbSay(r, W, 'X').text, /all at once ended ahead\. That is one start day/);
r = wkbRun(bars(380, () => 1), { ...W, days: 0 }); assert.equal(r.n, 0); assert.match(wkbSay(r, W, 'X').text, /has 380 days .* needs at least 400/);

// the verdict: overlapping starts are not separate evidence
const fall = wkbRun(bars(700, (d) => Math.exp(-d / 200)), W); assert.equal(fall.ahead, fall.n); assert.equal(fall.tone, 'few'); assert.match(wkbSay(fall, W, 'X').title, /Too early/); assert.match(wkbSay(fall, W, 'X').text, /ahead on 100% of 610 past start days\. Both ways usually lost money\. Those starts overlap.* only 3 separate periods, and we want 8/);
const long = wkbRun(bars(1700, (d) => Math.exp(-d / 200)), W); assert.equal(long.tone, 'win'); assert.match(wkbSay(long, W, 'X').text, /Both ways usually lost money.*weekly did better in 9\./);
assert.equal(wkbRun(bars(1700, (d) => Math.exp(d / 200)), W).tone, 'lose'); assert.equal(wkbRun(bars(1700, (d) => Math.exp(Math.abs(d % 546 - 273) / 200)), W).tone, 'mixed');
// ahead more often but behind on average is said
const odd = { n: 100, days: 91, ahead: 65, parts: 5, tone: 'few', bit: { mid: 1, avg: 6 }, once: { mid: -1, avg: 12 } }; assert.match(wkbSay(odd, W, 'X').text, /65% of 100 .* on average all at once did better/); assert.doesNotMatch(wkbSay({ ...odd, ahead: 40 }, W, 'X').text, /on average/);
assert.match(wkbPost({ sym: 'X', r: odd, wk: W, amt: '$1', pct: String, risks: [], url: 'https://x' }), /weekly ahead on 65%\.\nBut on average 6 weekly, 12 all at once/);        // the same on a post

// HEX, PLSX in dollars from the checked candles and the real pools, up to 18 Dec 2026, against a second sum that walks the money through the pools
const J = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '../data/bt', f))), P = J('PLS/reserves.json');
for (const [sym, wantBit, wantOnce] of [['HEX', -28.6, -60.5], ['PLSX', -46.2, -72.9]]) {
  const c = J(`${sym}/usd-1h.json`), R = J(`${sym}/reserves.json`), end = Date.UTC(2026, 11, 18) / 1000, b = D.btUnpack(c).filter((x) => x.time < end), sim = { cfg: { market: { ...M.rpRoute('pls', 'usd'), res: R, plsRes: P } } };
  const y = wkbRun(b, { days: 365, every: 'w', amt: 1000 }, (s, a, t) => M.rpSwap(sim, s, a, t).m); near(y.last.bit, wantBit, 0.06); near(y.last.once, wantOnce, 0.06); assert.equal(y.tone, 'few');
  const at = (Q, t) => { const k = Math.floor((t - Q.t0) / 3600) - 1; return [Q.tok[k], Q.quo[k]]; }, out = (x, a, z) => z - a * z / (a + x * 0.9971), kept = (x, a, z) => out(x, a, z) / (x * z / a), t0 = end - 365 * DAY, px = (t, k) => c[k][(t - c.t0) / 3600];
  const buy = (usd, t) => { const [pt, pq] = at(P, t), [a, z] = at(R, t); return usd * kept(usd, pq, pt) * kept(out(usd, pq, pt), z, a) / px(t, 'o'); }, last = end - 3600;
  const sell = (q) => { const [a, z] = at(R, last), [pt, pq] = at(P, last); return q * px(last, 'c') * kept(q, a, z) * kept(out(q, a, z), pt, pq); };
  let q = 0; for (let k = 0; k < 52; k++) q += buy(1000 / 52, t0 + k * 7 * DAY); near(sell(q) / 10 - 100, y.last.bit, 1e-6); near(sell(buy(1000, t0)) / 10 - 100, y.last.once, 1e-6);
}

// the words and the links
const pct = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}%`;
for (const x of [fall, long, r = wkbRun(bars(1200, () => 1), { ...W, days: 0 })]) for (const every of ['w', 'm']) for (const risks of [[], ['Token keeps about 12.3% of every trade', 'b']]) { const p = wkbPost({ sym: 'ABCDEFGHIJKLMN', r: x, wk: { every }, amt: '99.99B PLS', pct, risks, url: `https://garage369.win/#weekly=${'x'.repeat(120)}` }); assert.ok([...p.replace(/https:\S+/, 'u'.repeat(23))].length <= 280, p); assert.match(p, /not advice/); assert.match(p, x.all ? /not proof/ : /past starts/); if (risks.length) assert.match(p, /⚠ Token keeps/); }
globalThis.btSymOf = (a) => Object.keys(D.BT_TOKENS).find((k) => D.BT_TOKENS[k].token === a); globalThis.btaRegister = () => null;
for (const days of [91, 182, 365, 0]) for (const every of ['w', 'm']) { const B = { t: D.BT_TOKENS.HEX.token, q: 'usd', amt: 1000, last: 1798675200, wk: { days, every } }; assert.deepEqual(wkbParse(wkbText(B)), { t: B.t, q: 'usd', amt: 1000, end: 1798675200, wk: { days, every } }); }
for (const bad of ['', 't=HEX', 't=toString&q=usd&a=1&n=365&b=w', 't=HEX&q=eur&a=1&n=365&b=w', 't=HEX&q=usd&a=-1&n=365&b=w', 't=HEX&q=usd&a=1000&n=366&b=w', 't=HEX&q=usd&a=1000&b=w', 't=HEX&q=usd&a=1000&n=&b=w', 't=HEX&q=usd&a=1000&n=365&b=d', 't=HEX&q=usd&a=1000&n=365&b=w&e=1.5']) assert.equal(wkbParse(bad), null, bad);
assert.equal(T.tmtParse('t=HEX&q=usd&a=1000&u=20&d=10&n=30').days, 30);                                              // links made before this page still open
console.log('weekly-buy: ok');
