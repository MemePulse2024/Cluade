// The words shared with a backtest picture (js/08d-replay-card.js): short enough for X, and nothing honest left out.
const assert = require('assert');
const { rpPostText } = require('../js/08d-replay-card.js');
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
console.log(`post-text: all ${n} checks passed`);
