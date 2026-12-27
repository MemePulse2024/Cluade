// The words shared with a backtest picture (js/08d-replay-card.js): short enough for X, and nothing honest left out.
const assert = require('assert');
const { rpPostText, rpCmpPost } = require('../js/08d-replay-card.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
const url = 'https://garage369.win/#bt=t=HEX&q=pls&tf=1D&d=730&s=tscore&b=100000&sl=10&tp=50&z=fixed.50.1', len = (t) => [...t.replace(url, 'u'.repeat(23))].length;
const base = { sym: 'HEX', names: ['Trend Score'], from: '24 Dec 2024', to: '24 Dec 2026', rets: ['-12.4%'], hold: '+30.1%', unit: 'PLS', trust: ['Probably luck'], risks: [], url };
ok('a losing result is shared beside just holding, with the trust answer and the link', () => {
  const t = rpPostText(base); assert(len(t) <= 280, len(t));
  for (const x of ['Trend Score', 'HEX', '-12.4%', 'in PLS', 'Just holding: +30.1%', 'Probably luck', 'Pretend money', 'not advice', url]) assert(t.includes(x), x);
});
ok('the longest case still fits, with every result, trust answer and warning kept', () => {
  const t = rpPostText({ ...base, sym: 'LONGTOKENNAME1', names: ['A very long strategy name that never ends at all', 'Another very long strategy name for the test'], rets: ['+12,346%', '-99.9%'], hold: '+10,000%', unit: 'dollars', trust: ['Nothing to judge', 'There is no edge here to trust'], risks: ['High risk token', 'Tiny pool'] });
  assert(len(t) <= 280, len(t)); for (const x of ['+12,346%', '-99.9%', '+10,000%', '⚠ High risk token', 'Tiny pool', 'not advice']) assert(t.includes(x), x); assert(t.includes('Nothing to judge') && t.includes('no edge here'));
});
ok('a result in PLS says what it was in dollars, and the very longest case still fits', () => {
  assert(rpPostText({ ...base, rets: ['+117.2%'], usd: ['−81.1%'] }).includes('+117.2% (in dollars −81.1%)'));
  const t = rpPostText({ ...base, sym: 'LONGTOKENNAME1', names: ['A very long strategy name', 'Another very long strategy name'], rets: ['+12,346%', '-99.9%'], usd: ['+12,346%', '-99.9%'], hold: '+10,000%', trust: ['Nothing to judge', 'There is no edge here to trust'], risks: ['Picked by looking back', 'Mostly trades on LibertySwap', 'Tiny pool'] });
  assert(len(t) <= 280, len(t)); for (const x of ['+12,346%', '-99.9%', 'Picked by looking back and 2 more warnings', 'not advice']) assert(t.includes(x), x);
});
const pct = (v) => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(1) + '%', row = (name, ret, title, trades = 9) => ({ name, ret, bh: 7.7, trades, trust: { title } });
const cmp = { sym: 'PLSX', from: '24 Dec 2024', to: '23 Dec 2026', unit: 'PLS', hold: 7.7, pct, risks: [], url, rows: [row('RSI dip-buy', 3.1, 'Probably not'), row('Trend Shield', -36.5, 'There is no edge here to trust')] };
ok('every strategy: says plainly when none beat holding, with best, worst and the trust answer', () => {
  const t = rpCmpPost(cmp); assert(len(t) <= 280, len(t)); for (const x of ['2 strategies on PLSX', 'None beat just holding (+7.7%)', 'Best: RSI dip-buy +3.1% (trust: Probably not)', 'Worst: Trend Shield −36.5%', 'not advice', url]) assert(t.includes(x), x);
});
ok('every strategy: level with holding is not a win, never traded is said, and the longest case fits', () => {
  assert(rpCmpPost({ ...cmp, rows: [row('A', 7.7, 'x'), row('B', 1, 'x')] }).includes('None beat')); assert(rpCmpPost({ ...cmp, rows: [row('A', 9, 'Nothing to judge', 0), row('B', 1, 'x')] }).includes('(trust: it never traded)'));
  const t = rpCmpPost({ ...cmp, sym: 'LONGTOKENNAME1', unit: 'dollars', risks: ['High risk token', 'Tiny pool'], rows: [row('A very long strategy name indeed, truly', 12345.6, 'There is no edge here to trust'), row('Another very long strategy name for it', -99.9, 'x')] }); assert(len(t) <= 280, len(t)); for (const x of ['1 of 2 beat', 'High risk token', 'Tiny pool', '−99.9%']) assert(t.includes(x), x);
});
console.log(`post-text: all ${n} checks passed`);
