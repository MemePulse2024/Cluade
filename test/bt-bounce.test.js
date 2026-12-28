// "Bounce check" (js/08i-bt-bounce.js). Run: node test/bt-bounce.test.js      How often chance gets through: research/bounce-check.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const D = require('../js/08c-bt-data.js'); Object.assign(globalThis, D);
const { bcFind, bcTail, bcSay, bcNow, bcPost, bcParse, bcText } = require('../js/08i-bt-bounce.js');
const DAY = 86400, bars = (c) => c.map((close, i) => ({ time: 1.7e9 + i * DAY, close }));
const slide = (n, a, b) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));

// one fall, one bounce, then a fall under the old low on the way to a 20% loss
const one = [...slide(100, 2, 1), 1.1, 1.29, 1.31, ...Array(10).fill(1.4), 0.99, ...Array(18).fill(1.2), 1.048, 1.3, 1.3], r = bcFind(bars(one));
assert.equal(r.n, 1); assert.equal(r.done[0].low, 1); assert.equal(r.done[0].px, 1.31); assert.equal(r.done[0].days, 30);
assert.ok(Math.abs(r.done[0].ret - (1.048 / 1.31 - 1) * 100) < 1e-9); assert.equal(r.done[0].under, true); assert.equal(r.lower, 1);
assert.equal(bcFind(bars(one), 50).n, 0);                                          // it never got to 50%
// a second jump without another new 90-day low is not another bounce
assert.equal(bcFind(bars([...slide(100, 2, 1), 1.4, 1.1, 1.5, 1.1, 1.6, ...Array(40).fill(1.5)])).n, 1);
// nothing before 90 days of history, and a bounce with fewer than 30 days after it is "still running", never counted
assert.equal(bcFind(bars([...slide(60, 2, 1), 1.5, ...Array(60).fill(1.5)])).n, 0);
const live = bcFind(bars([...slide(100, 2, 1), 1.31, 1.4, 1.31 * 1.1])); assert.equal(live.n, 0); assert.equal(live.now.open.days, 2); assert.ok(Math.abs(live.now.open.ret - 10) < 1e-9);
// no peeking: cutting the history short never changes a case that was already finished
let seed = 5, p = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const walk = Array.from({ length: 1200 }, () => (p *= Math.exp((rnd() - 0.51) * 0.2))), all = bcFind(bars(walk));
assert.ok(all.n > 5); for (const cut of [500, 800, 1000]) { const part = bcFind(bars(walk.slice(0, cut))); assert.deepEqual(part.done, all.done.slice(0, part.n)); }
// the slow way of finding the lowest close of 90 days gives the same bounces
const slow = []; { let low = 0, on = false; for (let i = 90; i < walk.length; i++) { const m = Math.min(...walk.slice(i - 90, i)); if (walk[i] < m) { low = walk[i]; on = true; } else if (on && walk[i] >= low * 1.3) { on = false; slow.push(1.7e9 + i * DAY); } } }
assert.deepEqual([...all.done, ...(all.now.open ? [all.now.open] : [])].map((x) => x.t), slow);
let any = 0, low = 0; for (let i = 90; i + 30 < walk.length; i++) { any++; if (walk[i + 30] < walk[i]) low++; } assert.equal(all.base, any); assert.equal(all.baseLower, low / any);

// chance
assert.ok(Math.abs(bcTail(8, 10, 0.5) - 56 / 1024) < 1e-12); assert.ok(Math.abs(bcTail(0, 5, 0.3) - 1) < 1e-12); assert.ok(bcTail(3, 3, 1) > 0.99 && bcTail(3, 3, 0) < 0.01);

// HEX in dollars, from the checked candles: 14 finished bounces up to 21 Oct 2026, 11 lower. That is NOT clearly worse than its ordinary days.
const idx = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/bt/index.json'))), f = idx.tokens.HEX.units.usd['1D'].file;
const raw = fs.readFileSync(path.join(__dirname, '../data/bt', f)), hexBars = D.btUnpack(JSON.parse(f.endsWith('.gz') ? require('node:zlib').gunzipSync(raw) : raw)).filter((b) => b.time < Date.UTC(2026, 11, 1) / 1000), hex = bcFind(hexBars);
assert.deepEqual([hex.n, hex.lower, hex.under], [14, 11, 8]); assert.ok(hex.baseLower > 0.6 && hex.baseLower < 0.68);
const S = bcSay(hex, 'HEX'); assert.equal(S.tone, 'mixed'); assert.match(S.text, /11 of 14 bounces \(79%\)\. After any ordinary day it was lower 6\d% of the time\. .*chance/);

// the words
const fake = (n, lower, base, now) => ({ up: 30, n, lower, baseLower: base, now });
assert.equal(bcSay(fake(20, 18, 0.5), 'X').tone, 'lose'); assert.equal(bcSay(fake(20, 2, 0.5), 'X').tone, 'win'); assert.equal(bcSay(fake(7, 7, 0.1), 'X').tone, 'few'); assert.equal(bcSay(fake(0, 0, null), 'X').tone, 'few');
assert.match(bcSay(fake(1, 0, 0.5), 'X').text, /was higher after the only one/);
const day = (t) => 'D' + t, now = (n) => bcNow(fake(3, 1, 0.5, n), day);
assert.match(now(null), /No fresh 90-day low/); assert.match(now({ armed: true, up: 0, lowT: 1 }), /At a 90-day low/); assert.match(now({ armed: true, up: 12, lowT: 1 }), /Not a 30% bounce yet.*\+12%/);
assert.match(now({ armed: false, last: { t: 9 } }), /No fresh bounce.*D9/); assert.match(now({ armed: false, open: { days: 10, lowT: 1, t: 2, ret: -5, under: true } }), /Day 10 of 30.*−5%.*under that low/);
const post = bcPost({ sym: 'ABCDEFGHIJKLMN', r: hex, since: 'May 2023', pls: true, risks: ["Couldn't sell in our test", 'b', 'c'], url: 'https://garage369.win/#bounce=' + 'x'.repeat(70) });
assert.ok([...post.replace(/https:\S+/, 'u'.repeat(23))].length <= 280, post); assert.match(post, /11 of 14/); assert.match(post, /ordinary day: lower 6\d%/); assert.match(post, /2 more warnings/);

assert.doesNotMatch(post, /before this/); assert.match(bcPost({ sym: 'X', r: { ...hex, now: { open: { t: 1 } } }, since: 'May 2023', risks: [], url: 'u' }), /before this one\./);
assert.ok([...bcPost({ sym: 'ABCDEFGHIJKLMN', r: { ...hex, now: { open: { t: 1 } } }, since: 'May 2023', pls: true, risks: ["Couldn't sell in our test", 'b', 'c'], url: 'u'.repeat(23) })].length <= 280);

// links
globalThis.btSymOf = (t) => Object.keys(D.BT_TOKENS).find((k) => D.BT_TOKENS[k].token === t); globalThis.btaRegister = () => null;
const hexTok = D.BT_TOKENS.HEX.token; assert.equal(bcText({ t: hexTok, q: 'usd', up: 30 }), 't=HEX&q=usd&u=30'); assert.deepEqual(bcParse('t=HEX&q=usd&u=30'), { t: hexTok, q: 'usd', up: 30 });
for (const bad of ['', 't=HEX&q=usd&u=31', 't=HEX&q=eur&u=30', 't=toString&q=usd&u=30', 't=<img>&q=usd&u=30']) assert.equal(bcParse(bad), null, bad);
console.log('bt-bounce: bounces, no peeking, ordinary days, chance, HEX record, wording and links OK');
