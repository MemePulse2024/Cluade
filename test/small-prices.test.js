// Prices far below a cent, as a person would write them (js/02-helpers.js). 1 Jan 2027: pTGC's namesake showed "$3.100e-7", and every
// candle of PLSX in dollars read 0.00000319 because 8 places leave it three figures. Run: node test/small-prices.test.js
const assert = require('node:assert/strict'), src = require('node:fs').readFileSync(`${__dirname}/../js/02-helpers.js`, 'utf8');
const f = new Function(`${src.slice(src.indexOf('function formatPrice'), src.indexOf('function formatCompactUsd'))}; return formatPrice;`)();
assert.equal(f(3.1e-7), '0.0000003100'); assert.equal(f(2.544e-8), '0.0000000254'); assert.equal(f(4.712e-10), '0.0₉4712'); assert.equal(f(1.5e-12), '0.0₁₁1500');
assert.notEqual(f(0.00000319), f(0.000003195), 'PLSX in dollars: a move of 0.15% can be seen'); assert.equal(f(0.00000319), '0.000003190');
assert.equal(f(0.00002058), '0.00002058'); assert.equal(f(0.67923), '0.67923'); assert.equal(f(228.6566), '228.6566'); assert.equal(f(0), '--'); assert.equal(f(-1), '--');
// never scientific, and never longer than the chart's price scale holds (12 figures). Subscripts read back to the same number.
const back = (t) => { const m = t.match(/^0\.0([₀-₉]+)(\d+)$/); return m ? Number(`0.${'0'.repeat(Number([...m[1]].map((c) => '₀₁₂₃₄₅₆₇₈₉'.indexOf(c)).join('')))}${m[2]}`) : Number(t.replace(/,/g, '')); };
for (let e = -14; e < 0; e++) for (const m of [1, 1.234, 5.5, 9.9996]) { const v = m * 10 ** e, t = f(v); assert.ok(!/e/.test(t) && t.length <= 12, `${v}: ${t}`); assert.ok(Math.abs(back(t) / v - 1) < 0.006, `${v}: ${t} reads back as ${back(t)}`); }
console.log('small-prices: readable down to the smallest token');
