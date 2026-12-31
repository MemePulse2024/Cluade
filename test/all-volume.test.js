// The pools DexScreener's 30-pool list leaves out of the 24-hour volume (js/06c-all-volume.js). Run: node test/all-volume.test.js
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'); Object.assign(globalThis, require('../js/02c-pool-liquidity.js'), { CHAIN_DAY: 8640 });
const { avlQuery, avlUnits, avlAdd, avlAsk, avlOnce } = require('../js/06c-all-volume.js'), A = (c) => '0x' + c.repeat(40), TOK = A('7'), PLS = '0xa1077a294dde1b09bb078844df40758a5d0f9a27', near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const now = (id, v, r, o) => ({ id, v: String(v), r: String(r), o: { id: o } }), then = (id, v) => ({ id, v: String(v) }), D = (head) => ({ n0: [now(A('a'), 5000, 900, PLS), now(A('b'), 700, 50, A('9')), now(A('c'), 40, 9, PLS)], p0: [then(A('a'), 4000), then(A('b'), 200)], n1: [now(A('d'), 300, 4e5, PLS)], p1: [then(A('d'), 300)], _meta: { block: { number: head } } });
const U = avlUnits(D(18640), 10000); assert.deepEqual(U, { [A('a')]: [1000, 900, PLS], [A('b')]: [500, 50, A('9')], [A('d')]: [0, 4e5, PLS] }, 'pool c had no figure a day ago: left out, not counted from the start');
assert.equal(avlUnits(D(18000), 10000), null, 'records over an hour behind: not a day'); assert.equal(avlUnits({}, 1), null); assert.equal(avlUnits(undefined, 1), null);
// Known: pool a, $2,000 for its 1,000 tokens = $2 each over the day. Pool b swapped 500 more: $1,000. Worked out by hand.
const listed = [{ pairAddress: A('A'), volume: { h24: 2000 } }]; near(avlAdd(U, listed, 2.1), 1000);
near(avlAdd(U, [...listed, { pairAddress: A('b'), volume: { h24: 990 } }], 2.1), 0);                                                       // once the list has it, it is not added again
near(avlAdd(U, listed, 50), 25000); near(avlAdd(U, [], 3), 4500); assert.equal(avlAdd(U, [], 0), 0); assert.equal(avlAdd({}, listed, 2), 0);   // a day's price far from the price now isn't believed; none known: the price now; no price: nothing
assert.equal(avlAdd(U, [{ pairAddress: A('a') }], 2), 1000);
// pools to ask about: against a well-known coin, $500 or more, not listed yet, biggest first
assert.deepEqual(avlAsk(U, listed, 2), [A('d')]); assert.deepEqual(avlAsk(U, [], 2), [A('d'), A('a')]); assert.deepEqual(avlAsk(U, [], 0.00001), []);
assert.equal(avlOnce([{ pairAddress: A('a') }, { pairAddress: A('A') }, { pairAddress: A('b') }]).length, 2, 'the same pool from two answers is one pool');
const q = avlQuery(TOK, 123); assert.equal((q.match(/block: \{ number: 123 \}/g) || []).length, 2); assert.ok(q.includes(`token0: "${TOK}"`) && q.includes(`token1: "${TOK}"`));
assert.match(fs.readFileSync(path.join(__dirname, '../js/06-orderflow.js'), 'utf8'), /avlTotal\(tLow, plain\)/); assert.match(fs.readFileSync(path.join(__dirname, '../js/07d-popular.js'), 'utf8'), /avlTotal\(t\.addr, v\)/, 'the token list shows the same figure');
console.log('all-volume: all checks passed');
