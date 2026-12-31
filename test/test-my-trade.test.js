// "Test my trade" (js/08l-test-my-trade.js). Run: node test/test-my-trade.test.js      How often chance gets through: research/test-my-trade.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const D = require('../js/08c-bt-data.js'); Object.assign(globalThis, D);
const { tmtRun, tmtTry, tmtSum, tmtSay, tmtPost, tmtParse, tmtText, tmtRead } = require('../js/08l-test-my-trade.js');
const DAY = 86400, T0 = 1.7e9 - 1.7e9 % DAY, near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const flat = (n, px = 1) => Array.from({ length: n }, (_, i) => ({ time: T0 + i * 3600, open: px, high: px, low: px, close: px }));
const plan = { up: 20, down: 10, days: 7, amt: 100 };

// one try: the target, the stop, neither, and what counts when both fall in one hour
const b = flat(24 * 7); let x = tmtTry(b, 0, 20, 10)(b.length - 1); assert.deepEqual([x.hit, x.px], [0, 1]);
b[5].high = 1.2; x = tmtTry(b, 0, 20, 10)(167); assert.deepEqual([x.hit, x.j, x.px], [1, 5, 1.2]);
b[5].low = 0.9; x = tmtTry(b, 0, 20, 10)(167); assert.deepEqual([x.hit, x.j, x.px], [-1, 5, 0.9]);                 // both: the stop
b[5].close = 0.6; near(tmtTry(b, 0, 20, 10)(167).px, 0.6);                                                          // a crash hour sells at its end, not at the stop
b[5].close = 1; b[5].open = 0.7; near(tmtTry(b, 0, 20, 10)(167).px, 0.7);                                           // opened under the stop
b[4].high = 1.5; assert.equal(tmtTry(b, 0, 20, 10)(167).px, 1.2);                                                   // a jump past the target still sells at the target

// costs both ways, and the amount sold is what was really bought
const seen = [], cost = (side, amt, t) => { seen.push([side, +amt.toFixed(6), (t - T0) / 3600]); return side === 'buy' ? 0.98 : 0.95; };
const up = flat(24 * 8, 2); up[30].high = 3; let r = tmtRun(up, plan, cost);
assert.equal(r.n, 2); near(r.avg, (0.98 * 1.2 * 0.95 - 1) * 100); assert.deepEqual([r.target, r.stop, r.none, r.ahead], [2, 0, 0, 2]);
assert.deepEqual(seen.slice(0, 2), [['buy', 100, 0], ['sell', 49, 30]]);
assert.equal(r.need, null);                                                                                         // nothing lost yet, so there is no break-even figure

// only days with the whole wait after them; days start at midnight UTC; cutting the history short never changes a finished try
assert.equal(tmtRun(flat(24 * 7), plan).n, 1); assert.equal(tmtRun(flat(24 * 7 - 1), plan).n, 0); assert.equal(tmtRun(flat(24 * 10).slice(1), plan).n, 3); assert.equal(tmtRun([], plan).n, 0);
let seed = 5, p = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const walk = flat(24 * 500).map((c) => { const o = p; p *= Math.exp((rnd() - 0.5) * 0.05); return { ...c, open: o, close: p, high: Math.max(o, p) * 1.004, low: Math.min(o, p) * 0.996 }; });
const all = tmtRun(walk, plan), part = tmtRun(walk.slice(0, 24 * 300), plan); assert.equal(all.n, 494); assert.equal(part.n, 294);
// the slow way gives the same count
let t = 0, s = 0; for (let d = 0; d < 494; d++) { const e = walk[d * 24].open; for (let j = d * 24; j < (d + 7) * 24; j++) { if (walk[j].low <= e * 0.9) { s++; break; } if (walk[j].high >= e * 1.2) { t++; break; } } } assert.deepEqual([all.target, all.stop, all.none], [t, s, 494 - t - s]);
// "needed to break even" is exact: ahead more often than that is the same as a gain on average
near(all.ahead / all.n * all.W - (1 - all.ahead / all.n) * all.L, all.avg, 1e-9); assert.equal(all.ahead / all.n > all.need, all.avg > 0);

// the verdict needs enough separate stretches, not just many overlapping days
const tries = (n, f) => Array.from({ length: n }, (_, i) => ({ t: T0 + i * DAY, hit: 1, h: 5, ret: f(i), exact: f(i), hold: 0, slid: false }));
assert.equal(tmtSum(tries(200, () => 3), plan).tone, 'few'); assert.equal(tmtSum(tries(400, (i) => 3 + i % 2), plan).tone, 'win'); assert.equal(tmtSum(tries(400, (i) => -3 - i % 2), plan).tone, 'lose');
assert.equal(tmtSum(tries(400, (i) => (Math.floor(i / 30) % 2 ? 9 : -8)), plan).tone, 'mixed');
assert.equal(tmtSum(tries(1000, (i) => 3 + i % 2), { ...plan, days: 90 }).tone, 'few');                             // 90-day tries: under six stretches in 1,000 days

// HEX in dollars from the checked candles, 1% each way: the common "+20%, or out at −10%" plan lost
const f = D.btUnpack(JSON.parse(fs.readFileSync(path.join(__dirname, '../data/bt/HEX/usd-1h.json')))).filter((c) => c.time < Date.UTC(2026, 11, 1) / 1000), hex = tmtRun(f, { up: 20, down: 10, days: 30, amt: 1000 }, () => 0.99);
assert.equal(hex.tone, 'lose'); assert.ok(hex.n > 1200 && hex.target / hex.n > 0.2 && hex.target / hex.n < 0.3); assert.ok(hex.avg < hex.exact && hex.exact < 0); assert.equal(hex.target + hex.stop + hex.none, hex.n); assert.ok(hex.partsUp < hex.parts / 2);
assert.match(tmtSay(hex, { days: 30 }, 'HEX').text, /each try lost \d\.\d% on average, costs included\. Split into \d+ separate periods, it lost in \d+/); assert.match(tmtSay(tmtSum([], plan), plan, 'X').text, /isn't a finished 7-day try on X/);

// today's costs: a plan that was only ahead while the pools were bigger is not called ahead
const rise = flat(24 * 500).map((c, i) => (i % 72 === 30 ? { ...c, high: 1.5 } : c)), win = tmtRun(rise, plan, () => 1, () => 1.1), gone = tmtRun(rise, plan, () => 1, () => 0.96);
assert.deepEqual([win.tone, win.faded], ['win', undefined]); near(win.now, 10, 1e-9); assert.deepEqual([gone.tone, gone.faded], ['mixed', true]); assert.match(tmtSay(gone, plan, 'X').title, /not at today's costs/); assert.match(tmtSay(gone, plan, 'X').text, /average −4\.0%/);
assert.equal(tmtRun(up, plan, () => 1, (x) => { near(x, 1.2); return x; }).n, 2);
// typing: never a guess
for (const [k, text, want] of [['amt', '1,000', 1000], ['amt', '$2,500', 2500], ['amt', '10k', 1e4], ['amt', '1.5m', 1.5e6], ['amt', '100,000,000', 1e8], ['down', '7,5', 7.5], ['up', '12,25%', 12.25], ['up', '+20', 20], ['up', '.5', 0.5], ['up', '10k', null], ['amt', '1,00,0', null], ['amt', '', null], ['amt', 'abc', null], ['amt', '-5', null], ['amt', '1e9', null], ['down', '1.2.3', null]]) assert.equal(tmtRead(k, text), want, `${k} ${text}`);

// the words and the links
const pct = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}%`, post = tmtPost({ sym: 'ABCDEFGHIJKLMN', r: { ...hex, now: -21.1 }, p: { up: 123.45, down: 12.34, days: 30 }, amt: '$1,000,000', pct, risks: ["Couldn't sell in our test", 'b', 'c'], url: `https://garage369.win/#plan=${'x'.repeat(120)}` });
assert.ok([...post.replace(/https:\S+/, 'u'.repeat(23))].length <= 280, post); assert.match(post, /fall first 7\d%[\s\S]*at today's[\s\S]*Lost in \d+ of/); assert.match(post, /not advice/);
globalThis.btSymOf = (a) => Object.keys(D.BT_TOKENS).find((k) => D.BT_TOKENS[k].token === a); globalThis.btaRegister = () => null;
const B = { t: D.BT_TOKENS.HEX.token, q: 'usd', amt: 1000, up: 20, down: 7.5, days: 30, last: 1798675200 }, back = tmtParse(tmtText(B));
assert.deepEqual(back, { t: B.t, q: 'usd', amt: 1000, up: 20, down: 7.5, days: 30, end: 1798675200 });
for (const bad of ['', 't=HEX', 't=toString&q=usd&a=1&u=20&d=10&n=30', 't=HEX&q=eur&a=1000&u=20&d=10&n=30', 't=HEX&q=usd&a=-1&u=20&d=10&n=30', 't=HEX&q=usd&a=1000&u=20&d=100&n=30', 't=HEX&q=usd&a=1000&u=20&d=10&n=31', 't=HEX&q=usd&a=1000&u=Infinity&d=10&n=30', 't=HEX&q=usd&a=1000&u=20&d=10&n=30&e=1.5']) assert.equal(tmtParse(bad), null, bad);
console.log('test-my-trade: ok');
