// One-tap trades (js/14e-one-tap.js): the swap links. Run: node test/one-tap.test.js
const assert = require('node:assert/strict');
global.PLS_NATIVE = '0xa1077a294dde1b09bb078844df40758a5d0f9a27';
const { otSwapLinks } = require('../js/14e-one-tap.js');
const T = '0x95b303987a60c71504d99aa1b13b4da07b0790ab', DAI = '0xefd766ccb38eaf1dfd701853bfce31359239f305';
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✔ ' + name); };
ok('sell to PLS: PulseX opens with the token to sell (PLS, the native coin, is picked to receive)', () => {
  const L = otSwapLinks('sell', T, PLS_NATIVE);
  assert.equal(L.pulsex, `https://app.pulsex.com/swap?inputCurrency=${T}`); assert.equal(L.plsOut, true);
});
ok('buy with PLS: PulseX opens with the token to buy (paying with native PLS by default)', () => {
  assert.equal(otSwapLinks('buy', T, PLS_NATIVE).pulsex, `https://app.pulsex.com/swap?outputCurrency=${T}`);
});
ok('sell to a stablecoin: both sides filled in', () => {
  const L = otSwapLinks('sell', T, DAI);
  assert.equal(L.pulsex, `https://app.pulsex.com/swap?inputCurrency=${T}&outputCurrency=${DAI}`); assert.equal(L.plsOut, false);
  assert.equal(L.piteas, `https://app.piteas.io/#/swap?inputCurrency=${T}&outputCurrency=${DAI}`);
});
console.log(`one-tap: all ${n} checks passed`);
