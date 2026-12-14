// node terminal/test/clean-candles.test.js
const assert = require("node:assert");
const { despikeBars } = require("../js/03b-clean-candles.js");
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
function walk(n, start = 0.7, vol = 0.004) {
  const bars = [];
  let p = start;
  for (let i = 0; i < n; i++) {
    const o = p, c = p * Math.exp((rnd() - 0.5) * 2 * vol);
    bars.push({ time: i * 900, open: o, close: c, high: Math.max(o, c) * (1 + rnd() * vol), low: Math.min(o, c) * (1 - rnd() * vol), volume: 1 });
    p = c;
  }
  return bars;
}
// 1. clean data is left exactly as it was
{
  const b = walk(500);
  const out = despikeBars(b);
  assert.equal(out.repaired, 0);
  out.forEach((x, i) => assert.equal(x, b[i]));
}
// 2. a bad wick to less than half the price is trimmed
{
  const b = walk(200);
  b[100] = { ...b[100], low: b[100].low * 0.43 };
  const out = despikeBars(b);
  assert.ok(out[100].low > b[100].open * 0.85, "wick trimmed: " + out[100].low / b[100].open);
  assert.equal(out.repaired, 1);
}
// 3. a one-candle jump in the close that snaps straight back is repaired
{
  const b = walk(200);
  const p = b[99].close;
  b[100] = { ...b[100], open: p, close: p * 0.4, low: p * 0.4, high: p };
  b[101] = { ...b[101], open: p * 0.4, close: p * 1.001, high: p * 1.002, low: p * 0.4 };
  const out = despikeBars(b);
  assert.ok(Math.abs(Math.log(out[100].close / p)) < 0.05, "close repaired: " + out[100].close / p);
  assert.ok(out[101].low > p * 0.9, "the next candle's wick is trimmed too: " + out[101].low / p);
}
// 4. a real crash that stays down is NOT changed
{
  const b = walk(200);
  for (let i = 100; i < 200; i++) for (const k of ["open", "high", "low", "close"]) b[i][k] *= 0.5;
  b[100] = { ...b[100], open: b[99].close, high: b[99].close };
  const out = despikeBars(b);
  assert.ok(out[100].close < b[99].close * 0.6, "the crash is kept");
  for (let i = 102; i < 200; i++) assert.equal(out[i].close, b[i].close);
}
// 5. a real pump that holds is kept
{
  const b = walk(200);
  for (let i = 100; i < 200; i++) for (const k of ["open", "high", "low", "close"]) b[i][k] *= 1.8;
  const out = despikeBars(b);
  for (let i = 101; i < 200; i++) assert.equal(out[i].close, b[i].close);
}
console.log("clean-candles: all 5 checks passed");
