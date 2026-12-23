// Live buys & sells leaves out trades under $1. Run: node test/swaps-dust.test.js
const assert = require('node:assert/strict'), { swapsWithoutDust: f } = require('../js/06-orderflow.js');
const v = (...a) => a.map((volumeUsd) => ({ volumeUsd }));
assert.deepEqual(f(v(5, 0.2, 1, 0)), { list: v(5, 1), hidden: 2 });
assert.deepEqual(f(v(0.2, 0.1)), { list: v(0.2, 0.1), hidden: 0 });   // only tiny trades: show them
assert.deepEqual(f([]), { list: [], hidden: 0 });
assert.equal(f([{ volumeUsd: undefined }, ...v(3)]).list.length, 2);   // no dollar value is not the same as tiny
console.log('swaps-dust: tiny trades hidden and counted OK');
